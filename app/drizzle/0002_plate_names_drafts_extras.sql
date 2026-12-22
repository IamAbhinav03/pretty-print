ALTER TYPE "public"."plate_status" ADD VALUE 'draft' BEFORE 'slicing';--> statement-breakpoint
ALTER TABLE "plate_objects" ADD COLUMN "extra" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "name" text DEFAULT 'Untitled' NOT NULL;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "print_picture_path" text;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "print_picture_small_path" text;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "send_options" jsonb;--> statement-breakpoint
ALTER TABLE "plates" ADD COLUMN "send_error" text;--> statement-breakpoint
-- Plates made before names: "Untitled", "Untitled (1)", "Untitled (2)"… in the order they were made, as new ones are named.
UPDATE "plates" AS p SET "name" = CASE WHEN r.rn = 1 THEN 'Untitled' ELSE 'Untitled (' || (r.rn - 1) || ')' END
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS rn FROM "plates") AS r
WHERE r."id" = p."id";
