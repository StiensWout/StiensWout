// The first title tag and scope describe one primary change per merged PR.
// Keep this order in sync with the labels on the tram artwork.
export const kinds = ["Fixes", "Perf", "Features", "Tests", "Other"];
const scopes = {
  Web: ["web", "ui"],
  Server: ["server"],
  Shared: ["shared", "client-runtime", "contracts", "client", "clients"],
  Mobile: ["mobile", "mobile-nitro", "ios", "android"],
  Providers: ["provider", "providers", "pi", "acp", "acp-registry", "provider-pi",
    "provider-acp", "codex", "opencode", "claude", "antigravity", "cursor", "grok", "muse"],
  Desktop: ["desktop"],
  Tools: ["cli", "evals", "ci", "scenarios", "deps"],
};
export const areas = Object.keys(scopes);

const tags = new Map([["fix", "Fixes"], ["perf", "Perf"], ["feat", "Features"], ["test", "Tests"]]);

export function classify(title) {
  const match = title.match(/^([a-z]+)(?:\(([^)]+)\))?!?:/);
  const tag = match?.[1];
  const scope = match?.[2]?.split(/[,/]/)[0].trim().toLowerCase();
  const kind = tags.get(tag) ?? "Other";
  return { kind, area: areas.find(name => scopes[name].includes(scope)) };
}

function fileArea(path) {
  if (/^(apps\/server\/src\/provider\/Layers\/|packages\/provider-|packages\/effect-acp\/)/.test(path)) return "Providers";
  if (/^(packages\/ssh|apps\/server)\//.test(path)) return "Server";
  if (path.startsWith("apps/web/")) return "Web";
  if (path.startsWith("apps/desktop/")) return "Desktop";
  if (/^apps\/mobile(-nitro)?\//.test(path)) return "Mobile";
  if (/^(packages|native)\//.test(path)) return "Shared";
}

export function inferArea(paths) {
  const source = paths.filter(path => !/\.(spec|test)\.|\/tests?\/|__tests__|\/e2e\//.test(path));
  let names = new Set(source.map(fileArea).filter(Boolean));
  if (!names.size) names = new Set(paths.map(fileArea).filter(Boolean));
  if (names.size > 1) return "Shared";
  return [...names][0] ?? "Tools";
}

export function breakdown(prs) {
  const grid = Object.fromEntries(areas.map(name => [name, Object.fromEntries(kinds.map(kind => [kind, 0]))]));
  for (const {area, kind} of prs) grid[area][kind]++;
  const totals = Object.fromEntries(areas.map(name => [name, kinds.reduce((n, k) => n + grid[name][k], 0)]));
  const counts = Object.fromEntries(kinds.map(k => [k, areas.reduce((n, name) => n + grid[name][k], 0)]));
  return { merged: prs.length, kinds: counts, areas: grid, totals };
}

// Only count installers from public releases, including prereleases.
const installers = {
  macOS: /\.dmg$|-mac-.*\.zip$/,
  Windows: /\.exe$/,
  Linux: /\.AppImage$|\.deb$/,
};

export function downloads(releases) {
  const platforms = { macOS: 0, Windows: 0, Linux: 0 };
  for (const release of releases) {
    if (release.draft) continue;
    for (const asset of release.assets) {
      const platform = Object.keys(installers).find(os => installers[os].test(asset.name));
      if (platform) platforms[platform] += asset.download_count;
    }
  }
  return platforms;
}
