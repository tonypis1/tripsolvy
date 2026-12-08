CREATE TABLE "anon_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invite_id" uuid,
	"used_at" timestamp with time zone,
	"merged_into_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anon_sessions_invite_id_unique" UNIQUE("invite_id")
);
--> statement-breakpoint
CREATE TABLE "budget_state" (
	"month" text PRIMARY KEY NOT NULL,
	"spent_eur" numeric(10, 5) DEFAULT '0' NOT NULL,
	"ceiling_eur" numeric(10, 2) DEFAULT '150' NOT NULL,
	"alerted_level" text DEFAULT 'ok' NOT NULL,
	CONSTRAINT "budget_state_month_check" CHECK ("budget_state"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "budget_state_alerted_level_check" CHECK ("budget_state"."alerted_level" in ('ok', 'warn50', 'warn80', 'free_paused', 'all_paused'))
);
--> statement-breakpoint
CREATE TABLE "entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"credits_now" integer,
	"credits_check" integer,
	"requests_used" integer DEFAULT 0 NOT NULL,
	"period_start" timestamp with time zone,
	"city_code" text,
	"starts_at" timestamp with time zone NOT NULL,
	"activated_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"livemode" boolean,
	"stripe_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entitlements_kind_check" CHECK ("entitlements"."kind" in ('free', 'trip_pass', 'check_pack', 'annual')),
	CONSTRAINT "entitlements_city_check" CHECK ("entitlements"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'other'))
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"waitlist_id" uuid,
	"redeemed_by_user_id" uuid,
	"redeemed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "invites_redeemed_by_user_id_unique" UNIQUE("redeemed_by_user_id")
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"anon_id" uuid,
	"trip_id" uuid,
	"kind" text NOT NULL,
	"city_code" text NOT NULL,
	"input_summary" jsonb NOT NULL,
	"result" jsonb,
	"status" text NOT NULL,
	"grant_source" text,
	"entitlement_id" uuid,
	"prompt_version" text,
	"model" text,
	"tokens_in" integer,
	"tokens_out" integer,
	"ai_cost_eur" numeric(10, 5),
	"places_cost_eur" numeric(10, 5),
	"latency_ms" integer,
	"feedback" text,
	"go_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "requests_owner_check" CHECK (num_nonnulls("requests"."user_id", "requests"."anon_id") = 1),
	CONSTRAINT "requests_kind_check" CHECK ("requests"."kind" in ('now', 'check')),
	CONSTRAINT "requests_city_check" CHECK ("requests"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'other')),
	CONSTRAINT "requests_status_check" CHECK ("requests"."status" in ('reserved', 'completed', 'refunded', 'failed', 'refused')),
	CONSTRAINT "requests_grant_source_check" CHECK ("requests"."grant_source" in ('anon', 'free', 'trip_pass', 'annual', 'check_pack')),
	CONSTRAINT "requests_grant_source_required_check" CHECK ("requests"."grant_source" is not null or "requests"."status" = 'refused'),
	CONSTRAINT "requests_feedback_check" CHECK ("requests"."feedback" in ('up', 'down'))
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"anon_id" uuid,
	"city_code" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_request_at" timestamp with time zone,
	"now_defaults" jsonb,
	CONSTRAINT "trips_owner_check" CHECK (num_nonnulls("trips"."user_id", "trips"."anon_id") = 1),
	CONSTRAINT "trips_city_check" CHECK ("trips"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'other'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"locale" text NOT NULL,
	"pass_reminders" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_clerk_user_id_unique" UNIQUE("clerk_user_id"),
	CONSTRAINT "users_locale_check" CHECK ("users"."locale" in ('en', 'it'))
);
--> statement-breakpoint
ALTER TABLE "anon_sessions" ADD CONSTRAINT "anon_sessions_invite_id_invites_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."invites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anon_sessions" ADD CONSTRAINT "anon_sessions_merged_into_user_id_users_id_fk" FOREIGN KEY ("merged_into_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_waitlist_id_waitlist_id_fk" FOREIGN KEY ("waitlist_id") REFERENCES "public"."waitlist"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_redeemed_by_user_id_users_id_fk" FOREIGN KEY ("redeemed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_anon_id_anon_sessions_id_fk" FOREIGN KEY ("anon_id") REFERENCES "public"."anon_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_entitlement_id_entitlements_id_fk" FOREIGN KEY ("entitlement_id") REFERENCES "public"."entitlements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_anon_id_anon_sessions_id_fk" FOREIGN KEY ("anon_id") REFERENCES "public"."anon_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entitlements_user_id_idx" ON "entitlements" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "requests_user_id_idx" ON "requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "requests_anon_id_idx" ON "requests" USING btree ("anon_id");--> statement-breakpoint
CREATE INDEX "trips_user_id_idx" ON "trips" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "trips_anon_id_idx" ON "trips" USING btree ("anon_id");