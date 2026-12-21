import { setTimeout as delay } from "node:timers/promises";
import { breakdown, classify, downloads, inferArea } from "./stats.mjs";

const T3 = "pingdotgg/t3code";
const STREAMER = "Mr-Streamer-OSS/MrStreamer";
const LOGIN = "StiensWout";

async function request(path, body, retry = true) {
  const res = await fetch("https://api.github.com/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      "content-type": "application/json",
      "user-agent": "StiensWout-profile",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  if (retry && res.status >= 500) {
    await res.body?.cancel();
    await delay(1000);
    return request(path, body, false);
  }
  if (!res.ok) throw new Error(`GitHub ${path}: ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json;
}

async function graphql(query, variables) {
  const {data} = await request("graphql", {query, variables});
  return data;
}

async function* pages(path) {
  for (let page = 1; ; page++) {
    const batch = await request(`${path}?per_page=100&page=${page}`);
    yield* batch;
    if (batch.length < 100) return;
  }
}

class IncompleteHistory extends Error {}

const merged = repo => `repo:${repo} author:${LOGIN} is:pr is:merged`;
const day = time => Math.floor(time / 86400000);
const date = n => new Date(n * 86400000).toISOString().slice(0, 10);

// Search only the public project. Split oversized ranges into disjoint UTC
// days before paging: GitHub search exposes at most 1,000 results per query.
export async function mergedT3(createdAt, expected, query = graphql) {
  const prs = new Map();
  async function collect(from, to) {
    const q = `${merged(T3)} merged:${date(from)}..${date(to)} sort:created-asc`;
    let after = null;
    do {
      const {search} = await query(`query($q: String!, $after: String) {
        search(type: ISSUE, query: $q, first: 100, after: $after) {
          issueCount pageInfo { endCursor hasNextPage }
          nodes { ... on PullRequest { number title mergedAt author { login } } }
        }
      }`, {q, after});
      if (search.issueCount > 1000) {
        if (from >= to || after) throw new Error("Cannot page this merge range safely");
        const mid = Math.floor((from + to) / 2);
        await collect(from, mid);
        await collect(mid + 1, to);
        return;
      }
      for (const pr of search.nodes) {
        if (!pr?.mergedAt || pr.author?.login !== LOGIN || prs.has(pr.number)) {
          throw new Error("Unexpected or duplicate T3 Code PR");
        }
        prs.set(pr.number, classify(pr.title));
      }
      const {hasNextPage, endCursor} = search.pageInfo;
      if (hasNextPage && (!endCursor || endCursor === after)) throw new Error("Missing merge history cursor");
      after = hasNextPage ? endCursor : null;
    } while (after);
  }
  await collect(day(Date.parse(createdAt)), day(Date.now()));
  if (!expected || prs.size !== expected) throw new IncompleteHistory("Incomplete T3 Code merge history");
  return prs;
}

// Resolve only unscoped PRs. Batch the first page, then follow large diffs.
async function resolveFiles(prs) {
  const missing = [...prs.keys()].filter(number => !prs.get(number).area);
  for (let i = 0; i < missing.length; i += 15) {
    const batch = missing.slice(i, i + 15);
    const selection = batch.map(n => `pr${n}: pullRequest(number: ${n}) {
      files(first: 100) { nodes { path } pageInfo { hasNextPage } }
    }`).join("\n");
    const {repository} = await graphql(`query { repository(owner: "pingdotgg", name: "t3code") { ${selection} } }`);
    for (const n of batch) {
      const files = repository["pr" + n]?.files;
      const paths = [];
      if (files?.nodes?.every(file => file?.path) && !files.pageInfo.hasNextPage) {
        for (const file of files.nodes) paths.push(file.path);
      } else {
        for await (const file of pages(`repos/${T3}/pulls/${n}/files`)) paths.push(file.filename);
      }
      prs.get(n).area = inferArea(paths);
    }
  }
}

async function snapshot() {
  const {user, repo, t3Count, msCount} = await graphql(`query($login: String!, $t3: String!, $ms: String!) {
    user(login: $login) { contributionsCollection { contributionCalendar {
      weeks { contributionDays { contributionLevel } }
    } } }
    repo: repository(owner: "pingdotgg", name: "t3code") { createdAt }
    t3Count: search(type: ISSUE, query: $t3) { issueCount }
    msCount: search(type: ISSUE, query: $ms) { issueCount }
  }`, {login: LOGIN, t3: merged(T3), ms: merged(STREAMER)});
  const days = user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
  const streamer = msCount.issueCount;
  if (!streamer) throw new Error("Missing Mr. Streamer PR count");
  const t3 = await mergedT3(repo.createdAt, t3Count.issueCount);
  await resolveFiles(t3);
  const releases = [];
  for await (const release of pages(`repos/${STREAMER}/releases`)) releases.push(release);
  const platforms = downloads(releases);
  if (!Object.values(platforms).every(n => Number.isSafeInteger(n) && n > 0)) throw new Error("Incomplete release data");
  return {days: days.slice(-112).map(d => d.contributionLevel), t3: breakdown([...t3.values()]), streamer, platforms};
}

// A PR can merge between the initial count and the last page. Take one
// fresh snapshot in that case, never publish a partially counted grid.
export async function loadStats() {
  try {
    return await snapshot();
  } catch (error) {
    if (!(error instanceof IncompleteHistory)) throw error;
    return snapshot();
  }
}
