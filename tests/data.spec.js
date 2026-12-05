// Checks the content in index.html is complete, without running the app.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { INTERESTS } from "../js/walks.js";
import { QUESTIONS } from "../js/quiz.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test.beforeEach(async ({ page }) => {
  // Static content only: block scripts so the app doesn't touch the DOM.
  await page.route("**/*.js", (route) => route.abort());
  await page.setContent(html);
});

test("every stop has a pin inside central London and a unique id", async ({ page }) => {
  const stops = await page.$$eval('.page[data-kind="stop"], .page[data-kind="detour"]', (els) =>
    els.map((el) => ({ id: el.id, lat: Number(el.dataset.lat), lng: Number(el.dataset.lng) })),
  );
  expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
  for (const s of stops) {
    expect(s.lat, s.id).toBeGreaterThan(51.48);
    expect(s.lat, s.id).toBeLessThan(51.53);
    expect(s.lng, s.id).toBeGreaterThan(-0.15);
    expect(s.lng, s.id).toBeLessThan(-0.06);
  }
});

test("every start and ending in the page has a route segment, and they all meet the middle", async ({ page }) => {
  const geo = JSON.parse(readFileSync(new URL("../data/route.geojson", import.meta.url), "utf8"));
  const line = Object.fromEntries(geo.features.map((f) => [f.properties.id, f.geometry.coordinates]));
  const used = await page.$$eval("[data-start], [data-end]", (els) => [
    ...new Set(els.map((el) => (el.dataset.start ? `start:${el.dataset.start}` : `end:${el.dataset.end}`))),
  ]);
  expect(used.sort()).toEqual(Object.keys(line).filter((id) => id.startsWith("start:") || id.startsWith("end:")).sort());
  for (const id of used) {
    if (id.startsWith("start:")) expect(line[id].at(-1), id).toEqual(line.middle[0]);
    else expect(line[id][0], id).toEqual(line.middle.at(-1));
  }
});

test("every English text has an Italian twin, and the other way round", async ({ page }) => {
  const unpaired = await page.$$eval("[lang='en'], [lang='it']", (els) =>
    els
      .filter((el) => el !== document.documentElement)
      .filter((el) => {
        const other = el.lang === "en" ? "it" : "en";
        const twin = el.lang === "en" ? el.nextElementSibling : el.previousElementSibling;
        return !(twin && twin.lang === other && twin.tagName === el.tagName && twin.textContent.trim());
      })
      .map((el) => `${el.closest("section")?.id}: ${el.textContent.trim().slice(0, 50)}`),
  );
  expect(unpaired).toEqual([]);
});

test("every photo has alt text in both languages", async ({ page }) => {
  const missing = await page.$$eval(".photo img", (imgs) =>
    imgs.filter((img) => !img.dataset.altEn || !img.dataset.altIt).map((img) => img.getAttribute("src")),
  );
  expect(missing).toEqual([]);
});

test("look-across and station items carry coordinates and a map label", async ({ page }) => {
  const bad = await page.$$eval(".across li, .stations li", (lis) =>
    lis.filter((li) => !li.dataset.name || Number.isNaN(Number(li.dataset.lat)) || Number.isNaN(Number(li.dataset.lng))).map((li) => li.textContent.trim().slice(0, 40)),
  );
  expect(bad).toEqual([]);
});

test("every stop is tagged, and only with interests the quiz asks about", async ({ page }) => {
  const tags = await page.$$eval('.page[data-kind="stop"], .page[data-kind="detour"]', (els) =>
    els.map((el) => ({ id: el.id, tags: (el.dataset.tags ?? "").split(/\s+/).filter(Boolean) })),
  );
  for (const { id, tags: list } of tags) {
    expect(list.length, `${id} has no tags`).toBeGreaterThan(0);
    for (const tag of list) expect(Object.keys(INTERESTS), `${id}: ${tag}`).toContain(tag);
  }
});

test("every tip is switched on by a real quiz answer, and has both languages", async ({ page }) => {
  const answers = new Set(["guard", ...QUESTIONS.flatMap((q) => q.answers.map((a) => `${q.id}:${a.value}`))]);
  const tips = await page.$$eval("[data-if]", (els) => els.map((el) => ({ flags: el.dataset.if.split(/\s+/), langs: [...el.querySelectorAll("[lang]")].map((p) => p.lang) })));
  expect(tips.length).toBeGreaterThan(0);
  for (const { flags, langs } of tips) {
    for (const flag of flags) expect([...answers], flag).toContain(flag);
    expect(langs.sort(), flags.join()).toEqual(["en", "it"]);
  }
});

test("each interest has its own colour, and none is the route red or the location blue", () => {
  const colours = Object.values(INTERESTS).map((i) => i.color.toLowerCase());
  expect(new Set(colours).size).toBe(colours.length);
  expect(colours).not.toContain("#c8312b");
  expect(colours).not.toContain("#1a73e8");
});
