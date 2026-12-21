import { readFileSync } from "node:fs";
import { areas, kinds } from "./stats.mjs";

const art = file => readFileSync(new URL("./art/" + file, import.meta.url));
const windows = JSON.parse(art("windows.json"));
const figures = JSON.parse(art("figures.json"));
const format = n => n.toLocaleString("en-US");

export function skyline(days) {
  const levels = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
  if (days.length !== windows.positions.length) throw new Error("Incomplete contribution calendar");
  const lights = days.map((level, i) => {
    const [x, y] = windows.positions[i];
    const colors = windows.colors[levels.indexOf(level)];
    if (!colors) throw new Error("Unknown contribution level");
    return colors.map((fill, row) =>
      `<rect x="${x}" y="${y + row}" width="2" height="1" fill="${fill}"/>`
    ).join("");
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1920" height="480" viewBox="0 0 480 120" role="img">
<title>Wout Stiens over Brussels</title>
<desc>Each window shows one day of GitHub contributions over the last 16 weeks.</desc>
<image width="480" height="120" xlink:href="data:image/png;base64,${art("brussels.png").toString("base64")}"/>
<g shape-rendering="crispEdges">${lights.join("\n")}</g>
</svg>\n`;
}

const palettes = {
  dark: {
    fg: "#f0f6fc", sub: "#b4c0cf", dot: "#788699", base: "#151b25",
    labels: ["#5eaeff", "#58df91", "#bc97ff", "#ffbf69", "#ffa28f"],
    fills: ["#3496ff", "#32cd74", "#ad78ff", "#ffb54d", "#ff8b79"],
  },
  light: {
    fg: "#1f2328", sub: "#344359", dot: "#5d6979", base: "#f4f6fa",
    labels: ["#064da8", "#116732", "#6825ac", "#954800", "#9e311c"],
    fills: ["#0969da", "#1a7f37", "#8250df", "#cc6614", "#ee695a"],
  },
};

function mix(a, b, amount) {
  return "#" + [1, 3, 5].map(i => {
    const from = parseInt(a.slice(i, i + 2), 16);
    const to = parseInt(b.slice(i, i + 2), 16);
    return Math.round(from + amount * (to - from)).toString(16).padStart(2, "0");
  }).join("");
}

// Outlined numerals keep the labels aligned even where SVG fonts are unavailable.
// Each character is stored once per image. The outlines use 2,000 units per em.
function drawing(file) {
  const symbols = new Map();
  const elements = [];
  function number(value, x, y, size, weight, fill, maxWidth, right = false) {
    const chars = [...String(value)];
    const glyphs = figures[weight];
    const width = chars.reduce((n, ch) => n + glyphs[ch].advance, 0);
    const scale = Math.min(size / 2000, maxWidth / width);
    let at = right ? -width : -width / 2;
    const uses = chars.map(ch => {
      const id = "n" + weight + "-" + ch.charCodeAt(0);
      symbols.set(id, glyphs[ch].path);
      const use = `<use x="${at}" xlink:href="#${id}"/>`;
      at += glyphs[ch].advance;
      return use;
    });
    elements.push(`<g aria-label="${value}" fill="${fill}" transform="translate(${x} ${y}) scale(${scale} -${scale})">${uses.join("")}</g>`);
  }
  function finish(title, desc) {
    const defs = [...symbols].map(([id, path]) => `<path id="${id}" d="${path}"/>`).join("\n");
    return art(file).toString().replace("{{title}}", title).replace("{{description}}", desc)
      .replace("{{numbers}}", `<defs>${defs}</defs>\n${elements.join("\n")}`);
  }
  return { elements, number, finish };
}

export function tram(theme, stats) {
  const {elements, number, finish} = drawing(`t3-${theme}.svg`);
  const t = palettes[theme];
  const dark = theme === "dark";
  // Centre of each tram stop, then the left and right edges of its column.
  const columns = [[209, 162, 258], [311, 262, 360], [421, 364, 478], [535, 482, 588], [641, 592, 692]];
  const peak = Math.max(1, ...areas.flatMap(a => Object.values(stats.areas[a])));
  number(format(stats.merged), 78, 39, 39, 900, t.fg, 146);
  for (const [j, kind] of kinds.entries()) {
    number(format(stats.kinds[kind]), columns[j][0], 39, 39, 900, t.labels[j], 102);
  }
  for (const [i, area] of areas.entries()) {
    const y = 105 + i * 41;
    number(format(stats.totals[area]), 151, y + 8, 24, 700, t.sub, 40, true);
    for (const [j, kind] of kinds.entries()) {
      const [x, left, right] = columns[j];
      const count = stats.areas[area][kind];
      const intensity = Math.log1p(count) / Math.log1p(peak);
      const tint = dark ? 0.075 + intensity * 0.42 : 0.04 + intensity * 0.22;
      const bg = count ? mix(t.base, t.fills[j], tint) : t.base;
      const fg = dark ? mix(t.labels[j], t.fg, 0.4 + intensity * 0.55) : t.labels[j];
      elements.push(`<rect x="${left}" y="${y - 18}" width="${right - left}" height="36" rx="5" fill="${bg}"/>`);
      number(count ? format(count) : "·", x, y + 9, 25, 700, count ? fg : t.dot, right - left - 8);
    }
  }
  const summary = kinds.map(k => format(stats.kinds[k]) + " " + k.toLowerCase()).join(", ");
  const rows = areas.map(a => a + " " + format(stats.totals[a]) + ".").join(" ");
  return finish(`T3 Code · ${format(stats.merged)} of my pull requests merged`, summary + ". " + rows);
}

// Some browsers do not propagate a page's reduced-motion preference into
// SVG images. The README picture selects a version with no animation at all.
export function parked(svg) {
  return svg.replace(/<style>.*?<\/style>/s, "");
}

export function television(theme, {streamer, platforms}) {
  const {elements, number, finish} = drawing(`streamer-${theme}.svg`);
  const t = palettes[theme];
  const total = Object.values(platforms).reduce((a, b) => a + b, 0);
  number(format(total), 386, 108, 39, 900, t.fg, 192);
  number(format(streamer), 595, 108, 39, 900, t.fg, 182);
  let start = 300;
  const labels = ["macOS", "Windows", "Linux"];
  for (const [i, os] of labels.entries()) {
    const width = 400 * platforms[os] / total;
    const fill = t.labels[[0, 4, 2][i]];
    elements.push(`<rect x="${start.toFixed(3)}" y="154" width="${Math.max(0, width - 3).toFixed(3)}" height="9" rx="3" fill="${fill}"/>`);
    number(format(platforms[os]), 352 + 148 * i, 194, 27, 800, fill, 110);
    start += width;
  }
  const parts = labels.map(os => format(platforms[os]) + " on " + os);
  return finish("Mr. Streamer", `${format(total)} installer downloads. ${parts.join(", ")}. ${format(streamer)} of my pull requests merged.`);
}
