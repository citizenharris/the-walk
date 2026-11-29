// Prototype check of every start and ending on the dev server (npm run dev).
// Usage: node tools/walk-shots.mjs <outDir>

import { chromium, devices } from "@playwright/test";

const out = process.argv[2] ?? "screenshots";
const base = "http://localhost:4174/";
const browser = await chromium.launch();
const errors = [];
const laptop = { viewport: { width: 1280, height: 800 } };

async function shot(name, query, ctxOpts, act = async () => {}) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${name} console: ${m.text()}`));
  await page.goto(base + query);
  await page.waitForFunction(() => window.theWalk);
  await act(page);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${name}.png` });
  await ctx.close();
}
const goToId = (id) => (p) => p.evaluate((id) => window.theWalk.goTo(window.theWalk.pageIds.indexOf(id)), id);

await shot("intro-gp-shoreditch", "?start=green-park&end=shoreditch", laptop);
await shot("spitalfields", "?start=green-park&end=shoreditch", laptop, goToId("spitalfields"));
await shot("brick-lane", "?start=green-park&end=shoreditch", laptop, goToId("brick-lane"));
await shot("shoreditch", "?start=green-park&end=shoreditch", laptop, goToId("shoreditch"));
await shot("home-shoreditch", "?start=green-park&end=shoreditch", laptop, goToId("home-shoreditch"));
await shot("phone-intro", "?start=vauxhall&end=shoreditch", devices["iPhone 13"], (p) => p.click(".handle"));

const ctx = await browser.newContext(laptop);
const page = await ctx.newPage();
for (const start of ["vauxhall", "green-park"]) {
  for (const end of ["docks", "shoreditch"]) {
    await page.goto(`${base}?start=${start}&end=${end}`);
    await page.waitForFunction(() => window.theWalk);
    const intro = await page.$eval("#intro .step", (el) => el.textContent);
    const lede = await page.$eval('#intro .lede[lang="en"]', (el) => el.innerText.replace(/\s+/g, " "));
    const stops = await page.evaluate(() => window.theWalk.stops());
    const steps = await page.$$eval(".page", (els) => els.slice(-5).map((el) => `${el.dataset.label ?? "-"} ${el.id}: ${el.querySelector(".step")?.textContent ?? ""}`));
    console.log(`\n${start} → ${end}: ${intro}\n  ${lede}\n  max pin offset ${Math.max(...stops.map((s) => s.offLine))} m\n  ${steps.join("\n  ")}`);
  }
}
await browser.close();
console.log(errors.length ? errors.join("\n") : "\nno errors");
