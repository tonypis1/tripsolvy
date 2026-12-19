ALTER TABLE "entitlements" DROP CONSTRAINT "entitlements_city_check";--> statement-breakpoint
ALTER TABLE "osm_places" DROP CONSTRAINT "osm_places_city_check";--> statement-breakpoint
ALTER TABLE "requests" DROP CONSTRAINT "requests_city_check";--> statement-breakpoint
ALTER TABLE "trips" DROP CONSTRAINT "trips_city_check";--> statement-breakpoint
ALTER TABLE "waitlist" DROP CONSTRAINT "waitlist_next_city_check";--> statement-breakpoint
ALTER TABLE "entitlements" ADD CONSTRAINT "entitlements_city_check" CHECK ("entitlements"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'strasbourg', 'colmar', 'other'));--> statement-breakpoint
ALTER TABLE "osm_places" ADD CONSTRAINT "osm_places_city_check" CHECK ("osm_places"."city" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'strasbourg', 'colmar'));--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_city_check" CHECK ("requests"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'strasbourg', 'colmar', 'other'));--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_city_check" CHECK ("trips"."city_code" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'strasbourg', 'colmar', 'other'));--> statement-breakpoint
ALTER TABLE "waitlist" ADD CONSTRAINT "waitlist_next_city_check" CHECK ("waitlist"."next_city" in ('rome', 'paris', 'barcelona', 'lisbon', 'amsterdam', 'strasbourg', 'colmar', 'other'));