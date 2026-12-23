CREATE TABLE "printer_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"base" text NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"filament_type" text,
	"filament_id" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "printer_profiles_name" UNIQUE("group_id","kind","name")
);
--> statement-breakpoint
CREATE TABLE "printer_tray_picks" (
	"printer_id" uuid NOT NULL,
	"tray" integer NOT NULL,
	"profile_id" uuid NOT NULL,
	"colour_id" text,
	CONSTRAINT "printer_tray_picks_printer_id_tray_pk" PRIMARY KEY("printer_id","tray")
);
--> statement-breakpoint
CREATE TABLE "profile_colours" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profile_id" uuid NOT NULL,
	"colour_id" text NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "profile_colours_colour" UNIQUE("profile_id","colour_id")
);
--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "filament_group" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "printers" ADD COLUMN "process_group" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "printer_tray_picks" ADD CONSTRAINT "printer_tray_picks_printer_id_printers_id_fk" FOREIGN KEY ("printer_id") REFERENCES "public"."printers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "printer_tray_picks" ADD CONSTRAINT "printer_tray_picks_profile_id_printer_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."printer_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_colours" ADD CONSTRAINT "profile_colours_profile_id_printer_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."printer_profiles"("id") ON DELETE cascade ON UPDATE no action;