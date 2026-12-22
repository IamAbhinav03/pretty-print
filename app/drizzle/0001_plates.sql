CREATE TYPE "public"."plate_status" AS ENUM('slicing', 'ready', 'failed', 'sending', 'printing', 'printed', 'cancelled');--> statement-breakpoint
CREATE TABLE "plate_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"plate_id" integer NOT NULL,
	"job_id" integer NOT NULL,
	"copies" integer DEFAULT 1 NOT NULL,
	"placement" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plates" (
	"id" serial PRIMARY KEY NOT NULL,
	"printer_id" integer NOT NULL,
	"created_by" integer NOT NULL,
	"status" "plate_status" DEFAULT 'slicing' NOT NULL,
	"process_preset" text NOT NULL,
	"filament_preset" text NOT NULL,
	"material" text NOT NULL,
	"colour_name" text NOT NULL,
	"colour_hex" text NOT NULL,
	"bed_type" text NOT NULL,
	"settings" jsonb NOT NULL,
	"arrange" boolean DEFAULT true NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"output_path" text,
	"output_bytes" integer,
	"grams" real,
	"seconds" integer,
	"plate_count" integer,
	"support_used" boolean,
	"warnings" jsonb,
	"error" text,
	"error_detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sliced_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "printers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"model" text NOT NULL,
	"machine_preset" text NOT NULL,
	"default_process" text NOT NULL,
	"bed_type" text DEFAULT 'Textured PEI Plate' NOT NULL,
	"host" text,
	"serial" text,
	"access_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plate_jobs" ADD CONSTRAINT "plate_jobs_plate_id_plates_id_fk" FOREIGN KEY ("plate_id") REFERENCES "public"."plates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plate_jobs" ADD CONSTRAINT "plate_jobs_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plates" ADD CONSTRAINT "plates_printer_id_printers_id_fk" FOREIGN KEY ("printer_id") REFERENCES "public"."printers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plates" ADD CONSTRAINT "plates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plate_jobs_plate_job" ON "plate_jobs" USING btree ("plate_id","job_id");