ALTER TABLE "users" ADD COLUMN "zitadel_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_zitadel_id" UNIQUE("zitadel_id");