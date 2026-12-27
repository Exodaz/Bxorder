"use server"

import { ishipService } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import {
  orderCallerOfAction,
  orderScopeForCaller,
} from "@/features/orders/lib/order-access"
import { assertWorkspaceSuperAdmin } from "@/lib/auth/assert-workspace-super-admin"
import { workspaceActionClient } from "@/lib/safe-action"
import { readLabel, readParcel } from "../lib/parcel"
import {
  cancelParcelRequest,
  connectIshipRequest,
  createParcelRequest,
  ishipSettingsRequest,
  parcelOrderRequest,
} from "../schema/public"

export const connectIshipAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(connectIshipRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    await ishipService.connect({ ...parsedInput, workspaceId })
  })

export const saveIshipSettingsAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(ishipSettingsRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    await ishipService.saveSettings({ ...parsedInput, workspaceId })
  })

export const disconnectIshipAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .action(async ({ bindArgsParsedInputs: [workspaceId] }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    await ishipService.disconnect(workspaceId)
  })

/** What the order card shows: null when the workspace has no iShip. */
export const getOrderParcelAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(parcelOrderRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const status = await ishipService.getStatus(workspaceId)
    if (!status.connected) {
      return null
    }
    const scope = await orderScopeForCaller(orderCallerOfAction(ctx))
    return await readParcel({ workspaceId, orderId: parsedInput.id, scope })
  })

export const createParcelAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(createParcelRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await ishipService.createParcel({
      workspaceId,
      orderId: parsedInput.id,
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })

export const refreshParcelAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(parcelOrderRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await ishipService.refreshParcel({
      workspaceId,
      orderId: parsedInput.id,
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })

export const cancelParcelAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(cancelParcelRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await ishipService.cancelParcel({
      workspaceId,
      orderId: parsedInput.id,
      forget: Boolean(parsedInput.forget),
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })

export const getParcelLabelAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(parcelOrderRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const scope = await orderScopeForCaller(orderCallerOfAction(ctx))
    return await readLabel({ workspaceId, orderId: parsedInput.id, scope })
  })
