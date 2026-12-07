import { describe, expect, it } from "vitest";
import { pairKey, singleCycle } from "@/lib/draw";

function assertSingleLoop(ids: string[], pairs: Array<[string, string]>) {
  const next = new Map(pairs);
  expect(pairs).toHaveLength(ids.length);
  expect(new Set(pairs.map(([g]) => g)).size).toBe(ids.length);
  expect(new Set(pairs.map(([, r]) => r)).size).toBe(ids.length);
  for (const [g, r] of pairs) expect(g).not.toBe(r);
  let cur = ids[0];
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    seen.add(cur);
    cur = next.get(cur)!;
  }
  expect(cur).toBe(ids[0]);
  expect(seen.size).toBe(ids.length);
}

describe("singleCycle", () => {
  it("never assigns anyone to themselves and forms one loop (1,000 runs)", () => {
    for (let run = 0; run < 1000; run++) {
      const n = 3 + (run % 30);
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      assertSingleLoop(ids, singleCycle(ids));
    }
  });

  it("has no 2-person swaps", () => {
    for (let run = 0; run < 200; run++) {
      const pairs = new Map(singleCycle(["a", "b", "c", "d", "e"]));
      for (const [g, r] of pairs) expect(pairs.get(r)).not.toBe(g);
    }
  });

  it("rejects fewer than 3 people and duplicates", () => {
    expect(() => singleCycle(["a", "b"])).toThrow("need_at_least_3");
    expect(() => singleCycle(["a", "a", "b"])).toThrow("duplicate_ids");
  });
});

describe("singleCycle with exclusions", () => {
  it("never pairs excluded people, in either direction (500 runs)", () => {
    const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
    const excluded = new Set([pairKey("p0", "p1"), pairKey("p2", "p3"), pairKey("p4", "p5"), pairKey("p0", "p6")]);
    for (let run = 0; run < 500; run++) {
      const pairs = singleCycle(ids, excluded);
      assertSingleLoop(ids, pairs);
      for (const [g, r] of pairs) expect(excluded.has(pairKey(g, r))).toBe(false);
    }
  });

  it("finds the only valid loop when exclusions are tight", () => {
    // 4 people; a can only be next to c and d, b only next to c and d → loops a-c-b-d or a-d-b-c
    const excluded = new Set([pairKey("a", "b"), pairKey("c", "d")]);
    for (let run = 0; run < 100; run++) {
      const pairs = singleCycle(["a", "b", "c", "d"], excluded);
      for (const [g, r] of pairs) expect(excluded.has(pairKey(g, r))).toBe(false);
    }
  });

  it("reports impossible exclusions", () => {
    // 3 people: the only loops use all three edges, so excluding one makes it impossible
    expect(() => singleCycle(["a", "b", "c"], new Set([pairKey("a", "b")]))).toThrow("exclusions_impossible");
  });
});
