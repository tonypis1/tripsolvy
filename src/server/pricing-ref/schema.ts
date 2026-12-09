import { z } from "zod";
import { CITY_CODES } from "@/config/cities";

const CityCodeSchema = z.enum(CITY_CODES);

export const RefItem = z.object({
  key: z.string(),
  label: z.object({ en: z.string(), it: z.string() }),
  unit: z.string(),
  minEur: z.number(),
  maxEur: z.number(),
  source: z.url(),
  checkedAt: z.iso.date(),
  area: z.string().optional(),
});
export type RefItem = z.infer<typeof RefItem>;

export const CityRef = z.object({
  city: CityCodeSchema,
  currency: z.literal("EUR"),
  taxi: z.object({
    flagFallEur: z.number(),
    perKmEur: z.number(),
    /**
     * Flat night surcharge, or null when night/holiday tariffs and supplements are not
     * modelled for the city (the Check context then says they are not listed).
     */
    nightSurchargeEur: z.number().positive().nullable(),
    airportFlatEur: z.record(z.string(), z.number()).optional(),
    source: z.url(),
    checkedAt: z.iso.date(),
  }),
  items: z.array(RefItem).min(30).max(60),
});
export type CityRef = z.infer<typeof CityRef>;
