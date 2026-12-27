import {
  ecommerceSettingsService,
  integrationMetaCatalogService,
  metaCatalogSyncRunService,
  productCategoryService,
  productService,
  stockroomService,
} from "@chatbotx.io/business"
import { resolveExternalStoreLinks } from "@/features/external-store/lib/resolve-store-links"
import { listImports } from "@/features/import/queries/list-imports.queries"
import { CategorySidebar } from "@/features/product-categories/components/category-sidebar"
import { toSafeMetaCatalogConnection } from "@/features/products/lib/meta-catalog-connection"
import { ProductsTable } from "@/features/products/products-table"
import { listProductsSearchParams } from "@/features/products/schema/query"
import { StockroomCounts } from "@/features/stockroom/components/stockroom-counts"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<Record<string, string>>
}) {
  const { workspaceId } = await params
  const search = listProductsSearchParams.parse(await searchParams)
  await assertCurrentUserCanAccessChatbot(workspaceId)

  const [products, categories, importHistory, metaConnection, metaHistory] =
    await Promise.all([
      productService.list({
        workspaceId,
        page: search.page,
        perPage: search.perPage,
        sort: search.sort,
        name: search.name,
        categoryId: search.categoryId,
        stockStatus: search.stockStatus,
      }),
      productCategoryService.list(workspaceId),
      listImports({
        workspaceId,
        type: "products",
        page: 1,
        perPage: 10,
      }),
      integrationMetaCatalogService.findByWorkspaceId(workspaceId),
      metaCatalogSyncRunService.list(workspaceId),
    ])
  const externalStoreLinks = await resolveExternalStoreLinks(
    workspaceId,
    await ecommerceSettingsService.storeSource(workspaceId),
  )

  const stockroom = await stockroomService.getStatus(workspaceId)
  const {
    payments: { currency, currencySymbol, currencyPosition },
  } = await ecommerceSettingsService.get(workspaceId)

  return (
    <div className="flex min-h-0 flex-1">
      <CategorySidebar categories={categories} workspaceId={workspaceId} />
      <div className="min-w-0 flex-1 space-y-4 p-4">
        {stockroom.connected ? (
          <StockroomCounts stock={stockroom.stock} />
        ) : null}
        <ProductsTable
          externalStore={
            externalStoreLinks ? { store: externalStoreLinks } : undefined
          }
          importHistoryPromise={Promise.resolve([importHistory])}
          initialMetaCatalogState={{
            connection: toSafeMetaCatalogConnection(metaConnection),
            history: metaHistory,
          }}
          promises={Promise.resolve([products])}
          stockStatus={stockroom.connected ? search.stockStatus : undefined}
          store={{ currency, currencySymbol, currencyPosition }}
          workspaceId={workspaceId}
        />
      </div>
    </div>
  )
}
