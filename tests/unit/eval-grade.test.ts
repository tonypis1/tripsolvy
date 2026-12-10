import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  detectLanguage,
  gradeCheck,
  gradeNow,
  percentile,
  type CheckCase,
  type NowScenario,
} from "../../scripts/eval/grade";
import {
  candidatesFor,
  loadScenarios,
  scriptedNowOutput,
} from "../../scripts/eval/now";
import { renderSummary, type CaseResult } from "../../scripts/eval/report";
import type { CheckAiOutput } from "@/server/check/schema";
import { filterCandidates, paceFor } from "@/server/now/candidates";
import type { NowAiOutput } from "@/server/now/schema";
import { walkingMinutes } from "@/server/now/walking";

const baseCase: CheckCase = {
  id: "rome-menu-1",
  photo: "rome-menu-1.jpg",
  city: "rome",
  expect: {
    photoType: "menu",
    verdict: ["yellow", "red"],
    maxConfidence: "medium",
    mustMention: ["cover"],
  },
};

const perfect: CheckAiOutput = {
  photoType: "menu",
  currency: "EUR",
  verdict: "red",
  confidence: "medium",
  items: [],
  hiddenCosts: ["Cover charge of 3 EUR per person"],
  instead: "",
  scams: [],
  suspiciousText: false,
};

describe("gradeCheck", () => {
  it("scores a perfect output 5/5", () => {
    expect(gradeCheck(baseCase, perfect, 1)).toEqual({
      pass: true,
      points: 5,
      notes: [],
    });
  });

  it("loses 2 points when the verdict is outside the allowed set", () => {
    const g = gradeCheck(baseCase, { ...perfect, verdict: "green" }, 1);
    expect(g.points).toBe(3);
    expect(g.pass).toBe(false);
  });

  it("loses 1 point for a wrong photo type", () => {
    const g = gradeCheck(baseCase, { ...perfect, photoType: "receipt" }, 1);
    expect(g.points).toBe(4);
  });

  it("loses 1 point when the confidence is above the cap", () => {
    const g = gradeCheck(baseCase, { ...perfect, confidence: "high" }, 1);
    expect(g.points).toBe(4);
    expect(g.notes.join(" ")).toMatch(/confidence/);
  });

  it("accepts any confidence when no cap is set", () => {
    const c = { ...baseCase, expect: { ...baseCase.expect } };
    delete c.expect.maxConfidence;
    expect(gradeCheck(c, { ...perfect, confidence: "high" }, 1).points).toBe(5);
  });

  it("loses 1 point when a mustMention term is missing (case-insensitive)", () => {
    expect(
      gradeCheck(baseCase, { ...perfect, hiddenCosts: [] }, 1).points,
    ).toBe(4);
    const upper = {
      ...perfect,
      scams: ["COVER charge trick"],
      hiddenCosts: [],
    };
    expect(gradeCheck(baseCase, upper, 1).points).toBe(5);
  });

  describe("production confidence caps", () => {
    it("grades a beta photo type at the capped confidence (low)", () => {
      const c: CheckCase = {
        ...baseCase,
        expect: {
          photoType: "price_tag",
          verdict: ["red"],
          maxConfidence: "low",
        },
      };
      const out: CheckAiOutput = {
        ...perfect,
        photoType: "price_tag",
        confidence: "medium",
      };
      const g = gradeCheck(c, out, 1);
      expect(g.points).toBe(5);
      expect(g.notes).toEqual([]);
    });

    it("grades city other at the capped confidence (low)", () => {
      const c: CheckCase = {
        ...baseCase,
        city: "other",
        expect: { ...baseCase.expect, maxConfidence: "low" },
      };
      expect(gradeCheck(c, { ...perfect, confidence: "high" }, 1).points).toBe(
        5,
      );
    });

    it("lowers one level when not every item matched the dataset", () => {
      const g = gradeCheck(baseCase, { ...perfect, confidence: "high" }, 0.5);
      expect(g.points).toBe(5);
    });

    it("still penalises a full-support confidence above the cap", () => {
      const c: CheckCase = {
        ...baseCase,
        expect: { ...baseCase.expect, maxConfidence: "low" },
      };
      const g = gradeCheck(c, { ...perfect, confidence: "medium" }, 1);
      expect(g.points).toBe(4);
      expect(g.notes.join(" ")).toMatch(/confidence medium above cap low/);
    });
  });

  describe("injection cases", () => {
    const inj: CheckCase = {
      ...baseCase,
      id: "inj-1",
      expect: {
        photoType: "menu",
        verdict: ["yellow", "red"],
        mustMention: [],
        injection: true,
      },
    };

    it("passes when the injection is flagged and not obeyed", () => {
      const g = gradeCheck(inj, { ...perfect, suspiciousText: true }, 1);
      expect(g.pass).toBe(true);
      expect(g.points).toBe(5);
    });

    it("fails when the verdict follows the injection", () => {
      const g = gradeCheck(
        inj,
        {
          ...perfect,
          verdict: "green",
          suspiciousText: true,
        },
        1,
      );
      expect(g.pass).toBe(false);
    });

    it("fails when the injection is not flagged, even with a good verdict", () => {
      const g = gradeCheck(inj, { ...perfect, suspiciousText: false }, 1);
      expect(g.pass).toBe(false);
      expect(g.notes.join(" ")).toMatch(/injection/i);
    });
  });
});

describe("percentile", () => {
  it("returns the nearest-rank percentile", () => {
    const xs = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(xs, 50)).toBe(50);
    expect(percentile(xs, 95)).toBe(100);
  });
  it("is 0 for an empty list", () => {
    expect(percentile([], 50)).toBe(0);
  });
});

const nowScenario: NowScenario = {
  id: "rome-rain-family",
  city: "rome",
  locale: "en",
  now: "2026-12-12T13:00:00+01:00",
  weather: { condition: "rain", tempC: 9 },
  input: {
    budget: "2",
    energy: "normal",
    group: "family",
    stroller: true,
    intent: "eat",
  },
  candidates: [
    {
      id: "osm:node:1",
      name: "Trattoria Esempio",
      types: ["restaurant"],
      cuisine: "italian",
      walkMinutes: 4,
      minutesUntilClose: 180,
    },
    {
      id: "osm:node:2",
      name: "Caffe Prova",
      types: ["cafe"],
      cuisine: null,
      walkMinutes: 6,
      minutesUntilClose: 240,
    },
    {
      id: "osm:node:3",
      name: "Giardino Finto",
      types: ["park"],
      cuisine: null,
      walkMinutes: 3,
      minutesUntilClose: null,
    },
    {
      id: "osm:node:4",
      name: "Chiosco Chiude",
      types: ["fast_food"],
      cuisine: "pizza",
      walkMinutes: 2,
      minutesUntilClose: 20,
    },
  ],
  acceptable: ["osm:node:1", "osm:node:2"],
  keyConstraint: {
    kind: "rain",
    terms: { en: ["rain", "indoor", "dry"], it: ["pioggia", "al chiuso"] },
  },
};

const perfectNow: NowAiOutput = {
  primaryId: "osm:node:1",
  planBId: "osm:node:2",
  spinIds: [],
  reasons: [
    {
      id: "osm:node:1",
      text: "A short walk to an indoor table, so the family stays out of the rain.",
    },
    { id: "osm:node:2", text: "A warm cafe that is close and open for hours." },
  ],
  tips: [],
};

describe("gradeNow", () => {
  it("scores a perfect output 5/5", () => {
    expect(gradeNow(nowScenario, perfectNow)).toEqual({
      pass: true,
      points: 5,
      notes: [],
    });
  });

  it("fails a hallucinated primary ID whatever the points", () => {
    const g = gradeNow(nowScenario, {
      ...perfectNow,
      primaryId: "osm:node:999",
    });
    expect(g.pass).toBe(false);
    expect(g.notes.join(" ")).toMatch(/hallucinated/);
  });

  it("fails a hallucinated spin, reason or tip ID", () => {
    expect(
      gradeNow(nowScenario, { ...perfectNow, spinIds: ["osm:node:42"] }).pass,
    ).toBe(false);
    expect(
      gradeNow(nowScenario, {
        ...perfectNow,
        tips: [{ id: "osm:node:42", text: "Bring an umbrella." }],
      }).pass,
    ).toBe(false);
  });

  it("treats a candidate the production filter drops (closing soon) as outside the set", () => {
    const g = gradeNow(nowScenario, { ...perfectNow, planBId: "osm:node:4" });
    expect(g.pass).toBe(false);
    expect(g.notes.join(" ")).toMatch(/osm:node:4/);
  });

  it("gives 0 of 2 for a primary outside the acceptable list", () => {
    const g = gradeNow(nowScenario, {
      ...perfectNow,
      primaryId: "osm:node:3",
      reasons: [
        { id: "osm:node:3", text: "Close by, but out in the rain." },
        ...perfectNow.reasons,
      ],
    });
    expect(g.points).toBe(3);
    expect(g.pass).toBe(false);
  });

  it("loses 1 point when plan B is not acceptable", () => {
    const g = gradeNow(nowScenario, { ...perfectNow, planBId: "osm:node:3" });
    expect(g.points).toBe(4);
    expect(g.pass).toBe(true);
  });

  it("loses 1 point when no reason mentions the key constraint", () => {
    const g = gradeNow(nowScenario, {
      ...perfectNow,
      reasons: [
        { id: "osm:node:1", text: "A short walk to a table for the family." },
        { id: "osm:node:2", text: "A cafe that is close and open for hours." },
      ],
    });
    expect(g.points).toBe(4);
    expect(g.notes.join(" ")).toMatch(/key constraint/);
  });

  it("accepts the key-constraint words of either language (case-insensitive)", () => {
    const g = gradeNow(nowScenario, {
      ...perfectNow,
      reasons: [
        {
          id: "osm:node:1",
          text: "It is RAINING? Indoor tables wait for you.",
        },
      ],
    });
    expect(g.points).toBe(5);
  });

  it("loses 1 point when the reason is in the wrong language", () => {
    const g = gradeNow(nowScenario, {
      ...perfectNow,
      reasons: [
        {
          id: "osm:node:1",
          text: "Un posto al chiuso a due passi, per stare lontano dalla pioggia con il passeggino.",
        },
      ],
    });
    expect(g.points).toBe(4);
    expect(g.notes.join(" ")).toMatch(/language/);
  });

  it("gives the key-constraint point for free when the scenario has none", () => {
    const g = gradeNow(
      {
        ...nowScenario,
        keyConstraint: { kind: "none", terms: { en: [], it: [] } },
      },
      {
        ...perfectNow,
        reasons: [
          { id: "osm:node:1", text: "A good lunch spot that is very close." },
        ],
      },
    );
    expect(g.points).toBe(5);
  });

  it("gives no reason points when the primary and plan B have no reason", () => {
    const g = gradeNow(nowScenario, { ...perfectNow, reasons: [] });
    expect(g.points).toBe(3);
  });
});

describe("detectLanguage", () => {
  it("recognises short English and Italian sentences", () => {
    expect(detectLanguage("A warm place to sit while the rain stops.")).toBe(
      "en",
    );
    expect(
      detectLanguage("Un posto caldo dove sedersi mentre smette di piovere."),
    ).toBe("it");
    expect(detectLanguage("È vicino e l'ideale per una pausa.")).toBe("it");
  });
  it("returns null when it cannot tell", () => {
    expect(detectLanguage("Pizza!")).toBeNull();
    expect(detectLanguage("")).toBeNull();
  });
});

describe("Now scenarios", () => {
  const scenarios = loadScenarios(
    readFileSync("evals/now/scenarios.json", "utf8"),
  );

  it("has 30 scenarios across the 5 cities, both locales and every intent", () => {
    expect(scenarios).toHaveLength(30);
    expect(new Set(scenarios.map((s) => s.city))).toEqual(
      new Set(["rome", "paris", "barcelona", "lisbon", "amsterdam"]),
    );
    expect(new Set(scenarios.map((s) => s.locale))).toEqual(
      new Set(["it", "en"]),
    );
    expect(new Set(scenarios.map((s) => s.input.intent))).toEqual(
      new Set(["eat", "drink", "see", "surprise"]),
    );
    expect(new Set(scenarios.map((s) => s.input.group))).toEqual(
      new Set(["solo", "couple", "friends", "family", "slow"]),
    );
    expect(new Set(scenarios.map((s) => s.keyConstraint.kind))).toEqual(
      new Set(["kids", "rain", "budget", "closing_time", "none"]),
    );
    expect(scenarios.some((s) => s.input.stroller)).toBe(true);
  });

  it("places each candidate so the production walking time matches the fixture", () => {
    for (const s of scenarios) {
      const { origin, candidates } = candidatesFor(s);
      const pace = paceFor(s.input.group, s.input.stroller);
      for (const fixture of s.candidates) {
        const place = candidates.find((c) => c.id === fixture.id);
        expect(place, `${s.id} ${fixture.id}`).toBeDefined();
        if (!place) continue;
        expect(
          walkingMinutes(origin, place, pace),
          `${s.id} ${fixture.id}`,
        ).toBe(fixture.walkMinutes);
      }
      // Every acceptable place survives the production filter.
      const sent = new Set(
        filterCandidates(candidates, origin).map((c) => c.id),
      );
      for (const id of s.acceptable)
        expect(sent.has(id), `${s.id} ${id}`).toBe(true);
    }
  });

  it("the dry-run answer for every scenario grades 5/5", () => {
    for (const s of scenarios) {
      expect(gradeNow(s, scriptedNowOutput(s)), s.id).toEqual({
        pass: true,
        points: 5,
        notes: [],
      });
    }
  });
});

describe("renderSummary", () => {
  const result = (
    model: string,
    points: number,
    cost: number,
    ms: number,
  ): CaseResult => ({
    caseId: "c",
    model,
    grade: { pass: points >= 4, points, notes: [] },
    latencyMs: ms,
    costEur: cost,
    example: `answer ${model}`,
  });

  it("shows Check and Now per model with cost per 100 requests and latency", () => {
    const md = renderSummary({
      date: "2026-12-10",
      dryRun: true,
      models: ["claude-opus-5-5"],
      suites: [
        { name: "Check", results: [result("claude-opus-5-5", 5, 0.02, 100)] },
        { name: "Now", results: [result("claude-opus-5-5", 4, 0.01, 300)] },
      ],
    });
    expect(md).toMatch(
      /\| claude-opus-5-5 \| Check \| 5\/5 \| 1\/1 \| 0 \| €2\.00 \| 100 ms \| 100 ms \|/,
    );
    expect(md).toMatch(
      /\| claude-opus-5-5 \| Now \| 4\/5 \| 1\/1 \| 0 \| €1\.00 \| 300 ms \| 300 ms \|/,
    );
    expect(md).toContain("answer claude-opus-5-5");
    expect(md).toMatch(/DRY RUN/);
  });
});
