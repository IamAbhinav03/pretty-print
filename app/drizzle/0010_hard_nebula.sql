CREATE TABLE "print_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"printer_id" uuid NOT NULL,
	"plate_id" uuid,
	"source" text NOT NULL,
	"name" text NOT NULL,
	"file" text,
	"status" text NOT NULL,
	"percent" integer,
	"layer" integer,
	"total_layers" integer,
	"remaining_minutes" integer,
	"filaments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"grams_estimated" real,
	"grams_used" real,
	"error" text,
	"reported" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "print_runs" ADD CONSTRAINT "print_runs_printer_id_printers_id_fk" FOREIGN KEY ("printer_id") REFERENCES "public"."printers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_runs" ADD CONSTRAINT "print_runs_plate_id_plates_id_fk" FOREIGN KEY ("plate_id") REFERENCES "public"."plates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "print_runs_started" ON "print_runs" USING btree ("started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "print_runs_printer_ended" ON "print_runs" USING btree ("printer_id","ended_at");