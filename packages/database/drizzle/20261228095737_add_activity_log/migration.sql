CREATE TYPE "activityActorType" AS ENUM('user', 'customer', 'system', 'api');--> statement-breakpoint
CREATE TYPE "activityCategory" AS ENUM('order', 'payment', 'shipping', 'stock', 'cfLive', 'message', 'integration', 'settings', 'error');--> statement-breakpoint
CREATE TABLE "ActivityLog" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"category" "activityCategory" NOT NULL,
	"action" text NOT NULL,
	"actorType" "activityActorType" NOT NULL,
	"actorUserId" bigint,
	"orderId" bigint,
	"orderNumber" integer,
	"productId" bigint,
	"subject" text,
	"changes" jsonb,
	"success" boolean DEFAULT true NOT NULL,
	"message" text
);
--> statement-breakpoint
CREATE INDEX "ActivityLog_workspaceId_createdAt_idx" ON "ActivityLog" ("workspaceId","createdAt");--> statement-breakpoint
CREATE INDEX "ActivityLog_workspaceId_category_createdAt_idx" ON "ActivityLog" ("workspaceId","category","createdAt");--> statement-breakpoint
CREATE INDEX "ActivityLog_workspaceId_orderNumber_idx" ON "ActivityLog" ("workspaceId","orderNumber");--> statement-breakpoint
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog" ("createdAt");--> statement-breakpoint
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;