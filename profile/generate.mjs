// GITHUB_TOKEN=... node profile/generate.mjs [output directory]
// PROFILE_JSON can point to saved aggregate statistics for an offline build.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStats } from "./github.mjs";
import { skyline, television, tram, parked } from "./render.mjs";

const out = process.argv[2] ?? "dist";
const stats = process.env.PROFILE_JSON ? JSON.parse(readFileSync(process.env.PROFILE_JSON)) : await loadStats();
const images = { "brussels.svg": skyline(stats.days) };
for (const theme of ["dark", "light"]) {
  const ride = tram(theme, stats.t3);
  images[`t3-${theme}.svg`] = ride;
  images[`t3-${theme}-still.svg`] = parked(ride);
  images[`streamer-${theme}.svg`] = television(theme, stats);
}

mkdirSync(out, { recursive: true });
cpSync(new URL("./art/buttons/", import.meta.url), out, { recursive: true });
for (const [name, svg] of Object.entries(images)) writeFileSync(join(out, name), svg);
console.log(`Rendered ${stats.t3.merged} T3 Code PRs and ${stats.streamer} Mr. Streamer PRs.`);
