import { ecommerceSettingsService } from "../ecommerce-settings/service"
import { workspaceService } from "../workspace/service"
import {
  type CustomerMessageLanguage,
  customerMessageLanguage,
} from "./customer-messages"

/**
 * The language the bot's store messages go out in: the workspace's own, so a
 * store set to Vietnamese answers every customer in Vietnamese. A language
 * the messages are not written in falls back to English. A store selling in
 * Thai baht answers in Thai, as its bill does: the builder has no Thai, so a
 * workspace cannot be set to it.
 */
export const resolveCustomerMessageLanguage = async (input: {
  workspaceId: string
}): Promise<CustomerMessageLanguage> => {
  const settings = await ecommerceSettingsService.get(input.workspaceId)
  if (settings?.payments.currency === "THB") {
    return "th"
  }
  const workspace = await workspaceService.findById({ id: input.workspaceId })
  return customerMessageLanguage(workspace.language)
}
