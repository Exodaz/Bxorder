"use server"

import { storePaymentAccountService } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { assertWorkspaceSuperAdmin } from "@/lib/auth/assert-workspace-super-admin"
import { workspaceActionClient } from "@/lib/safe-action"
import {
  createPaymentAccountRequest,
  paymentAccountIdRequest,
  updatePaymentAccountRequest,
} from "../schema/public"

// Whoever edits these decides where customers send money: super admins only.

export const createPaymentAccountAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(createPaymentAccountRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    await storePaymentAccountService.create({ ...parsedInput, workspaceId })
  })

export const updatePaymentAccountAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(updatePaymentAccountRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    const { id, ...values } = parsedInput
    await storePaymentAccountService.update({ workspaceId, id, values })
  })

export const deletePaymentAccountAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(paymentAccountIdRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    await storePaymentAccountService.delete({ workspaceId, id: parsedInput.id })
  })
