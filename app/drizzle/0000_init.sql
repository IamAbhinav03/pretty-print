CREATE TYPE "public"."job_state" AS ENUM('active', 'sent_back', 'done', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."plate_status" AS ENUM('slicing', 'ready', 'failed', 'sending', 'printing', 'printed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'member');--> statement-breakpoint
CREATE TYPE "public"."weigh_state" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "job_parts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"n" integer NOT NULL,
	"model_path" text NOT NULL,
	"model_name" text NOT NULL,
	"model_bytes" integer NOT NULL,
	"model_format" text NOT NULL,
	"size" jsonb,
	"grams" real,
	"weigh_state" "weigh_state" DEFAULT 'pending' NOT NULL,
	"weigh_error" text,
	"thumb_path" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"material" text NOT NULL,
	"colour_name" text NOT NULL,
	"colour_hex" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"state" "job_state" DEFAULT 'active' NOT NULL,
	"remarks" text,
	"state_changed_at" timestamp with time zone,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_code" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "plate_objects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"plate_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"n" integer NOT NULL,
	"matrix" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plate_parts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"plate_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"paint" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"printer_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"status" "plate_status" DEFAULT 'slicing' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"process_preset" text NOT NULL,
	"filament_preset" text NOT NULL,
	"material" text NOT NULL,
	"colour_name" text NOT NULL,
	"colour_hex" text NOT NULL,
	"bed_type" text NOT NULL,
	"settings" jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"thumb_path" text,
	"output_path" text,
	"output_bytes" integer,
	"grams" real,
	"seconds" integer,
	"plate_count" integer,
	"support_used" boolean,
	"warnings" jsonb,
	"error" text,
	"error_detail" text,
	"task_name" text,
	"ams_tray" integer,
	"print_error" text,
	"progress" jsonb,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sliced_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "plates_code" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "printers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"model" text NOT NULL,
	"machine_preset" text NOT NULL,
	"default_process" text NOT NULL,
	"bed_type" text DEFAULT 'Textured PEI Plate' NOT NULL,
	"host" text,
	"serial" text,
	"access_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "printers_code" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"role" "user_role" DEFAULT 'member' NOT NULL,
	"buddy_on" boolean DEFAULT true NOT NULL,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_code" UNIQUE("code"),
	CONSTRAINT "users_email" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "job_parts" ADD CONSTRAINT "job_parts_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plate_objects" ADD CONSTRAINT "plate_objects_plate_id_plates_id_fk" FOREIGN KEY ("plate_id") REFERENCES "public"."plates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plate_objects" ADD CONSTRAINT "plate_objects_part_id_job_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."job_parts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plate_parts" ADD CONSTRAINT "plate_parts_plate_id_plates_id_fk" FOREIGN KEY ("plate_id") REFERENCES "public"."plates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plate_parts" ADD CONSTRAINT "plate_parts_part_id_job_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."job_parts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plates" ADD CONSTRAINT "plates_printer_id_printers_id_fk" FOREIGN KEY ("printer_id") REFERENCES "public"."printers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plates" ADD CONSTRAINT "plates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_parts_job_n" ON "job_parts" USING btree ("job_id","n");--> statement-breakpoint
CREATE INDEX "jobs_owner" ON "jobs" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "jobs_created" ON "jobs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plate_objects_plate_n" ON "plate_objects" USING btree ("plate_id","n");--> statement-breakpoint
CREATE INDEX "plate_objects_part" ON "plate_objects" USING btree ("part_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plate_parts_plate_part" ON "plate_parts" USING btree ("plate_id","part_id");--> statement-breakpoint
CREATE INDEX "plate_parts_part" ON "plate_parts" USING btree ("part_id");--> statement-breakpoint
CREATE INDEX "plates_status" ON "plates" USING btree ("status");--> statement-breakpoint
CREATE INDEX "sessions_user" ON "sessions" USING btree ("user_id");