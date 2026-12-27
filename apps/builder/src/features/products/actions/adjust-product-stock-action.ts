"use server"

import { productService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { adjustProductStockRequest } from "../schema/action"

export const adjustProductStockAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(adjustProductStockRequest)
  .action(
    async ({ bindArgsParsedInputs: [workspaceId, productId], parsedInput }) => {
      await productService.adjustStock({
        ...parsedInput,
        workspaceId,
        productId,
      })
    },
  )
