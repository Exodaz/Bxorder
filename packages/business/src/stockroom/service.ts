import { db } from "@chatbotx.io/database/client"
import {
  ecommerceSettingsRepository,
  productRepository,
  stockroomRepository,
} from "@chatbotx.io/database/repositories"
import { encryptUtils } from "@chatbotx.io/encryption"
import { distributedLock, invalidateCacheByTags } from "@chatbotx.io/redis"
import {
  IntegrationJobAction,
  integrationQueue,
  type StockroomOrderEvent,
} from "@chatbotx.io/worker-config"
import { z } from "zod"
import { activityLogService } from "../activity-log/service"
import { BaseService } from "../base.service"
import { ChatbotXException } from "../errors"
import { logger } from "../logger"
import { checkSsrfSafety } from "../net/ssrf-guard"
import {
  fetchStockroomStock,
  postStockroomOrderEvent,
  TRAILING_SLASHES,
} from "./client"
import {
  isSuspiciouslySmall,
  type StockroomProductData,
  sellableQuantity,
  toStockroomProducts,
} from "./mappers"

const SYNC_LOCK_SECONDS = 300

const authSchema = z.object({ apiKey: z.string().min(1) })
/** Ties the encrypted key to its workspace: copied elsewhere it does not decrypt. */
const authAad = (workspaceId: string) => `stockroom:${workspaceId}`

const stockroomError = (message: string, code = "stockroomError") =>
  new ChatbotXException(message, code, 400)

const failureMessage = (error: unknown) =>
  error instanceof Error ? error.message.slice(0, 500) : "failed"

const assertPublicUrl = async (apiUrl: string) => {
  if (
    !apiUrl.startsWith("https://") ||
    (await checkSsrfSafety(apiUrl)).unsafe
  ) {
    throw stockroomError("Use the public https address of the Stockroom API.")
  }
}

type StockroomOrderRef = {
  workspaceId: string
  orderId: string
  orderNumber: number
  status: string
}
export type StockroomOrderEventDraft = {
  workspaceId: string
  event: StockroomOrderEvent
}

class StockroomService extends BaseService {
  /** Whether the product mirrors a warehouse one. */
  async isLinkedProduct(input: { workspaceId: string; productId: string }) {
    return await stockroomRepository.isLinkedProduct(input)
  }

  async getStatus(workspaceId: string) {
    const row = await stockroomRepository.findIntegration(workspaceId)
    return {
      connected: Boolean(row),
      apiUrl: row?.apiUrl ?? null,
      reservationHours: row?.reservationHours ?? null,
      postEnabled: row?.postEnabled ?? false,
      lastSyncedAt: row?.lastSyncedAt ?? null,
      syncError: row?.syncError ?? null,
      skuCount: row?.skuCount ?? 0,
      stock: row
        ? await stockroomRepository.summary(workspaceId)
        : { ready: 0, reserved: 0, ordered: 0, sent: 0 },
    }
  }

  async connect(input: {
    workspaceId: string
    apiUrl: string
    apiKey: string
    reservationHours?: number
    postEnabled?: boolean
  }) {
    const apiUrl = input.apiUrl.trim().replace(TRAILING_SLASHES, "")
    await assertPublicUrl(apiUrl)
    // New products are priced in the store currency, so it must be chosen.
    if (!(await ecommerceSettingsRepository.find(input.workspaceId))) {
      throw stockroomError(
        "Save the store settings (currency) before connecting Stockroom.",
      )
    }
    // Proves the address and key work before anything is stored.
    await fetchStockroomStock({ apiUrl, apiKey: input.apiKey }).catch(
      (error: unknown) => {
        throw stockroomError(failureMessage(error))
      },
    )
    await stockroomRepository.upsertIntegration({
      workspaceId: input.workspaceId,
      values: {
        apiUrl,
        encryptedAuth: await encryptUtils.encryptObject(
          { apiKey: input.apiKey },
          authAad(input.workspaceId),
        ),
        reservationHours: input.reservationHours ?? 24,
        postEnabled: input.postEnabled ?? false,
        syncError: null,
      },
    })
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "integration",
      action: "integrationConnected",
      subject: "Stockroom",
      changes: { postEnabled: { after: input.postEnabled ?? false } },
    })
  }

  async disconnect(workspaceId: string) {
    await db.transaction(async (tx) => {
      await stockroomRepository.deleteIntegration(workspaceId, tx)
    })
    await activityLogService.record({
      workspaceId,
      category: "integration",
      action: "integrationDisconnected",
      subject: "Stockroom",
    })
  }

  async credentials(workspaceId: string) {
    const row = await stockroomRepository.findIntegration(workspaceId)
    if (!row) {
      throw stockroomError(
        "Stockroom is not connected.",
        "stockroomNotConnected",
      )
    }
    await assertPublicUrl(row.apiUrl)
    const { apiKey } = await encryptUtils.decryptObject(
      row.encryptedAuth,
      authSchema,
      authAad(workspaceId),
    )
    return { row, apiUrl: row.apiUrl, apiKey }
  }

  /**
   * Reads all stock, then writes it product by product. A failure leaves the
   * stock as it was and records why.
   */
  async sync(workspaceId: string) {
    return await distributedLock.runExclusive({
      key: `stockroom:sync:${workspaceId}`,
      timeoutInSeconds: SYNC_LOCK_SECONDS,
      fn: async () => {
        const { row, apiUrl, apiKey } = await this.credentials(workspaceId)
        try {
          const since = new Date()
          const rows = await fetchStockroomStock({ apiUrl, apiKey })
          if (isSuspiciouslySmall(rows.length, row.skuCount)) {
            throw new Error(
              `Stockroom returned ${rows.length} SKUs, expected about ${row.skuCount}`,
            )
          }
          const created = await this.apply({
            workspaceId,
            products: toStockroomProducts(rows),
            // Without posting, the warehouse never takes a sale off its own
            // count, so every sold unit stays held here.
            since: row.postEnabled ? since : null,
          })
          await stockroomRepository.updateIntegration({
            workspaceId,
            values: {
              lastSyncedAt: new Date(),
              syncError: null,
              skuCount: rows.length,
            },
          })
          await invalidateCacheByTags([`products:${workspaceId}`])
          // It runs every few minutes: only news is worth a line.
          if (created > 0 || row.syncError) {
            await activityLogService.record({
              workspaceId,
              category: "stock",
              action: "stockSynced",
              subject: "Stockroom",
              changes: { newProducts: { after: created } },
            })
          }
          return { skuCount: rows.length, created }
        } catch (error) {
          logger.warn({ err: error, workspaceId }, "[stockroom] sync failed")
          await stockroomRepository.updateIntegration({
            workspaceId,
            values: { syncError: failureMessage(error) },
          })
          // The same failure repeating is logged once.
          if (row.syncError !== failureMessage(error)) {
            await activityLogService.record({
              workspaceId,
              category: "error",
              action: "failed",
              subject: "Stockroom",
              success: false,
              message: failureMessage(error),
            })
          }
          throw stockroomError(failureMessage(error))
        }
      },
    })
  }

  private async apply(input: {
    workspaceId: string
    products: StockroomProductData[]
    since: Date | null
  }) {
    const { workspaceId, since } = input
    const settings = await ecommerceSettingsRepository.find(workspaceId)
    const currency = settings?.currency
    if (!currency) {
      throw new Error("The store settings have no currency")
    }
    const links = new Map(
      (await stockroomRepository.listLinks(workspaceId)).map((link) => [
        link.stockroomProductId,
        link.productId,
      ]),
    )
    let created = 0
    const listed = new Set(input.products.map((p) => p.stockroomProductId))
    const gone: StockroomProductData[] = [...links.keys()]
      .filter((id) => !listed.has(id))
      .map((stockroomProductId) => ({
        stockroomProductId,
        name: "",
        sku: null,
        price: 0,
        options: [],
        variants: [],
      }))
    for (const product of [...input.products, ...gone]) {
      // A link without a product: a person deleted it here.
      if (links.get(product.stockroomProductId) === null) {
        continue
      }
      await db.transaction(async (tx) => {
        let productId = links.get(product.stockroomProductId)
        if (!productId) {
          // Nothing to sell: it is brought in once the warehouse has it.
          if (!product.variants.some((variant) => variant.available > 0)) {
            return
          }
          productId = await stockroomRepository.createProduct(
            { ...product, workspaceId, currency },
            tx,
          )
          created += 1
        }
        // Same lock as placing an order, so neither overwrites the other.
        await productRepository.lockForStock(
          { workspaceId, productIds: [productId] },
          tx,
        )
        if (product.sku) {
          await stockroomRepository.fillProductSku(
            { productId, sku: product.sku },
            tx,
          )
        }
        let variants = await stockroomRepository.listVariants(productId, tx)
        const known = new Set(variants.map((variant) => variant.sku))
        const added = product.variants.filter(
          (variant) => !known.has(variant.sku),
        )
        if (added.length > 0) {
          // New to an existing product: a person decides when it goes on sale.
          await stockroomRepository.createVariants(
            { productId, variants: added, enabled: false },
            tx,
          )
          await stockroomRepository.appendOptionValues(
            { productId, options: product.options },
            tx,
          )
          variants = await stockroomRepository.listVariants(productId, tx)
        }
        const committed = await stockroomRepository.committedBySku(
          { workspaceId, productId, since },
          tx,
        )
        const available = new Map(
          product.variants.map((variant) => [variant.sku, variant.available]),
        )
        // Name, price, images and status belong to the shop and are not touched.
        await stockroomRepository.setStock(
          {
            productId,
            variants: variants.map((variant) => ({
              id: variant.id,
              quantity: sellableQuantity(
                (available.get(variant.sku ?? "") ?? 0) +
                  variant.stockAdjustment,
                committed.get(variant.sku ?? "") ?? 0,
              ),
            })),
          },
          tx,
        )
      })
    }
    return created
  }

  /** What would be sent for this order; nothing when sending is off. */
  async readOrderEvent(
    input: StockroomOrderRef,
  ): Promise<StockroomOrderEventDraft | undefined> {
    try {
      const row = await stockroomRepository.findIntegration(input.workspaceId)
      if (!row?.postEnabled) {
        return
      }
      const items = await stockroomRepository.listOrderSkus(input)
      if (items.length === 0) {
        return
      }
      const { workspaceId, ...event } = input
      return { workspaceId, event: { ...event, items } }
    } catch (error) {
      logger.warn(
        { err: error, orderId: input.orderId },
        "[stockroom] could not read the order",
      )
    }
  }

  /** Never throws: an order must not fail because the warehouse cannot be told. */
  async sendOrderEvent(draft: StockroomOrderEventDraft | undefined) {
    if (!draft) {
      return
    }
    const { orderId, status } = draft.event
    try {
      await integrationQueue.add(
        IntegrationJobAction.postStockroomOrder,
        { type: IntegrationJobAction.postStockroomOrder, data: draft },
        {
          jobId: `stockroom-order-${orderId}-${status}`,
          attempts: 10,
          backoff: { type: "exponential", delay: 30_000 },
        },
      )
    } catch (error) {
      logger.warn(
        { err: error, orderId },
        "[stockroom] could not queue the order",
      )
    }
  }

  async queueOrderEvent(input: StockroomOrderRef) {
    await this.sendOrderEvent(await this.readOrderEvent(input))
  }

  /** Throws on failure, so the job is retried with the same idempotency key. */
  async postOrderEvent(input: {
    workspaceId: string
    event: StockroomOrderEvent
  }) {
    const row = await stockroomRepository.findIntegration(input.workspaceId)
    if (!row?.postEnabled) {
      return
    }
    const { apiUrl, apiKey } = await this.credentials(input.workspaceId)
    const logged = {
      workspaceId: input.workspaceId,
      category: "integration" as const,
      action: "stockSynced" as const,
      subject: "Stockroom",
    }
    try {
      await postStockroomOrderEvent({ apiUrl, apiKey }, input.event)
    } catch (error) {
      await activityLogService.record({
        ...logged,
        success: false,
        message: failureMessage(error),
      })
      throw error
    }
    await activityLogService.record(logged)
  }

  async listConnected() {
    return await stockroomRepository.listIntegrations()
  }

  /** When an unpaid transfer order will be cancelled; null when it will not. */
  async reservationDeadline(order: {
    workspaceId: string
    status: string
    paymentMethod: string
    paymentStatus: string
    createdAt: Date
  }): Promise<Date | null> {
    if (
      order.status !== "pending" ||
      order.paymentMethod !== "bankTransfer" ||
      order.paymentStatus !== "unpaid"
    ) {
      return null
    }
    const row = await stockroomRepository.findIntegration(order.workspaceId)
    return row && row.reservationHours > 0 && order.createdAt >= row.createdAt
      ? new Date(order.createdAt.getTime() + row.reservationHours * 3_600_000)
      : null
  }

  async listStaleReservations(workspaceId: string, limit = 50) {
    const row = await stockroomRepository.findIntegration(workspaceId)
    if (!row || row.reservationHours <= 0) {
      return []
    }
    return await stockroomRepository.listStaleReservations({
      workspaceId,
      since: row.createdAt,
      before: new Date(Date.now() - row.reservationHours * 3_600_000),
      limit,
    })
  }
}

export const stockroomService = new StockroomService()
