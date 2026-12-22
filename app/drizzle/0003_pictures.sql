ALTER TABLE "plates" ALTER COLUMN "arrange" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "thumb_path" text;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "thumb_path" text;