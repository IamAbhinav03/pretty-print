ALTER TABLE "printers" ADD COLUMN "brand" text DEFAULT 'Bambu Lab' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "vendor" text DEFAULT 'BBL' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "engine" text DEFAULT 'bambu' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "link" text DEFAULT 'bambu' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "nozzle" text DEFAULT '0.4' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "accent" text DEFAULT 'orange' NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "look" jsonb;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "bed" jsonb;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "maintenance" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "maintenance_note" text;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "maintenance_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "api_key" text;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "port" integer;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "camera_url" text;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
UPDATE "printers" SET "bed" = '{"width":330,"depth":320,"height":325,"origin":[0,0],"excludeAreas":[],"keepClearAreas":[[145,310,251,326]]}'::jsonb WHERE "model" = 'Bambu Lab H2C';--> statement-breakpoint
UPDATE "printers" SET "bed" = '{"width":256,"depth":256,"height":256,"origin":[0,0],"excludeAreas":[],"keepClearAreas":[[153,235,216,256]]}'::jsonb WHERE "model" = 'Bambu Lab P2S';--> statement-breakpoint
UPDATE "printers" SET "accent" = 'yellow' WHERE "model" = 'Bambu Lab P2S';
