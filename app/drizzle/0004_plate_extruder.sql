ALTER TABLE "plates" ADD COLUMN "extruder" integer;--> statement-breakpoint
UPDATE "printers" SET "bed_type" = 'Textured PEI Plate' WHERE "bed_type" = '';--> statement-breakpoint
UPDATE "plates" SET "bed_type" = 'Textured PEI Plate' WHERE "bed_type" = '';
