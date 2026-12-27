CREATE TABLE "OrderPaymentSlip" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"orderId" bigint NOT NULL,
	"objectKey" text NOT NULL,
	"mimeType" text NOT NULL,
	"size" integer NOT NULL,
	"qrData" text,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "OrderPaymentSlip_orderId_idx" ON "OrderPaymentSlip" ("orderId");--> statement-breakpoint
CREATE INDEX "OrderPaymentSlip_workspaceId_qrData_idx" ON "OrderPaymentSlip" ("workspaceId","qrData");--> statement-breakpoint
ALTER TABLE "OrderPaymentSlip" ADD CONSTRAINT "OrderPaymentSlip_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "OrderPaymentSlip" ADD CONSTRAINT "OrderPaymentSlip_orderId_Order_id_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;