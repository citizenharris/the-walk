// Screenshots of the quiz and the walk menu on the dev server (npm run dev).
// Usage: node tools/quiz-shots.mjs <outDir>
import { chromium, devices } from "@playwright/test";

const out = process.argv[2] ?? "screenshots";
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce" });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://localhost:4174/");
await page.waitForFunction(() => window.theWalk);
const q = page.locator("#quiz");
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });
const answer = async (name) => {
  const before = await q.locator(".quiz-q").textContent();
  await q.getByRole("button", { name }).click();
  await page.waitForFunction((b) => document.querySelector("#quiz .quiz-q")?.textContent !== b, before);
};
await snap("q1");
await answer(/A Beefeater/);
await answer(/My other half/);
await answer(/Most of the day/);
await snap("q4");
await answer(/Civilised/);
await answer(/A long one/);
await answer(/Londoner pace/);
await q.getByRole("button", { name: /History/ }).click();
await q.getByRole("button", { name: /Food/ }).click();
await q.getByRole("button", { name: /^Next/ }).click();
await answer(/Something cheesy/);
await q.getByRole("button", { name: /Duck into a pub/ }).click();
await page.waitForSelector(".pub-sign");
await snap("result");
await q.getByRole("button", { name: /Let's go/ }).click();
await page.waitForFunction(() => window.theWalk?.walk.name);
await page.waitForTimeout(800);
await snap("topbar");
await page.click("#walk-button");
await page.waitForTimeout(300);
await snap("menu");
await page.keyboard.press("Escape");
await page.click(".handle");
await page.evaluate(() => window.theWalk.goTo(window.theWalk.pageIds.indexOf("borough-market")));
await page.waitForTimeout(1500);
await page.locator("#borough-market .tip").first().scrollIntoViewIfNeeded();
await snap("tips");
await browser.close();
console.log(errors.length ? errors.join("\n") : "no errors");
