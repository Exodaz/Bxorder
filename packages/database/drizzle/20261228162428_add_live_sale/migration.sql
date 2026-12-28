CREATE TABLE "LiveSaleComment" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"liveSaleId" bigint NOT NULL,
	"externalCommentId" text NOT NULL,
	"messageId" bigint NOT NULL,
	"messageCreatedAt" timestamp(6) with time zone NOT NULL,
	"conversationId" bigint NOT NULL,
	"contactId" bigint NOT NULL,
	"contactInboxId" bigint NOT NULL,
	"inboxId" bigint NOT NULL,
	"text" text NOT NULL,
	"state" text DEFAULT 'new' NOT NULL,
	"itemId" bigint,
	"quantity" integer,
	"orderId" bigint,
	"reason" text,
	"sendError" text
);
--> statement-breakpoint
CREATE TABLE "LiveSaleItem" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"liveSaleId" bigint NOT NULL,
	"productId" bigint NOT NULL,
	"variantId" bigint,
	"code" text NOT NULL,
	"price" numeric(19,4) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LiveSale" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"channelPostId" bigint,
	"title" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"autoCapture" boolean DEFAULT true NOT NULL,
	"paymentMethod" text NOT NULL,
	"paymentAccountId" bigint,
	"shippingTotal" numeric(19,4) DEFAULT '0' NOT NULL,
	"closedAt" timestamp(6) with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "LiveSaleComment_sale_comment_key" ON "LiveSaleComment" ("liveSaleId","externalCommentId");--> statement-breakpoint
CREATE INDEX "LiveSaleComment_sale_createdAt_idx" ON "LiveSaleComment" ("liveSaleId","createdAt");--> statement-breakpoint
CREATE INDEX "LiveSaleComment_workspaceId_idx" ON "LiveSaleComment" ("workspaceId");--> statement-breakpoint
CREATE INDEX "LiveSaleComment_contactId_idx" ON "LiveSaleComment" ("contactId");--> statement-breakpoint
CREATE INDEX "LiveSaleComment_itemId_idx" ON "LiveSaleComment" ("itemId");--> statement-breakpoint
CREATE INDEX "LiveSaleComment_orderId_idx" ON "LiveSaleComment" ("orderId");--> statement-breakpoint
CREATE UNIQUE INDEX "LiveSaleItem_sale_code_key" ON "LiveSaleItem" ("liveSaleId","code");--> statement-breakpoint
CREATE INDEX "LiveSaleItem_workspaceId_idx" ON "LiveSaleItem" ("workspaceId");--> statement-breakpoint
CREATE INDEX "LiveSaleItem_productId_idx" ON "LiveSaleItem" ("productId");--> statement-breakpoint
CREATE INDEX "LiveSaleItem_variantId_idx" ON "LiveSaleItem" ("variantId");--> statement-breakpoint
CREATE UNIQUE INDEX "LiveSale_open_post_key" ON "LiveSale" ("channelPostId") WHERE "status" = 'open';--> statement-breakpoint
CREATE INDEX "LiveSale_workspaceId_idx" ON "LiveSale" ("workspaceId");--> statement-breakpoint
CREATE INDEX "LiveSale_channelPostId_idx" ON "LiveSale" ("channelPostId");--> statement-breakpoint
ALTER TABLE "LiveSaleComment" ADD CONSTRAINT "LiveSaleComment_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleComment" ADD CONSTRAINT "LiveSaleComment_liveSaleId_LiveSale_id_fkey" FOREIGN KEY ("liveSaleId") REFERENCES "LiveSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleComment" ADD CONSTRAINT "LiveSaleComment_contactId_Contact_id_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleComment" ADD CONSTRAINT "LiveSaleComment_itemId_LiveSaleItem_id_fkey" FOREIGN KEY ("itemId") REFERENCES "LiveSaleItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleComment" ADD CONSTRAINT "LiveSaleComment_orderId_Order_id_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleItem" ADD CONSTRAINT "LiveSaleItem_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleItem" ADD CONSTRAINT "LiveSaleItem_liveSaleId_LiveSale_id_fkey" FOREIGN KEY ("liveSaleId") REFERENCES "LiveSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleItem" ADD CONSTRAINT "LiveSaleItem_productId_Product_id_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSaleItem" ADD CONSTRAINT "LiveSaleItem_variantId_ProductVariant_id_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSale" ADD CONSTRAINT "LiveSale_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "LiveSale" ADD CONSTRAINT "LiveSale_channelPostId_ChannelPost_id_fkey" FOREIGN KEY ("channelPostId") REFERENCES "ChannelPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;