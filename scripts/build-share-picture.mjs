/** Draws src/app/opengraph-image.png, the picture shown when a link to CareerForge is shared, and src/app/apple-icon.png, the icon on an iPhone's home screen. Run: node scripts/build-share-picture.mjs */
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { tsImport } from "tsx/esm/api";

const { icons } = await tsImport("../src/data/icons.ts", import.meta.url);
const font = readFileSync("src/app/fonts/instrument-sans-latin-wght-normal.woff2").toString("base64");
// The tab icon without its dark tile: both pictures are dark already.
const mark = readFileSync("src/app/icon.svg", "utf8").replace(/<rect[^>]*>/, "").replace("scale(.86)", "");
const tile = name => `<span class="tile"><svg viewBox="0 0 256 256" fill="#c5ed85"><path d="${icons[name].soft}" opacity=".2"/><path d="${icons[name].line}"/></svg></span>`;
const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
@font-face { font-family: Sans; src: url(data:font/woff2;base64,${font}); font-weight: 400 700; }
* { box-sizing: border-box; }
body { position: relative; width: 1200px; height: 630px; margin: 0; padding: 72px 80px; background: radial-gradient(760px 480px at 14% 0, #3a4a2c, transparent), #111411; color: #f4f6f0; font-family: Sans; }
.brand { display: flex; align-items: center; gap: 18px; font-size: 36px; font-weight: 600; letter-spacing: -.035em; }
.brand svg { width: 64px; height: 64px; }
h1 { position: absolute; left: 80px; top: 216px; margin: 0; font-size: 102px; font-weight: 600; letter-spacing: -.045em; }
h1 div { display: flex; align-items: center; height: 108px; gap: 20px; white-space: nowrap; }
.tile { display: grid; place-items: center; width: 88px; height: 88px; border-radius: 22px; background: #2b2f29; }
.tile svg { width: 58px; height: 58px; }
p { position: absolute; left: 80px; top: 518px; margin: 0; color: #b9c0b3; font-size: 33px; letter-spacing: -.02em; }
</style>
<div class="brand">${mark}CareerForge</div>
<h1><div>Prove your ${tile("checks")} skills.</div><div>Find the ${tile("jobs")} job that fits.</div></h1>
<p>The free career workspace for students and new graduates</p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "src/app/opengraph-image.png" });
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(`<style>body { margin: 0; background: #121412; } svg { display: block; width: 156px; height: 156px; margin: 12px; }</style>${mark}`);
await page.screenshot({ path: "src/app/apple-icon.png" });
await browser.close();
