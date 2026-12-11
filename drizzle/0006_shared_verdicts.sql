CREATE TABLE "shared_verdicts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"user_id" uuid,
	"anon_id" uuid,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "shared_verdicts_owner_check" CHECK (num_nonnulls("shared_verdicts"."user_id", "shared_verdicts"."anon_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "shared_verdicts" ADD CONSTRAINT "shared_verdicts_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_verdicts" ADD CONSTRAINT "shared_verdicts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_verdicts" ADD CONSTRAINT "shared_verdicts_anon_id_anon_sessions_id_fk" FOREIGN KEY ("anon_id") REFERENCES "public"."anon_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_verdicts_request_live_idx" ON "shared_verdicts" USING btree ("request_id") WHERE "shared_verdicts"."deleted_at" is null;