CREATE TABLE "IntegrationStockroom" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"apiUrl" text NOT NULL,
	"encryptedAuth" jsonb NOT NULL,
	"postEnabled" boolean DEFAULT false NOT NULL,
	"reservationHours" integer DEFAULT 24 NOT NULL,
	"lastSyncedAt" timestamp(6) with time zone,
	"syncError" text,
	"skuCount" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "StockroomProduct" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"productId" bigint,
	"stockroomProductId" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "IntegrationStockroom_workspaceId_key" ON "IntegrationStockroom" ("workspaceId");--> statement-breakpoint
CREATE UNIQUE INDEX "StockroomProduct_workspaceId_stockroomProductId_key" ON "StockroomProduct" ("workspaceId","stockroomProductId");--> statement-breakpoint
CREATE INDEX "StockroomProduct_productId_idx" ON "StockroomProduct" ("productId") WHERE "productId" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "IntegrationStockroom" ADD CONSTRAINT "IntegrationStockroom_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StockroomProduct" ADD CONSTRAINT "StockroomProduct_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "StockroomProduct" ADD CONSTRAINT "StockroomProduct_productId_Product_id_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;