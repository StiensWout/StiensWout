import assert from "node:assert/strict";
import { test } from "node:test";
import { mergedT3 } from "./github.mjs";
import { breakdown, classify, downloads, inferArea } from "./stats.mjs";
import { skyline, television, tram, parked } from "./render.mjs";

const pr = number => ({
  number, author: { login: "StiensWout" }, mergedAt: "2026-06-05T13:00:00Z",
  title: "perf(client-runtime): faster replay",
});
function page(nodes, issueCount, endCursor = null) {
  return {search: {nodes, issueCount, pageInfo: {endCursor, hasNextPage: !!endCursor}}};
}

test("over 1,000 merges split at a UTC day boundary and every page counts", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const ranges = new Set();
  const t3 = await mergedT3(yesterday, 1001, (_, {q, after}) => {
    assert.match(q, /^repo:pingdotgg\/t3code author:StiensWout is:pr is:merged /);
    const range = q.split("merged:")[1].split(" ")[0];
    ranges.add(range);
    if (range === `${yesterday}..${today}`) return page([pr(1)], 1001);
    if (range === `${today}..${today}`) return page([pr(1001)], 1);
    assert.equal(range, `${yesterday}..${yesterday}`);
    const start = Number(after);
    const next = start + 100;
    return page(Array.from({length: 100}, (_, i) => pr(start + i + 1)), 1000, next < 1000 ? String(next) : null);
  });
  assert.equal(ranges.size, 3);
  const stats = breakdown([...t3.values()]);
  assert.equal(stats.merged, 1001);
  assert.equal(stats.areas.Shared.Perf, 1001);
  assert.equal(stats.kinds.Perf, 1001);
  assert.equal(stats.totals.Shared, 1001);
  assert.equal(tram("dark", stats).match(/aria-label="1,001"/g).length, 4);
});

test("incomplete or overlapping pages cannot replace the last complete chart", async () => {
  const now = new Date().toISOString();
  await assert.rejects(mergedT3(now, 2, () => page([pr(1)], 2)), /Incomplete/);
  await assert.rejects(mergedT3(now, 2, () => page([pr(1), pr(1)], 2)), /duplicate/);
  await assert.rejects(mergedT3(now, 1, () => page([{...pr(1), author: {login: "someone-else"}}], 1)), /Unexpected/);
});

test("each change has a single kind and primary area", () => {
  assert.deepEqual(classify("fix(web,server)!: reconnect"), {kind: "Fixes", area: "Web"});
  assert.deepEqual(classify("test(mobile-nitro): resume"), {kind: "Tests", area: "Mobile"});
  assert.deepEqual(classify("feat(acp): import history"), {kind: "Features", area: "Providers"});
  assert.deepEqual(classify("Legacy title"), {kind: "Other", area: undefined});
  assert.equal(inferArea(["apps/server/x.ts", "apps/web/y.spec.ts"]), "Server");
  assert.equal(inferArea(["apps/server/x.ts", "apps/web/y.ts"]), "Shared");
  assert.equal(inferArea(["packages/provider-pi/index.ts"]), "Providers");
  assert.equal(inferArea(["apps/server/x.test.ts"]), "Server");
  assert.equal(inferArea([".github/workflows/test.yml"]), "Tools");
});

test("installer totals include prereleases, excluding drafts and update files", () => {
  const asset = (name, count) => ({name, download_count: count});
  const totals = downloads([
    {draft: true, assets: [asset("internal.exe", 100)]},
    {assets: [asset("app.dmg", 11), asset("app-mac-arm64.zip", 4), asset("app.exe", 17)]},
    {prerelease: true, assets: [asset("app.deb", 7), asset("app.AppImage", 2), asset("app.exe.blockmap", 17)]},
  ]);
  assert.deepEqual(totals, {macOS: 15, Windows: 17, Linux: 9});
});

test("all artwork updates from its input and has a static fallback", () => {
  const days = Array(112).fill("NONE");
  const dark = skyline(days);
  days[111] = "FOURTH_QUARTILE";
  assert.notEqual(skyline(days), dark);
  assert.throws(() => skyline(days.slice(1)), /Incomplete/);
  for (const theme of ["light", "dark"]) {
    const stats = breakdown([classify("perf(server): quicker reads")]);
    const grid = tram(theme, stats);
    assert.match(grid, /1 perf/);
    assert.match(grid, /Server 1\./);
    assert.match(grid, /prefers-reduced-motion:no-preference/);
    assert.match(grid, /id="car" transform="translate\(641 0\)"/);
    assert.doesNotMatch(parked(grid), /animation|@keyframes/);
    assert.match(parked(grid), /id="car" transform="translate\(641 0\)"/);
    const tv = television(theme, {streamer: 31, platforms: {Linux: 80, macOS: 40, Windows: 2}});
    assert.match(tv, /122 installer downloads/);
    assert.match(tv, /31 of my pull requests/);
    assert.doesNotMatch(grid + tv, /{{|NaN|undefined|infinite/);
  }
});
