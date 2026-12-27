CREATE TABLE "IntegrationIship" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"encryptedAuth" jsonb NOT NULL,
	"tokenExpiresAt" timestamp(6) with time zone,
	"senderName" text,
	"senderPhone" text,
	"senderAddress" text,
	"senderSubdistrict" text,
	"senderDistrict" text,
	"senderProvince" text,
	"senderZip" text,
	"courierCode" text,
	"categoryId" integer DEFAULT 99 NOT NULL,
	"weightGrams" integer DEFAULT 1000 NOT NULL,
	"widthCm" integer DEFAULT 20 NOT NULL,
	"lengthCm" integer DEFAULT 30 NOT NULL,
	"heightCm" integer DEFAULT 10 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "IshipShipment" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"orderId" bigint NOT NULL,
	"courierCode" text NOT NULL,
	"courierName" text NOT NULL,
	"refCode" text,
	"trackingNumber" text,
	"codAmount" numeric(12,2) NOT NULL,
	"status" text NOT NULL,
	"statusText" text,
	"checkedAt" timestamp(6) with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "IntegrationIship_workspaceId_key" ON "IntegrationIship" ("workspaceId");--> statement-breakpoint
CREATE UNIQUE INDEX "IshipShipment_orderId_active_key" ON "IshipShipment" ("orderId") WHERE "status" <> 'cancelled';--> statement-breakpoint
CREATE INDEX "IshipShipment_orderId_idx" ON "IshipShipment" ("orderId");--> statement-breakpoint
CREATE INDEX "IshipShipment_workspaceId_idx" ON "IshipShipment" ("workspaceId");--> statement-breakpoint
CREATE INDEX "IshipShipment_status_checkedAt_idx" ON "IshipShipment" ("status","checkedAt");--> statement-breakpoint
ALTER TABLE "IntegrationIship" ADD CONSTRAINT "IntegrationIship_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "IshipShipment" ADD CONSTRAINT "IshipShipment_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "IshipShipment" ADD CONSTRAINT "IshipShipment_orderId_Order_id_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;