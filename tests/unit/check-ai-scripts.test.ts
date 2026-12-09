import { describe, expect, it } from "vitest";
import { FakeAiProvider } from "@/server/ai/fake";
import type { AiProvider } from "@/server/ai/provider";
import {
  CHECK_AI_SCRIPTS,
  selectCheckProvider,
} from "@/server/check/ai-scripts";
import { CheckAiOutput } from "@/server/check/schema";

const real: AiProvider = {
  generate: () => Promise.reject(new Error("real provider")),
};

describe("x-test-ai-script provider selection", () => {
  it("every scripted output is valid for the Check schema", () => {
    expect(Object.keys(CHECK_AI_SCRIPTS)).toEqual(
      expect.arrayContaining(["menu_ok", "unsupported"]),
    );
    for (const script of Object.values(CHECK_AI_SCRIPTS)) {
      expect(CheckAiOutput.safeParse(script).success).toBe(true);
    }
  });

  it("in stub mode off Vercel, a known script selects a scripted fake", async () => {
    const provider = selectCheckProvider({
      authMode: "stub",
      onVercel: false,
      scriptHeader: "unsupported",
      fallback: () => real,
    });
    expect(provider).toBeInstanceOf(FakeAiProvider);
    const result = await provider.generate({
      model: "claude-opus-5-5",
      effort: "medium",
      system: "s",
      content: [],
      schema: CheckAiOutput,
      maxTokens: 10,
    });
    expect(result.output.photoType).toBe("unsupported");
  });

  it("is ignored outside stub mode", () => {
    for (const authMode of ["clerk", "off"] as const) {
      expect(
        selectCheckProvider({
          authMode,
          onVercel: false,
          scriptHeader: "menu_ok",
          fallback: () => real,
        }),
      ).toBe(real);
    }
  });

  it("is ignored on Vercel even if stub were somehow set", () => {
    expect(
      selectCheckProvider({
        authMode: "stub",
        onVercel: true,
        scriptHeader: "menu_ok",
        fallback: () => real,
      }),
    ).toBe(real);
  });

  it("an unknown or missing script name falls back to the configured provider", () => {
    for (const scriptHeader of ["nope", null, "__proto__", "constructor"]) {
      expect(
        selectCheckProvider({
          authMode: "stub",
          onVercel: false,
          scriptHeader,
          fallback: () => real,
        }),
      ).toBe(real);
    }
  });
});
