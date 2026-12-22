ALTER TYPE "public"."job_state" ADD VALUE 'review' BEFORE 'active';--> statement-breakpoint
ALTER TYPE "public"."job_state" ADD VALUE 'rejected' BEFORE 'done';--> statement-breakpoint
ALTER TABLE "job_parts" ADD COLUMN "rejected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_parts" ADD COLUMN "reject_reason" text;