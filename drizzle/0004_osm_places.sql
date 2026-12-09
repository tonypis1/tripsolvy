CREATE TABLE "osm_places" (
	"id" text PRIMARY KEY NOT NULL,
	"city" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"name" text NOT NULL,
	"tags" jsonb NOT NULL,
	"refreshed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "osm_places_city_check" CHECK ("osm_places"."city" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam'))
);
--> statement-breakpoint
CREATE INDEX "osm_places_city_lat_idx" ON "osm_places" USING btree ("city","lat");