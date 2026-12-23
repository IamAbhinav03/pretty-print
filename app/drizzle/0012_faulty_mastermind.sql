ALTER TABLE "plates" ADD COLUMN "nozzle" text;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "nozzles" jsonb DEFAULT '["0.4"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "reports_nozzle" boolean;--> statement-breakpoint
UPDATE "printers" SET "nozzles" = jsonb_build_array("nozzle");
