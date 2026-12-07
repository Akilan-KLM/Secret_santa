import { describe, expect, it } from "vitest";
import { checkPeople, linkSchema, pinProblem, storeOf } from "@/lib/validators";
import { giftIdeasFor } from "@/lib/gift-ideas";

describe("storeOf", () => {
  it.each([
    ["https://www.amazon.in/dp/B0", "amazon"],
    ["https://amzn.in/d/abc", "amazon"],
    ["https://www.flipkart.com/p/itm", "flipkart"],
    ["https://fkrt.it/abc", "flipkart"],
    ["https://myntra.com/x", "other"],
    ["", null],
  ])("%s → %s", (url, store) => expect(storeOf(url)).toBe(store));
});

describe("linkSchema", () => {
  it("accepts https and empty, rejects others", () => {
    expect(linkSchema.safeParse("https://amzn.in/x").success).toBe(true);
    expect(linkSchema.safeParse("").success).toBe(true);
    expect(linkSchema.safeParse("http://amzn.in/x").success).toBe(false);
    expect(linkSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });
});

describe("pinProblem", () => {
  it("rejects short, repeated and common PINs", () => {
    expect(pinProblem("1234567")).toBeTruthy();
    expect(pinProblem("aaaaaaaa")).toBeTruthy();
    expect(pinProblem("12345678")).toBeTruthy();
    expect(pinProblem("christmas2026")).toBeTruthy();
    expect(pinProblem("Jingle-Bells-42")).toBeNull();
  });
});

describe("giftIdeasFor", () => {
  it("stays within budget and puts matching interests first", () => {
    const ideas = giftIdeasFor(["Plants"], 500);
    expect(ideas.every((g) => g.approx <= 500)).toBe(true);
    expect(ideas[0].interests).toContain("Plants");
  });
});

describe("checkPeople", () => {
  it("keeps names with and without emails, lower-cases emails, ignores empty rows", () => {
    const { people, errors } = checkPeople([
      { name: "Akilan", email: "Akilan@Example.com " },
      { name: "Ishwar", email: "" },
      { name: "", email: "" },
    ]);
    expect(errors).toEqual([]);
    expect(people).toEqual([
      { name: "Akilan", email: "akilan@example.com" },
      { name: "Ishwar", email: null },
    ]);
  });

  it("flags bad emails, missing names and duplicates", () => {
    const { people, errors } = checkPeople([
      { name: "Bad", email: "not-an-email" },
      { name: "", email: "x@x.com" },
      { name: "A", email: "a@x.com" },
      { name: "a", email: "" },
      { name: "B", email: "A@x.com" },
    ]);
    expect(people).toEqual([{ name: "A", email: "a@x.com" }]);
    expect(errors).toHaveLength(4);
  });
});
