"use server"

import { productService, stockroomService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClientAllowExpired } from "@/lib/safe-action"

/** The product with its variants, and whether its stock is the warehouse's. */
export const getProductStockViewAction = workspaceActionClientAllowExpired
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .action(async ({ bindArgsParsedInputs: [workspaceId, productId] }) => {
    const [product, linked] = await Promise.all([
      productService.findById(productId, workspaceId),
      stockroomService.isLinkedProduct({ workspaceId, productId }),
    ])
    return { product, linked }
  })
