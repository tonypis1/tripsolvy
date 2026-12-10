import { haversineKm } from "@/config/cities";
import type {
  NowIntent,
  PlaceCandidate,
  PlacesProvider,
  SearchNearbyArgs,
} from "./types";

export type FakePlace = Omit<PlaceCandidate, "lat" | "lng"> & {
  /** Offset from the search point, in metres (negative = south / west). */
  northM: number;
  eastM: number;
  /** Intents that find this place ("surprise" finds every place). */
  intents: readonly Exclude<NowIntent, "surprise">[];
};

/**
 * Invented places placed around whatever point is searched, for local runs and
 * tests. Varied on purpose: one closes in 35 min (below the 45 min floor), some have
 * no closing time (24/7 or outdoor), one is beyond 1 km. `minutesUntilClose` is fixed,
 * whatever the clock says, so results stay deterministic.
 */
export const FAKE_PLACES: readonly FakePlace[] = [
  {
    id: "osm:node:9100001",
    name: "Trattoria Esempio",
    northM: 200,
    eastM: 100,
    types: ["restaurant"],
    cuisine: "italian",
    minutesUntilClose: 180,
    intents: ["eat"],
  },
  {
    id: "osm:node:9100002",
    name: "Café Exemplo",
    northM: -120,
    eastM: -50,
    types: ["cafe"],
    cuisine: "coffee_shop",
    minutesUntilClose: 35,
    intents: ["eat", "drink"],
  },
  {
    id: "osm:node:9100003",
    name: "Burger Fictício 24h",
    northM: 0,
    eastM: 400,
    types: ["fast_food"],
    cuisine: "burger",
    minutesUntilClose: null,
    intents: ["eat"],
  },
  {
    id: "osm:way:9100004",
    name: "Tasca Inventada",
    northM: 700,
    eastM: -300,
    types: ["restaurant"],
    cuisine: "portuguese",
    minutesUntilClose: 300,
    intents: ["eat"],
  },
  {
    id: "osm:node:9100005",
    name: "Bar Ensaio",
    northM: 0,
    eastM: -250,
    types: ["bar"],
    cuisine: null,
    minutesUntilClose: 300,
    intents: ["drink"],
  },
  {
    id: "osm:node:9100006",
    name: "The Fixture Pub",
    northM: -500,
    eastM: 400,
    types: ["pub"],
    cuisine: null,
    minutesUntilClose: 120,
    intents: ["drink"],
  },
  {
    id: "osm:node:9100007",
    name: "Gelateria Prova",
    northM: 300,
    eastM: 250,
    types: ["ice_cream"],
    cuisine: "ice_cream",
    minutesUntilClose: 50,
    intents: ["drink"],
  },
  {
    id: "osm:way:9100008",
    name: "Museu do Exemplo",
    northM: -600,
    eastM: -200,
    types: ["museum"],
    cuisine: null,
    minutesUntilClose: 75,
    intents: ["see"],
  },
  {
    id: "osm:node:9100009",
    name: "Miradouro Fictício",
    northM: 350,
    eastM: -150,
    types: ["viewpoint"],
    cuisine: null,
    minutesUntilClose: null,
    intents: ["see"],
  },
  {
    id: "osm:relation:9100010",
    name: "Jardim Simulado",
    northM: 300,
    eastM: 800,
    types: ["park"],
    cuisine: null,
    minutesUntilClose: null,
    intents: ["see"],
  },
  {
    id: "osm:way:9100011",
    name: "Castelo de Teste",
    northM: 1100,
    eastM: 400,
    types: ["castle"],
    cuisine: null,
    minutesUntilClose: 150,
    intents: ["see"],
  },
];

const METRES_PER_DEGREE_LAT = 111_320;

/** The fixture places as candidates around a point (no intent or radius filter). */
export function fakeCandidatesAround(
  lat: number,
  lng: number,
  places: readonly FakePlace[] = FAKE_PLACES,
): PlaceCandidate[] {
  const metresPerDegreeLng =
    METRES_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180);
  return places.map(({ northM, eastM, intents, ...place }) => {
    void intents;
    return {
      ...place,
      types: [...place.types],
      lat: lat + northM / METRES_PER_DEGREE_LAT,
      lng: lng + eastM / metresPerDegreeLng,
    };
  });
}

/** Deterministic PlacesProvider: the fixture places matching the intent and radius. */
export class FakePlacesProvider implements PlacesProvider {
  readonly calls: SearchNearbyArgs[] = [];
  private readonly places: readonly FakePlace[];

  constructor(places: readonly FakePlace[] = FAKE_PLACES) {
    this.places = places;
  }

  async searchNearby(
    args: SearchNearbyArgs,
  ): Promise<{ candidates: PlaceCandidate[] }> {
    this.calls.push(args);
    const matching = this.places.filter(
      (place) =>
        args.intent === "surprise" || place.intents.includes(args.intent),
    );
    const candidates = fakeCandidatesAround(
      args.lat,
      args.lng,
      matching,
    ).filter(
      (place) =>
        haversineKm(args.lat, args.lng, place.lat, place.lng) * 1000 <=
        args.radiusM,
    );
    return { candidates };
  }
}
