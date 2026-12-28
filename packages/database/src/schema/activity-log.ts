import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
} from "drizzle-orm/pg-core"
import {
  type ActivityActorType,
  type ActivityCategory,
  type ActivityChanges,
  activityActorTypes,
  activityCategories,
} from "../partials/activity-log"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { workspaceModel } from "./workspace"

export const activityCategory = pgEnum(
  "activityCategory",
  activityCategories.options as [string, ...string[]],
)

export const activityActorType = pgEnum(
  "activityActorType",
  activityActorTypes.options as [string, ...string[]],
)

/**
 * What happened in the store, and who did it. Orders, products and users are
 * named without a foreign key: an entry outlives the thing it is about.
 */
export const activityLogModel = pgTable(
  "ActivityLog",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    category: activityCategory().$type<ActivityCategory>().notNull(),
    /** One of `activityActions`; text, so a new one needs no migration. */
    action: text().notNull(),
    actorType: activityActorType().$type<ActivityActorType>().notNull(),
    actorUserId: bigintAsString(),
    orderId: bigintAsString(),
    orderNumber: integer(),
    productId: bigintAsString(),
    /** The product, account or integration's name as it was. */
    subject: text(),
    changes: jsonb().$type<ActivityChanges>(),
    success: boolean().default(true).notNull(),
    message: text(),
  },
  (table) => [
    index("ActivityLog_workspaceId_createdAt_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    index("ActivityLog_workspaceId_category_createdAt_idx").on(
      table.workspaceId,
      table.category,
      table.createdAt,
    ),
    index("ActivityLog_workspaceId_orderNumber_idx").on(
      table.workspaceId,
      table.orderNumber,
    ),
    index("ActivityLog_createdAt_idx").on(table.createdAt),
  ],
)
