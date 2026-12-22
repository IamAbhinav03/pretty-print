CREATE TYPE "public"."estimate_state" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('in_review', 'approved', 'slicing', 'printing', 'printed', 'rejected', 'failed');--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"material_pref" text,
	"colour_name" text,
	"colour_hex" text,
	"status" "job_status" DEFAULT 'in_review' NOT NULL,
	"model_path" text NOT NULL,
	"model_name" text NOT NULL,
	"model_bytes" integer NOT NULL,
	"model_format" text NOT NULL,
	"size" jsonb,
	"estimate_state" "estimate_state" DEFAULT 'pending' NOT NULL,
	"estimate_grams" real,
	"estimate_seconds" integer,
	"estimate_error" text,
	"remarks" text,
	"rejected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;