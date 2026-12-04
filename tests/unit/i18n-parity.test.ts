import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

function collect(
  node: unknown,
  prefix = "",
  out: Record<string, unknown> = {},
): Record<string, unknown> {
  if (node !== null && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      collect(v, prefix ? `${prefix}.${k}` : k, out);
    }
  } else {
    out[prefix] = node;
  }
  return out;
}

const enFlat = collect(en);
const itFlat = collect(it_);

describe("message parity", () => {
  it("has the same keys in en and it", () => {
    expect(Object.keys(itFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it("has only non-empty string values", () => {
    for (const flat of [enFlat, itFlat]) {
      for (const value of Object.values(flat)) {
        expect(typeof value).toBe("string");
        expect((value as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("has the expected keys", () => {
    expect(Object.keys(enFlat).sort()).toEqual([
      "Footer.contact",
      "Footer.cookieSettings",
      "Footer.cookies",
      "Footer.legal",
      "Footer.privacy",
      "Footer.terms",
      "Landing.check.disclaimer",
      "Landing.check.green",
      "Landing.check.greenLabel",
      "Landing.check.lead",
      "Landing.check.red",
      "Landing.check.redLabel",
      "Landing.check.title",
      "Landing.check.yellow",
      "Landing.check.yellowLabel",
      "Landing.coming.badge",
      "Landing.coming.escapeBody",
      "Landing.coming.escapeTitle",
      "Landing.coming.escapeUi",
      "Landing.coming.escapeUiMeta",
      "Landing.coming.lead",
      "Landing.coming.localBody",
      "Landing.coming.localTitle",
      "Landing.coming.localUi",
      "Landing.coming.localUiMeta",
      "Landing.coming.planBody",
      "Landing.coming.planTitle",
      "Landing.coming.planUi1",
      "Landing.coming.planUi2",
      "Landing.coming.planUi3",
      "Landing.coming.planUiNote",
      "Landing.coming.title",
      "Landing.faq.a1",
      "Landing.faq.a2",
      "Landing.faq.a3",
      "Landing.faq.a4",
      "Landing.faq.link",
      "Landing.faq.q1",
      "Landing.faq.q2",
      "Landing.faq.q3",
      "Landing.faq.q4",
      "Landing.faq.title",
      "Landing.hero.cta",
      "Landing.hero.eyebrow",
      "Landing.hero.free",
      "Landing.hero.lead",
      "Landing.hero.secondary",
      "Landing.hero.title",
      "Landing.how.lead",
      "Landing.how.step1Body",
      "Landing.how.step1Title",
      "Landing.how.step2Body",
      "Landing.how.step2Title",
      "Landing.how.step3Body",
      "Landing.how.step3Title",
      "Landing.how.title",
      "Landing.mock.card1Name",
      "Landing.mock.card1PlanB",
      "Landing.mock.card1Price",
      "Landing.mock.card1Why",
      "Landing.mock.card2Name",
      "Landing.mock.card2PlanB",
      "Landing.mock.card2Price",
      "Landing.mock.card2Why",
      "Landing.mock.card3Name",
      "Landing.mock.card3PlanB",
      "Landing.mock.card3Price",
      "Landing.mock.card3Why",
      "Landing.mock.confidence",
      "Landing.mock.example",
      "Landing.mock.go",
      "Landing.mock.homeCheck",
      "Landing.mock.homeCheckHint",
      "Landing.mock.homeCity",
      "Landing.mock.homeNow",
      "Landing.mock.homeNowHint",
      "Landing.mock.homeVote",
      "Landing.mock.homeVoteHint",
      "Landing.mock.menuItem1",
      "Landing.mock.menuItem2",
      "Landing.mock.menuItem3",
      "Landing.mock.menuItem4",
      "Landing.mock.menuItem5",
      "Landing.mock.menuPrice1",
      "Landing.mock.menuPrice2",
      "Landing.mock.menuPrice3",
      "Landing.mock.menuPrice4",
      "Landing.mock.menuPrice5",
      "Landing.mock.menuTitle",
      "Landing.mock.nowLabel",
      "Landing.mock.openUntil",
      "Landing.mock.planB",
      "Landing.mock.spin",
      "Landing.mock.verdictHidden",
      "Landing.mock.verdictLabel",
      "Landing.mock.verdictRange",
      "Landing.mock.verdictTitle",
      "Landing.mock.voteCardMeta",
      "Landing.mock.voteCardTitle",
      "Landing.mock.voteMatch",
      "Landing.mock.voteNo",
      "Landing.mock.voteProgress",
      "Landing.mock.voteYes",
      "Landing.mock.walk",
      "Landing.now.cardOf",
      "Landing.now.carouselLabel",
      "Landing.now.lead",
      "Landing.now.modeBleisure",
      "Landing.now.modeEvening",
      "Landing.now.modeSlow",
      "Landing.now.modeStroller",
      "Landing.now.modesTitle",
      "Landing.now.pause",
      "Landing.now.play",
      "Landing.now.title",
      "Landing.photos.amsterdam",
      "Landing.photos.barcelona",
      "Landing.photos.changes",
      "Landing.photos.lisbon",
      "Landing.photos.list",
      "Landing.photos.paris",
      "Landing.photos.rome",
      "Landing.photos.via",
      "Landing.pricing.annualDetail",
      "Landing.pricing.annualName",
      "Landing.pricing.checkPackDetail",
      "Landing.pricing.checkPackName",
      "Landing.pricing.free",
      "Landing.pricing.lead",
      "Landing.pricing.link",
      "Landing.pricing.perYear",
      "Landing.pricing.title",
      "Landing.pricing.tripPassDetail",
      "Landing.pricing.tripPassName",
      "Landing.vote.badge",
      "Landing.vote.lead",
      "Landing.vote.title",
      "Landing.waitlist.lead",
      "Landing.waitlist.next1",
      "Landing.waitlist.next2",
      "Landing.waitlist.next3",
      "Landing.waitlist.nextTitle",
      "Landing.waitlist.soon",
      "Landing.waitlist.title",
      "Language.en",
      "Language.it",
      "Language.label",
      "Metadata.description",
      "Metadata.title",
      "Nav.cta",
      "Nav.faq",
      "Nav.home",
      "Nav.main",
      "Nav.pricing",
      "Nav.skip",
      "NotFound.description",
      "NotFound.title",
      "Pricing.title",
      "Theme.dark",
      "Theme.label",
      "Theme.light",
      "Theme.system",
    ]);
  });

  it("keeps the {brand} placeholder in every locale", () => {
    for (const [key, value] of Object.entries(enFlat)) {
      if ((value as string).includes("{brand}")) {
        expect(itFlat[key]).toContain("{brand}");
      }
    }
  });
});
