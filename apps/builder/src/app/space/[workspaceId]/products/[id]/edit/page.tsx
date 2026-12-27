import {
  createWebshopLink,
  metaCatalogSyncRunService,
  productService,
  stockroomService,
} from "@chatbotx.io/business"
import { EditProduct } from "@/features/products/components/edit-product"
import { LockedEditorGuard } from "@/features/templates/components/locked-editor-guard"
import { buildShopShortUrl } from "@/features/webshop/lib/short-url"

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ workspaceId: string; id: string }>
}) {
  const { workspaceId, id } = await params

  // Sequential on purpose: `findById` is what proves the product belongs to
  // this workspace, and the link table it guards has no workspace of its own.
  const product = await productService.findById(id, workspaceId)
  const [metaCatalogLink, shopLink, lockVariantSku] = await Promise.all([
    metaCatalogSyncRunService.findProductLink(product.id),
    // The same link `webshop.getLink` returns for this product.
    createWebshopLink({ workspaceId, productId: product.id }),
    stockroomService.isLinkedProduct({ workspaceId, productId: product.id }),
  ])

  return (
    <LockedEditorGuard
      resourceId={product.id}
      resourceKind="product"
      workspaceId={workspaceId}
    >
      <EditProduct
        fullPublicUrl={shopLink.buttonUrl}
        lockVariantSku={lockVariantSku}
        metaCatalogId={metaCatalogLink?.catalogId ?? null}
        product={product}
        publicUrl={buildShopShortUrl(workspaceId, { productId: product.id })}
        workspaceId={workspaceId}
      />
    </LockedEditorGuard>
  )
}
