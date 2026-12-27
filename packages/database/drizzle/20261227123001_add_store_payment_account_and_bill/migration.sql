CREATE TABLE "StorePaymentAccount" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"bankName" text NOT NULL,
	"accountNumber" text NOT NULL,
	"accountName" text NOT NULL,
	"promptPayId" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"isDefault" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "Order" ADD COLUMN "billToken" text;--> statement-breakpoint
ALTER TABLE "Order" ADD COLUMN "billSentAt" timestamp(6) with time zone;--> statement-breakpoint
ALTER TABLE "Order" ADD COLUMN "paymentAccount" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "Order_billToken_key" ON "Order" ("billToken") WHERE "billToken" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "StorePaymentAccount_workspaceId_idx" ON "StorePaymentAccount" ("workspaceId");--> statement-breakpoint
CREATE UNIQUE INDEX "StorePaymentAccount_workspaceId_default_key" ON "StorePaymentAccount" ("workspaceId") WHERE "isDefault";--> statement-breakpoint
ALTER TABLE "StorePaymentAccount" ADD CONSTRAINT "StorePaymentAccount_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;