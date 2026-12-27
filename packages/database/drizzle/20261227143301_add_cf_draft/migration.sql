CREATE TABLE "CfDraft" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"contactId" bigint NOT NULL,
	"productId" bigint NOT NULL,
	"variantId" bigint,
	"messageId" bigint NOT NULL,
	"code" text NOT NULL,
	"quantity" integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "CfDraft_message_code_key" ON "CfDraft" ("workspaceId","messageId","code");--> statement-breakpoint
CREATE INDEX "CfDraft_workspaceId_contactId_idx" ON "CfDraft" ("workspaceId","contactId");--> statement-breakpoint
CREATE INDEX "CfDraft_contactId_idx" ON "CfDraft" ("contactId");--> statement-breakpoint
CREATE INDEX "CfDraft_productId_idx" ON "CfDraft" ("productId");--> statement-breakpoint
CREATE INDEX "CfDraft_variantId_idx" ON "CfDraft" ("variantId");--> statement-breakpoint
ALTER TABLE "CfDraft" ADD CONSTRAINT "CfDraft_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "CfDraft" ADD CONSTRAINT "CfDraft_contactId_Contact_id_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "CfDraft" ADD CONSTRAINT "CfDraft_productId_Product_id_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "CfDraft" ADD CONSTRAINT "CfDraft_variantId_ProductVariant_id_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;