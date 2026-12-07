import { randomInt } from "node:crypto";

/** Fisher–Yates with a CSPRNG. */
export function shuffle<T>(items: readonly T[], rand: (max: number) => number = randomInt): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Order-independent key for an exclusion pair. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Single-cycle derangement: everyone gives to the next person in a random loop.
 * Nobody draws themselves and there are no 2-person swaps (n ≥ 3).
 * `excluded` holds pairKey()s that must not be giver→receiver in EITHER direction.
 * Lives only in memory — never log or persist the result.
 */
export function singleCycle(
  ids: readonly string[],
  excluded: ReadonlySet<string> = new Set(),
  rand?: (max: number) => number,
): Array<[string, string]> {
  if (ids.length < 3) throw new Error("need_at_least_3");
  if (new Set(ids).size !== ids.length) throw new Error("duplicate_ids");

  const ok = (a: string, b: string) => !excluded.has(pairKey(a, b));
  const toPairs = (order: string[]) => order.map((g, i) => [g, order[(i + 1) % order.length]] as [string, string]);

  if (excluded.size === 0) return toPairs(shuffle(ids, rand));

  // 1) cheap: random loops until one respects every exclusion
  for (let attempt = 0; attempt < 5000; attempt++) {
    const order = shuffle(ids, rand);
    if (order.every((g, i) => ok(g, order[(i + 1) % order.length]))) return toPairs(order);
  }

  // 2) thorough: randomised backtracking search for a valid loop (bounded)
  const start = shuffle(ids, rand);
  const path = [start[0]];
  const used = new Set(path);
  let steps = 0;
  const dfs = (): boolean => {
    if (++steps > 200_000) return false;
    if (path.length === ids.length) return ok(path[path.length - 1], path[0]);
    for (const next of shuffle(ids, rand)) {
      if (used.has(next) || !ok(path[path.length - 1], next)) continue;
      path.push(next);
      used.add(next);
      if (dfs()) return true;
      path.pop();
      used.delete(next);
    }
    return false;
  };
  if (dfs()) return toPairs(path);
  throw new Error("exclusions_impossible");
}
