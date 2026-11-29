import { test, expect } from "@playwright/test";

const idx = (page, id) => page.evaluate((id) => window.theWalk.pageIds.indexOf(id), id);
const current = (page) => page.evaluate(() => window.theWalk.index);
const walked = (page) => page.evaluate(() => window.theWalk.walkedPoints());
const center = (page) => page.evaluate(() => window.theWalk.center());

// Seeds a returning visitor (the default walk) so the first-visit quiz stays shut, unless firstVisit.
async function open(page, { layout, lang = "en", hash = "", firstVisit = false, profile = null } = {}) {
  await page.addInitScript(
    ([layout, lang, firstVisit, profile]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("walk.layout", layout);
      localStorage.setItem("walk.lang", lang);
      if (!firstVisit) {
        localStorage.setItem("walk.start", "vauxhall");
        localStorage.setItem("walk.end", "docks");
      }
      if (profile) localStorage.setItem("walk.profile", JSON.stringify(profile));
    },
    [layout, lang, firstVisit, profile],
  );
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.theWalk);
}

// In the sheet layout the ► button moves on; in the split layout you scroll the next card to the reading line.
async function advance(page, layout) {
  const before = await current(page);
  if (layout === "sheet") {
    await page.click(".nav-next");
  } else {
    const id = await page.evaluate((i) => window.theWalk.pageIds[i + 1], before);
    await page.locator(`#${id}`).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.3));
  }
  await expect.poll(() => current(page)).toBe(before + 1);
}

for (const layout of ["sheet", "split"]) {
  test.describe(`${layout} layout`, () => {
    test("moving to the next stop moves the map and draws more of the route", async ({ page }) => {
      await open(page, { layout, hash: "#tate-modern" });
      expect(await current(page)).toBe(await idx(page, "tate-modern"));
      const routeBefore = await walked(page);
      await page.waitForTimeout(1200); // let the fly-to settle
      const centerBefore = await center(page);

      await advance(page, layout);
      await advance(page, layout);

      await expect.poll(() => walked(page)).toBeGreaterThan(routeBefore);
      await expect.poll(async () => Math.abs((await center(page)).lng - centerBefore.lng)).toBeGreaterThan(0.0005);
    });

    test("tapping a stop's pin makes that stop current and shows its card", async ({ page }) => {
      await open(page, { layout });
      await page.locator(".pin", { hasText: /^10$/ }).dispatchEvent("click");
      await expect.poll(() => current(page)).toBe(await idx(page, "borough-market"));
      await expect(page.locator("#borough-market")).toHaveClass(/current/);
      await expect(page.locator("#borough-market h2")).toBeInViewport();
    });

    test("switching language changes the text and is remembered", async ({ page }) => {
      await open(page, { layout, hash: "#covid-wall" });
      // innerText, because both languages are in the DOM and only the active one is rendered.
      const title = page.locator("#covid-wall h2");
      await expect(title).toHaveText("Covid Memorial Wall", { useInnerText: true });
      await page.click("#lang-toggle");
      await expect(page.locator("html")).toHaveAttribute("lang", "it");
      await expect(title).toHaveText("Il muro della memoria del Covid", { useInnerText: true });
      await expect(page.locator("#covid-wall .page-body h3").first()).toHaveText("Da notare");
      await page.reload();
      await page.waitForFunction(() => window.theWalk);
      await expect(page.locator("html")).toHaveAttribute("lang", "it");
    });

    test("switching layout keeps the current stop and is remembered", async ({ page }) => {
      await open(page, { layout, hash: "#globe" });
      const globe = await idx(page, "globe");
      await page.click("#layout-toggle");
      const other = layout === "sheet" ? "split" : "sheet";
      await expect(page.locator("body")).toHaveClass(new RegExp(`layout-${other}`));
      await expect.poll(() => current(page)).toBe(globe);
      await expect(page.locator("#globe h2")).toBeInViewport();
      await page.reload();
      await page.waitForFunction(() => window.theWalk);
      expect(await page.evaluate(() => window.theWalk.layout)).toBe(other);
    });
  });
}

test("a link to a stop opens on that stop", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "#hms-belfast" });
  expect(await current(page)).toBe(await idx(page, "hms-belfast"));
  await expect(page.locator("#hms-belfast h2")).toBeVisible();
  await expect(page.locator("#tate-modern h2")).toBeHidden();
});

test("the detour lights up its own line and doesn't advance the walked route", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "#london-eye" });
  const atEye = await walked(page);
  await page.click(".nav-next");
  await expect.poll(() => current(page)).toBe(await idx(page, "leake-street"));
  expect(await walked(page)).toBe(atEye);
  await expect(page.locator("#leake-street .step")).toContainText("there and back");
});

test("swiping the card left and right changes stop", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "swiping is a phone gesture");
  await open(page, { layout: "sheet", hash: "#globe" });
  const globe = await idx(page, "globe");
  const swipe = (dx) =>
    page.locator("#guide").evaluate((el, dx) => {
      const y = el.getBoundingClientRect().top + 60;
      const ev = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
      ev("pointerdown", 200);
      ev("pointerup", 200 + dx);
    }, dx);
  await swipe(-120);
  await expect.poll(() => current(page)).toBe(globe + 1);
  await swipe(120);
  await expect.poll(() => current(page)).toBe(globe);
});

test("the full card opens and closes from the handle", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the laptop sheet is always open");
  await open(page, { layout: "sheet", hash: "#globe" });
  const handle = page.locator(".handle");
  const sheetHeight = () => page.locator("#guide").evaluate((el) => el.getBoundingClientRect().height);
  const peek = await sheetHeight();
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  await handle.click();
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(sheetHeight).toBeGreaterThan(peek * 2);
  await handle.click();
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  await expect.poll(sheetHeight).toBeCloseTo(peek, 0);
});

// Every start with every ending: one continuous line, stops numbered in order along it, pins on the line.
const WALKS = {
  vauxhall: { first: "vauxhall" },
  "green-park": { first: "green-park" },
};
const ENDINGS = { docks: { last: "dickens-inn" }, shoreditch: { last: "shoreditch" } };
for (const start of Object.keys(WALKS)) {
  for (const end of Object.keys(ENDINGS)) {
    test(`the ${start} to ${end} walk is one line with its stops in order`, async ({ page }, info) => {
      test.skip(info.project.name !== "laptop", "route data doesn't depend on the device");
      await open(page, { layout: "sheet", hash: `?start=${start}&end=${end}` });
      expect(await page.evaluate(() => window.theWalk.walk)).toMatchObject({ start, end });
      expect(await page.evaluate(() => window.theWalk.routeGaps())).toBe(0);
      const stops = await page.evaluate(() => window.theWalk.stops());
      expect(stops[0].id).toBe(WALKS[start].first);
      expect(stops.at(-1).id).toBe(ENDINGS[end].last);
      expect(stops.map((s) => s.label)).toEqual(stops.map((_, i) => String(i)));
      for (const [i, s] of stops.entries()) {
        expect(s.offLine, `${s.id} pin is off the line`).toBeLessThan(150);
        if (i) expect(s.idx, `${s.id} comes before ${stops[i - 1].id} on the line`).toBeGreaterThan(stops[i - 1].idx);
      }
    });
  }
}

test("picking one of the four walks switches to it and is remembered", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "?start=green-park&end=docks" });
  await expect(page.locator("#intro h2")).toHaveText("The Pint");
  await page.click("#walk-button");
  await page.click('.walk-tile[data-walk="lock-in"]');
  await page.waitForFunction(() => window.theWalk?.walk.name === "The Lock-In");
  await expect(page.locator("#walk-button")).toContainText("The Lock-In");
  await expect(page.locator('.walk-tile[data-walk="lock-in"]')).toHaveAttribute("aria-current", "true");
  await page.goto("/");
  await page.waitForFunction(() => window.theWalk);
  expect(await page.evaluate(() => window.theWalk.walk)).toEqual({ start: "green-park", end: "shoreditch", name: "The Lock-In" });
  await expect(page.locator("#st-katharine-docks")).toHaveCount(0);
});

test("a first visit opens the quiz, and its answers choose the walk and tailor it", async ({ page }) => {
  await open(page, { layout: "sheet", firstVisit: true });
  const quiz = page.locator("#quiz");
  const answer = async (question, choice) => {
    await expect(quiz.locator(".quiz-q")).toHaveText(question);
    await quiz.getByRole("button", { name: choice }).click();
  };
  await expect(quiz).toBeVisible();
  await answer("Pick your London sidekick", /A busker/);
  await answer("Who's coming with you?", /The gang/);
  await answer("How long have you got?", /The whole day/);
  await answer("What time are you setting off?", /Civilised/);
  await answer("How much do you feel like walking?", /A long one/);
  await answer("How fast do you walk?", /Somewhere in between/);
  await answer("What gets you excited?", /Art & theatre/);
  await quiz.getByRole("button", { name: /Street art & nightlife/ }).click();
  await quiz.getByRole("button", { name: /^Next/ }).click();
  await answer("Lunch at Borough Market. What are you grabbing?", /Something sweet/);
  await answer("It starts raining. What do you do?", /Duck into a gallery/);

  await expect(quiz.locator(".pub-name")).toHaveText("Round");
  await expect(quiz.locator(".quiz-sidekick")).toContainText("busker");
  await expect(quiz.locator(".quiz-picks")).toContainText("Tate Modern");
  await expect(quiz.locator(".quiz-picks")).toContainText("Brick Lane");
  await quiz.getByRole("button", { name: /Let's go/ }).click();

  await page.waitForFunction(() => window.theWalk?.walk.name === "The Round");
  expect(await page.evaluate(() => window.theWalk.quizOpen)).toBe(false);
  // Interests mark stops, answers switch on their tips, and the start time turns into clock times.
  await expect(page.locator("#tate-modern .for-you")).toHaveText("★ For you · art");
  await expect(page.locator(".pin-pick")).not.toHaveCount(0);
  // Pins are ringed in their interests' colours, explained by a legend of just the picked interests.
  await expect(page.locator('.pin-pick[data-picks="art"]').first()).toHaveAttribute("style", /--ring: #2c5fc7/);
  await expect(page.locator('.pin-pick[data-picks="art street"]').first()).toHaveAttribute("style", /--ring: conic-gradient/);
  const legend = page.locator(".map-legend");
  const toggle = legend.locator(".legend-toggle");
  const wide = await page.evaluate(() => matchMedia("(min-width: 900px)").matches);
  // Folded at first on a phone, open on a wide screen; either way the button toggles it and it's remembered.
  await expect(toggle).toHaveAttribute("aria-expanded", String(wide));
  if (!wide) await toggle.click();
  await expect(legend.locator(".legend-items")).toBeVisible();
  await expect(legend.locator('.legend-item[aria-pressed="true"]')).toHaveText(["art", "street life"]);
  await expect(legend.locator(".legend-item")).toHaveCount(5);
  await toggle.click();
  await expect(legend.locator(".legend-items")).toBeHidden();
  await expect(legend.locator(".legend-dots i")).toHaveCount(2);
  await page.reload();
  await page.waitForFunction(() => window.theWalk);
  await expect(page.locator(".map-legend .legend-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#borough-market .tip")).toHaveCount(1);
  await expect(page.locator("#borough-market .tip")).toContainText("Bread Ahead", { useInnerText: true });
  await expect(page.locator("#tate-modern .tip")).toContainText("rain shelter", { useInnerText: true });
  await expect(page.locator("#shoreditch .tip")).toContainText("Boxpark is the easy answer", { useInnerText: true });
  await expect(page.locator("#southbank .tip")).toContainText("busker", { useInnerText: true });
  await expect(page.locator("#dickens-inn")).toHaveCount(0);
  await expect(page.locator("#vauxhall .step")).toHaveText("Start here · 10:30");
  await expect(page.locator("#borough-market .step")).toContainText(/around \d{1,2}:\d{2}/);
  await expect(page.locator("#intro .step")).toContainText(/done around \d{1,2}:\d{2}/);
});

test("without the quiz there are no tips and times are counted from the start", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "?start=green-park&end=docks" });
  await expect(page.locator(".tip")).toHaveCount(0);
  await expect(page.locator(".pin-pick")).toHaveCount(0);
  await expect(page.locator(".for-you")).toHaveCount(0);
  await expect(page.locator("#globe .step")).toContainText(/\d+m in|\dh \d{2}m in/);
});

test("skipping the quiz keeps the default walk, and it doesn't open again", async ({ page }) => {
  await open(page, { layout: "sheet", firstVisit: true });
  await page.locator("#quiz .quiz-skip").click();
  await expect(page.locator("#quiz")).toBeHidden();
  expect(await page.evaluate(() => window.theWalk.walk.name)).toBe("The Half");
  await page.reload();
  await page.waitForFunction(() => window.theWalk);
  expect(await page.evaluate(() => window.theWalk.quizOpen)).toBe(false);
  await page.click("#walk-button");
  await page.click(".quiz-launch");
  await expect(page.locator("#quiz")).toBeVisible();
});

test("the Changing of the Guard tip shows only when they'll reach the Palace around 11", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "?start=green-park&end=docks", profile: { startAt: "mid" } });
  await expect(page.locator("#buckingham-palace .step")).toContainText(/around 10:(3|4|5)\d/);
  await expect(page.locator("#buckingham-palace .tip")).toContainText("Changing of the Guard", { useInnerText: true });

  await page.evaluate(() => localStorage.setItem("walk.profile", JSON.stringify({ startAt: "early" })));
  await page.reload();
  await page.waitForFunction(() => window.theWalk);
  await expect(page.locator("#buckingham-palace .step")).toContainText(/around 9:\d{2}/);
  await expect(page.locator("#buckingham-palace .tip")).toHaveCount(0);
});

test("with a sidekick from the quiz, 'show me' marks where you are with the sidekick", async ({ page, context }, info) => {
  test.skip(info.project.name !== "laptop", "geolocation is faked the same way on both");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 51.5055, longitude: -0.0754 });
  await open(page, { layout: "sheet", profile: { sidekick: "beefeater" } });
  await page.click("#gps");
  await expect(page.locator(".me-marker.sidekick-beefeater svg")).toBeVisible();

  await page.evaluate(() => localStorage.removeItem("walk.profile"));
  await page.reload();
  await page.waitForFunction(() => window.theWalk);
  await page.click("#gps");
  await expect(page.locator("#gps")).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(500);
  await expect(page.locator(".me-marker")).toHaveCount(0);
});

test("anyone can switch interests on and off on the map key, and it's remembered", async ({ page }) => {
  await open(page, { layout: "sheet", hash: "?start=vauxhall&end=docks#tate-modern" });
  const toggle = page.locator(".legend-toggle");
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  const item = (tag) => page.locator(`.legend-item[data-interest="${tag}"]`);
  await expect(item("art")).toHaveAttribute("aria-pressed", "false");

  await item("art").click();
  await expect(item("art")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#tate-modern .for-you")).toHaveText("★ For you · art");
  await expect(page.locator('.pin-pick[data-picks="art"]').first()).toBeVisible();

  await item("views").click();
  await expect(page.locator("#millennium-bridge .for-you")).toHaveText("★ For you · views");
  await expect(page.locator(".legend-dots i")).toHaveCount(2);

  await page.reload();
  await page.waitForFunction(() => window.theWalk);
  expect((await page.evaluate(() => window.theWalk.profile)).interests).toEqual(["art", "views"]);
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  await item("art").click();
  await expect(page.locator("#tate-modern .for-you")).toHaveCount(0);
  await expect(page.locator('.pin-pick[data-picks="art"]')).toHaveCount(0);
  await expect(page.locator("#millennium-bridge .for-you")).toHaveText("★ For you · views");
});
