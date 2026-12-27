import type { StockroomRow } from "./client"

export type StockroomVariant = {
  sku: string
  combination: Record<string, string>
  price: number
  available: number
}

export type StockroomProductData = {
  stockroomProductId: string
  name: string
  sku: string | null
  price: number
  options: Array<{ name: string; values: string[]; position: number }>
  variants: StockroomVariant[]
}

/** `-` and blanks mean "no such attribute". */
const attribute = (value: string | null | undefined) => {
  const text = value?.trim()
  return text && text !== "-" ? text : null
}

export function toStockroomProducts(
  rows: StockroomRow[],
): StockroomProductData[] {
  const byProduct = new Map<string, StockroomRow[]>()
  for (const row of rows) {
    const list = byProduct.get(row.product.id)
    if (list) {
      list.push(row)
    } else {
      byProduct.set(row.product.id, [row])
    }
  }

  return [...byProduct.values()].map((group) => {
    const [first] = group as [StockroomRow, ...StockroomRow[]]
    const hasColor = group.some((row) => attribute(row.color))
    const hasSize = group.some((row) => attribute(row.size))
    const seen = new Set<string>()
    const variants = group.map((row) => {
      const combination: Record<string, string> = {}
      if (hasColor) {
        combination.Color = attribute(row.color) ?? "-"
      }
      if (hasSize) {
        combination.Size = attribute(row.size) ?? "-"
      }
      // Two SKUs with the same colour and size stay tellable apart.
      if (seen.has(JSON.stringify(combination)) || !(hasColor || hasSize)) {
        combination.SKU = row.sku
      }
      seen.add(JSON.stringify(combination))
      return {
        sku: row.sku,
        combination,
        price: Math.max(0, row.price ?? 0),
        available: Math.max(0, Math.trunc(row.available)),
      }
    })
    const names = [
      ...new Set(variants.flatMap((v) => Object.keys(v.combination))),
    ]
    const prices = variants.map((v) => v.price).filter((price) => price > 0)
    return {
      stockroomProductId: first.product.id,
      name: first.product.name,
      sku: first.product.parentSku ?? null,
      price: prices.length > 0 ? Math.min(...prices) : 0,
      options: names.map((name, position) => ({
        name,
        position,
        values: [
          ...new Set(variants.flatMap((v) => v.combination[name] ?? [])),
        ],
      })),
      variants,
    }
  })
}

/** What can still be sold of each SKU: on hand minus what is spoken for. */
export const sellableQuantity = (available: number, committed: number) =>
  Math.max(0, available - committed)

/** A list this much shorter than last time is a broken answer, not a sale. */
export const isSuspiciouslySmall = (count: number, previous: number) =>
  count === 0 || count < previous / 2
