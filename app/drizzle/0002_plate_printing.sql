ALTER TABLE "jobs" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "status" SET DEFAULT 'in_review'::text;--> statement-breakpoint
DROP TYPE "public"."job_status";--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('in_review', 'slicing', 'approved', 'printing', 'printed', 'rejected', 'failed');--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "status" SET DEFAULT 'in_review'::"public"."job_status";--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "status" SET DATA TYPE "public"."job_status" USING "status"::"public"."job_status";--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "task_name" text;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "ams_tray" integer;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "print_error" text;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "finished_at" timestamp with time zone;