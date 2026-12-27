import { orderCfService } from "@chatbotx.io/business/order-cf"
import { logger } from "../../lib/logger"

/** A CF we failed to note must not fail, or replay, the message itself. */
export const recordCfSafely = async (
  input: Parameters<typeof orderCfService.record>[0],
): Promise<void> => {
  try {
    await orderCfService.record(input)
  } catch (err) {
    logger.warn(
      { err, workspaceId: input.workspaceId, messageId: input.messageId },
      "could not note a CF request",
    )
  }
}
