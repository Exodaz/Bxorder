import { getProductDetailAction } from "@/features/products/actions/get-product-detail-action"
import type { DraftLine } from "./use-order-draft"

const variantLabel = (combination: Record<string, string>) =>
  Object.values(combination).join(" / ")

/** The enabled variants of a product as the form's select offers them. */
export const loadDraftVariants = async (
  workspaceId: string,
  productId: string,
  stockLabel: (label: string, stock: number) => string,
) => {
  const result = await getProductDetailAction(workspaceId, productId)
  const product = result?.data
  const variants = (product?.variants ?? [])
    .filter((variant) => variant.isEnabled)
    .map((variant) => ({
      id: variant.id,
      price: variant.price,
      stock: variant.inventoryQuantity,
      label:
        variant.inventoryQuantity == null
          ? variantLabel(variant.combination)
          : stockLabel(
              variantLabel(variant.combination),
              variant.inventoryQuantity,
            ),
    }))
  return { product, variants: variants satisfies DraftLine["variants"] }
}
