ALTER TABLE "plates" ADD COLUMN "sent_by" uuid;--> statement-breakpoint
ALTER TABLE "print_runs" ADD COLUMN "sent_by" uuid;--> statement-breakpoint
ALTER TABLE "plates" ADD CONSTRAINT "plates_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_runs" ADD CONSTRAINT "print_runs_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;