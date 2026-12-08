import type { CityCode } from "@/config/cities";
import { CityRef } from "./schema";
import rome from "./data/rome.json";
import paris from "./data/paris.json";
import barcelona from "./data/barcelona.json";
import lisbon from "./data/lisbon.json";
import amsterdam from "./data/amsterdam.json";

const RAW: Record<Exclude<CityCode, "other">, unknown> = {
  rome,
  paris,
  barcelona,
  lisbon,
  amsterdam,
};

const cache = new Map<string, CityRef>();

/** The curated reference prices of a launch city (validated once). */
export function getCityRef(city: Exclude<CityCode, "other">): CityRef {
  const hit = cache.get(city);
  if (hit) return hit;
  const parsed = CityRef.parse(RAW[city]);
  cache.set(city, parsed);
  return parsed;
}
