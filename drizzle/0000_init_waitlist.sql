CREATE TABLE "waitlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"locale" text NOT NULL,
	"next_city" text,
	"travel_party" text,
	"token_hash" text NOT NULL,
	"token_expires_at" timestamp with time zone NOT NULL,
	"last_sent_at" timestamp with time zone,
	"sends_24h" integer DEFAULT 0 NOT NULL,
	"sends_window_start" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"consent_text_version" text NOT NULL,
	"ip_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_email_unique" UNIQUE("email"),
	CONSTRAINT "waitlist_email_lowercase_check" CHECK ("waitlist"."email" = lower("waitlist"."email")),
	CONSTRAINT "waitlist_locale_check" CHECK ("waitlist"."locale" in ('en', 'it')),
	CONSTRAINT "waitlist_next_city_check" CHECK ("waitlist"."next_city" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'other')),
	CONSTRAINT "waitlist_travel_party_check" CHECK ("waitlist"."travel_party" in ('solo', 'couple', 'friends', 'family', 'work', 'other'))
);
--> statement-breakpoint
CREATE TABLE "waitlist_suppressions" (
	"email_hash" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
