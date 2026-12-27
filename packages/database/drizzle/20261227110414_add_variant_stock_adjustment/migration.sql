ALTER TABLE "ProductVariant" ADD COLUMN "stockAdjustment" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ProductVariant" ADD COLUMN "stockAdjustmentNote" text;