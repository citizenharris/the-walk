import { t, getLang, setLang, initialLang, applyI18n, formatDistance, formatElapsed, formatHours } from "./i18n.js";
import { fetchRoute, buildRoute, nearestIndex, haversine } from "./route.js";
import { WALKS, INTERESTS, START_TIMES, nearChangingOfTheGuard, walkFor, walkMinutes, metresPerMinute, DWELL_MIN, LUNCH_MIN } from "./walks.js";
import { createQuiz, pints } from "./quiz.js";
import { SIDEKICK_ICONS, sidekickSvg } from "./sidekicks.js";

const LUNCH_STOP = "borough-market";
const RED = "#c8312b";

const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 900px)");

// ---------- which walk ----------
// The walk is one start, the shared middle and one ending. Anything marked data-start="…" or
// data-end="…" belongs only to that start or ending; everything else is in every walk.
// The choice comes from ?start=…&end=…, then from the last visit, then the first option.

const CHOICES = { start: [...new Set(WALKS.map((w) => w.start))], end: [...new Set(WALKS.map((w) => w.end))] };
const params = new URLSearchParams(location.search);
// Nothing in the link and nothing remembered: a first visit, so the quiz opens.
const firstVisit = !params.has("start") && !params.has("end") && store.get("walk.start") === null;
// What they told the quiz, if they took it: see QUESTIONS in quiz.js.
const profile = (() => {
  try {
    return JSON.parse(store.get("walk.profile")) ?? {};
  } catch {
    return {};
  }
})();
const interests = new Set((profile.interests ?? []).filter((i) => INTERESTS[i]));
const walkSpeed = metresPerMinute(profile.pace);
const startClock = START_TIMES[profile.startAt]; // minutes after midnight, or undefined without an answer

// Every stop in every walk, read before the parts not taken are removed. The quiz uses it.
const textIn = (el, lang) => el.querySelector(`[lang="${lang}"]`)?.textContent ?? el.textContent.trim();
const allStops = [...document.querySelectorAll('.page[data-kind="stop"]')].map((el) => ({
  start: el.dataset.start,
  end: el.dataset.end,
  tags: (el.dataset.tags ?? "").split(/\s+/).filter(Boolean),
  title: { en: textIn(el.querySelector("h2"), "en"), it: textIn(el.querySelector("h2"), "it") },
}));
const stopsOf = (w) => allStops.filter((s) => (!s.start || s.start === w.start) && (!s.end || s.end === w.end));

const walk = {};
for (const [part, options] of Object.entries(CHOICES)) {
  const pick = [params.get(part), store.get(`walk.${part}`)].find((v) => options.includes(v)) ?? options[0];
  walk[part] = pick;
  store.set(`walk.${part}`, pick);
  for (const el of document.querySelectorAll(`[data-${part}]`)) if (el.dataset[part] !== pick) el.remove();
}
const named = walkFor(walk);

const guide = document.getElementById("guide");
const sheetScroll = guide.querySelector(".sheet-scroll");
const pages = [...guide.querySelectorAll(".page")];

// Stops are numbered from 0 in walk order; a detour takes the number of the stop before it plus "a".
{
  let n = -1;
  for (const page of pages) {
    const kind = page.dataset.kind;
    if (kind !== "stop" && kind !== "detour") continue;
    if (kind === "stop") n++;
    page.dataset.label = kind === "stop" ? String(n) : `${n}a`;
    page.querySelector(".badge").textContent = page.dataset.label;
  }
}
// Stops matching the interests they've switched on (in the quiz or on the map key) get a coloured ring
// on their pin and a "For you" line under the title. In INTERESTS order, so colours always sit in the same order on pins, cards and the legend.
const picksOf = (page) => {
  const tags = (page.dataset.tags ?? "").split(/\s+/);
  return Object.keys(INTERESTS).filter((tag) => interests.has(tag) && tags.includes(tag));
};
// One colour, or equal slices of each colour round the pin.
const ringOf = (tags) =>
  tags.length === 1
    ? INTERESTS[tags[0]].color
    : `conic-gradient(${tags.map((tag, i) => `${INTERESTS[tag].color} ${(i * 100) / tags.length}% ${((i + 1) * 100) / tags.length}%`).join(", ")})`;
const dotsOf = (tags) => tags.map((tag) => `<span class="interest"><i style="background:${INTERESTS[tag].color}"></i>${INTERESTS[tag][getLang()]}</span>`).join("");
const prevBtn = guide.querySelector(".nav-prev");
const nextBtn = guide.querySelector(".nav-next");
const handle = guide.querySelector(".handle");
const posLabel = guide.querySelector(".pos");
const progressBar = document.querySelector(".progress-bar");
const progress = document.querySelector(".progress");
const announcer = document.getElementById("announce");
const toastEl = document.getElementById("toast");
const langBtn = document.getElementById("lang-toggle");
const layoutBtn = document.getElementById("layout-toggle");
const gpsBtn = document.getElementById("gps");

const state = { index: -1, layout: "sheet", expanded: false };

const latLngOf = (el) => (el.dataset.lat ? [Number(el.dataset.lat), Number(el.dataset.lng)] : null);
const acrossOf = (page) =>
  [...page.querySelectorAll("li[data-lat]")].map((li) => ({ name: li.dataset.name, at: latLngOf(li) }));
const titleOf = (page) => page.querySelector(`h2 [lang="${getLang()}"]`)?.textContent ?? page.querySelector("h2").textContent;

// ---------- map ----------

const map = L.map("map", { zoomControl: false }).setView([51.503, -0.105], 14);
L.control.zoom({ position: "topright" }).addTo(map);
L.maplibreGL({
  style: "https://tiles.openfreemap.org/styles/positron",
  attribution:
    '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

// Full-size pins overlap when the whole route is on screen.
const syncZoomClass = () => map.getContainer().classList.toggle("zoomed-out", map.getZoom() < 15);
map.on("zoomend", syncZoomClass);
syncZoomClass();

const routeData = await fetchRoute("data/route.geojson");
const route = buildRoute(routeData, walk);

L.polyline(route.main, { color: RED, weight: 4, opacity: 0.28, interactive: false }).addTo(map);
const walkedLine = L.polyline([], { color: RED, weight: 5, opacity: 0.95, interactive: false }).addTo(map);
const detourLine = L.polyline(route.detour, {
  color: RED,
  weight: 4,
  opacity: 0.4,
  dashArray: "1 9",
  lineCap: "round",
  interactive: false,
}).addTo(map);
const acrossLayer = L.layerGroup().addTo(map);

// ---------- timings ----------
// Each stop/detour page gets its position on the route and the numbers shown in its step line.

let mainIdx = 0;
let prevStop = null;
let stopsPassed = 0;
let lunchTaken = false;

for (const page of pages) {
  const kind = page.dataset.kind;
  const at = latLngOf(page);
  if (kind === "stop") {
    const idx = nearestIndex(route.main, at, mainIdx);
    const dist = prevStop ? route.mainCum[idx] - route.mainCum[prevStop.idx] : 0;
    const elapsed = route.mainCum[idx] / walkSpeed + DWELL_MIN * stopsPassed + (lunchTaken ? LUNCH_MIN : 0);
    page._walk = { idx, dist, minutes: dist / walkSpeed, elapsed, first: !prevStop };
    mainIdx = idx;
    if (prevStop) stopsPassed++;
    if (page.id === LUNCH_STOP) lunchTaken = true;
    prevStop = page._walk;
  } else if (kind === "detour") {
    const dist = route.detourLength * 2;
    page._walk = { idx: prevStop.idx, dist, minutes: dist / walkSpeed, detour: true };
  }
}

const totalMinutes = walkMinutes(route.mainCum.at(-1), stopsPassed + 1, profile.pace);

// ---------- tips for their answers ----------
// A tip marked data-if="question:answer" shows only for that answer. "guard" is worked out from the
// timings: reaching the Palace around 11:00, when the Changing of the Guard starts.
const flags = new Set(["company", "lunch", "rain", "sidekick"].filter((q) => profile[q]).map((q) => `${q}:${profile[q]}`));
const palace = document.getElementById("buckingham-palace");
if (startClock !== undefined && palace?._walk && nearChangingOfTheGuard(startClock + palace._walk.elapsed)) flags.add("guard");
for (const el of document.querySelectorAll("[data-if]")) {
  if (!el.dataset.if.split(/\s+/).some((flag) => flags.has(flag))) el.remove();
}
if (profile.company) document.body.dataset.company = profile.company;

// "12:40", rounded to five minutes, for a time this many minutes after they set off.
function clock(minutes) {
  const m = Math.round((startClock + minutes) / 5) * 5;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

function renderSteps() {
  for (const page of pages) {
    const w = page._walk;
    const step = page.querySelector(".step");
    if (!w || !step) continue;
    if (w.first) step.textContent = startClock === undefined ? t("start") : `${t("start")} · ${clock(0)}`;
    else if (w.detour) step.textContent = `${t("detour")} · +${Math.round(w.minutes + DWELL_MIN)} min · ${formatDistance(w.dist)} ${t("thereAndBack")}`;
    else {
      const when = startClock === undefined ? `${formatElapsed(w.elapsed)} ${t("elapsed")}` : t("around", { time: clock(w.elapsed) });
      step.textContent = `+${Math.round(w.minutes)} min · ${formatDistance(w.dist)} · ${when}`;
    }
  }
  for (const el of document.querySelectorAll('[data-fill="distance"]')) el.textContent = formatDistance(route.mainCum.at(-1));
  const done = startClock === undefined ? "" : ` · ${t("doneAround", { time: clock(totalMinutes) })}`;
  for (const el of document.querySelectorAll('[data-fill="duration"]')) el.textContent = t("aboutHours", { h: formatHours(totalMinutes) }) + done;
}

// ---------- markers ----------

const markers = new Map();
for (const [i, page] of pages.entries()) {
  if (!page._walk) continue;
  const marker = L.marker(latLngOf(page), {
    icon: L.divIcon({
      className: `pin${page._walk.detour ? " pin-detour" : ""}`,
      html: `<span>${page.dataset.label}</span>`,
      iconSize: [28, 28],
    }),
    keyboard: true,
    riseOnHover: true,
  }).addTo(map);
  marker.on("click", () => goTo(i));
  markers.set(i, marker);
}

// ---------- interests: rings, "For you" lines and the map key ----------
// The map key lists every interest as a switch, so anyone can turn them on and off at any time; the quiz
// only sets where they start. It folds to a button showing the dots of those switched on: folded at first
// on a phone and open on a wide screen, then as they last left it.

let legendOpen = store.get("walk.legend") ? store.get("walk.legend") === "open" : wide.matches;
const legend = L.control({ position: "topright" });
legend.onAdd = () => {
  const el = L.DomUtil.create("div", "map-legend");
  L.DomEvent.disableClickPropagation(el);
  el.addEventListener("click", (e) => {
    const tag = e.target.closest(".legend-item")?.dataset.interest;
    if (e.target.closest(".legend-toggle")) {
      legendOpen = !legendOpen;
      store.set("walk.legend", legendOpen ? "open" : "closed");
    } else {
      if (!tag) return;
      if (interests.has(tag)) interests.delete(tag);
      else interests.add(tag);
      profile.interests = Object.keys(INTERESTS).filter((i) => interests.has(i));
      store.set("walk.profile", JSON.stringify(profile));
    }
    applyInterests();
    // The key is redrawn, so put focus back on whatever was pressed.
    el.querySelector(tag ? `[data-interest="${tag}"]` : ".legend-toggle")?.focus();
  });
  return el;
};
legend.addTo(map);
const legendEl = legend.getContainer();

function applyInterests() {
  for (const [i, page] of pages.entries()) {
    const picks = picksOf(page);
    const head = page.querySelector(".page-head h2");
    let chip = page.querySelector(".for-you");
    if (picks.length && head && !chip) head.after((chip = Object.assign(document.createElement("p"), { className: "for-you" })));
    if (!picks.length) chip?.remove();
    else if (chip) chip.innerHTML = `★ ${t("forYou")} · ${dotsOf(picks)}`;

    const pin = markers.get(i)?.getElement();
    if (!pin) continue;
    pin.classList.toggle("pin-pick", picks.length > 0);
    if (picks.length) {
      pin.style.setProperty("--ring", ringOf(picks));
      pin.dataset.picks = picks.join(" ");
    } else {
      pin.style.removeProperty("--ring");
      delete pin.dataset.picks;
    }
  }
  renderLegend();
}

function renderLegend() {
  const on = Object.keys(INTERESTS).filter((tag) => interests.has(tag));
  const dots = on.map((tag) => `<i style="background:${INTERESTS[tag].color}"></i>`).join("");
  const items = Object.entries(INTERESTS)
    .map(
      ([tag, it]) => `
      <button type="button" class="legend-item" data-interest="${tag}" aria-pressed="${interests.has(tag)}" style="--c:${it.color}">
        <i></i>${it[getLang()]}
      </button>`,
    )
    .join("");
  legendEl.classList.toggle("open", legendOpen);
  legendEl.innerHTML = `
    <button type="button" class="legend-toggle" aria-expanded="${legendOpen}" aria-controls="legend-items">
      <strong>★ ${t("forYou")}</strong><span class="legend-dots" aria-hidden="true">${dots}</span><span class="legend-caret" aria-hidden="true">▾</span>
    </button>
    <div class="legend-items" id="legend-items"${legendOpen ? "" : " hidden"}>
      <p class="legend-hint">${t("legendHint")}</p>${items}
    </div>`;
}

function labelMarkers() {
  for (const [i, marker] of markers) {
    const el = marker.getElement();
    el?.setAttribute("aria-label", `${t("stopAnnounce")} ${pages[i].dataset.label}: ${titleOf(pages[i])}`);
    el?.setAttribute("role", "button");
  }
}

// ---------- map focus ----------

function cssPx(name) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

function mapPadding() {
  const p = 28;
  if (state.layout === "sheet") {
    if (wide.matches) return { paddingTopLeft: [guide.getBoundingClientRect().right + p, p], paddingBottomRight: [p, p] };
    return { paddingTopLeft: [p, p], paddingBottomRight: [p, cssPx("--peek") + p] };
  }
  return { paddingTopLeft: [p, p], paddingBottomRight: [p, p] };
}

function focusMap(page) {
  let bounds;
  if (page.dataset.kind === "intro") {
    bounds = L.latLngBounds([...route.main, ...route.detour]);
  } else {
    const points = [latLngOf(page), ...acrossOf(page).map((a) => a.at)].filter(Boolean);
    bounds = points.length === 1 ? L.latLng(points[0]).toBounds(320) : L.latLngBounds(points);
  }
  const opts = { ...mapPadding(), maxZoom: 17 };
  if (reduceMotion.matches) map.fitBounds(bounds, { ...opts, animate: false });
  else map.flyToBounds(bounds, { ...opts, duration: 0.9 });
}

function drawProgress(page) {
  const w = page._walk;
  const kind = page.dataset.kind;
  let upto = -1;
  if (kind === "outro") upto = route.main.length - 1;
  else if (w) upto = w.idx;
  walkedLine.setLatLngs(upto >= 0 ? route.main.slice(0, upto + 1) : []);
  detourLine.setStyle({ opacity: w?.detour ? 0.95 : 0.4 });

  const frac = upto >= 0 ? route.mainCum[upto] / route.mainCum.at(-1) : 0;
  progressBar.style.width = `${(frac * 100).toFixed(1)}%`;
  progress.setAttribute("aria-valuenow", String(Math.round(frac * 100)));

  for (const [i, marker] of markers) {
    const el = marker.getElement();
    if (!el) continue;
    const pw = pages[i]._walk;
    el.classList.toggle("current", i === state.index);
    el.classList.toggle("visited", upto >= 0 && !pw.detour && pw.idx <= upto && i !== state.index);
  }

  acrossLayer.clearLayers();
  const from = latLngOf(page);
  for (const { name, at } of acrossOf(page)) {
    if (from) L.polyline([from, at], { color: "#444", weight: 1.5, dashArray: "4 6", interactive: false }).addTo(acrossLayer);
    L.circleMarker(at, { radius: 5, color: "#444", weight: 1.5, fillColor: "#fff", fillOpacity: 1 })
      .bindTooltip(name, { permanent: true, direction: "top", offset: [0, -6], className: "across-label" })
      .addTo(acrossLayer);
  }
}

// ---------- navigation ----------

let programmaticScroll = false;
let programmaticTimer;

function goTo(i, { scroll = true, force = false } = {}) {
  i = Math.max(0, Math.min(pages.length - 1, i));
  if (i === state.index && !force) return;
  state.index = i;
  const page = pages[i];

  pages.forEach((p, k) => p.classList.toggle("current", k === i));
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === pages.length - 1;
  posLabel.textContent = `${i + 1} / ${pages.length}`;
  history.replaceState(null, "", `#${page.id}`);
  announcer.textContent = page.dataset.label ? `${t("stopAnnounce")} ${page.dataset.label}: ${titleOf(page)}` : titleOf(page);

  drawProgress(page);

  if (state.layout === "sheet") {
    sheetScroll.scrollTop = 0;
  } else if (scroll) {
    programmaticScroll = true;
    clearTimeout(programmaticTimer);
    page.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "start" });
    programmaticTimer = setTimeout(endProgrammaticScroll, 1000);
  }
  focusMap(page);
}

prevBtn.addEventListener("click", () => goTo(state.index - 1));
nextBtn.addEventListener("click", () => goTo(state.index + 1));

document.addEventListener("keydown", (e) => {
  if (state.layout !== "sheet" || quiz.isOpen || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.("input, textarea, #map")) return;
  if (e.key === "ArrowRight") goTo(state.index + 1);
  else if (e.key === "ArrowLeft") goTo(state.index - 1);
});

// ---------- sheet: expand and swipe ----------

function setExpanded(on) {
  state.expanded = on;
  guide.classList.toggle("expanded", on);
  handle.setAttribute("aria-expanded", String(on));
  handle.dataset.i18nAria = on ? "collapse" : "expand";
  handle.setAttribute("aria-label", t(handle.dataset.i18nAria));
  if (!on) sheetScroll.scrollTop = 0;
}

handle.addEventListener("click", () => setExpanded(!state.expanded));

let swipe = null;
guide.addEventListener("pointerdown", (e) => {
  if (state.layout !== "sheet" || wide.matches || e.pointerType === "mouse") return;
  swipe = { x: e.clientX, y: e.clientY };
});
guide.addEventListener("pointercancel", () => (swipe = null));
guide.addEventListener("pointerup", (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
    goTo(state.index + (dx < 0 ? 1 : -1));
  } else if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
    if (dy < 0 && !state.expanded) setExpanded(true);
    else if (dy > 0 && state.expanded && sheetScroll.scrollTop <= 0) setExpanded(false);
  }
});

// ---------- split layout: the card crossing the reading line is current ----------

function readingLine() {
  const mapRect = document.getElementById("map").getBoundingClientRect();
  return wide.matches ? innerHeight * 0.35 : mapRect.bottom + 80;
}

function syncToReadingLine() {
  if (state.layout !== "split") return;
  const y = readingLine();
  const i = pages.findIndex((p) => {
    const r = p.getBoundingClientRect();
    return r.top <= y && r.bottom > y;
  });
  if (i >= 0) goTo(i, { scroll: false });
}

// Scroll events are ignored while goTo's own smooth scroll runs. Once it settles, check
// the reading line again, or a scroll the user started mid-animation would be lost.
function endProgrammaticScroll() {
  programmaticScroll = false;
  syncToReadingLine();
}

let scrollQueued = false;
addEventListener(
  "scroll",
  () => {
    if (state.layout !== "split") return;
    if (programmaticScroll) {
      clearTimeout(programmaticTimer);
      programmaticTimer = setTimeout(endProgrammaticScroll, 150);
      return;
    }
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      syncToReadingLine();
    });
  },
  { passive: true },
);

// ---------- layout switch ----------

function setLayout(layout) {
  state.layout = layout === "split" ? "split" : "sheet";
  document.body.classList.toggle("layout-sheet", state.layout === "sheet");
  document.body.classList.toggle("layout-split", state.layout === "split");
  layoutBtn.dataset.i18nAria = state.layout === "sheet" ? "toSplit" : "toSheet";
  layoutBtn.setAttribute("aria-label", t(layoutBtn.dataset.i18nAria));
  layoutBtn.dataset.layout = state.layout;
  store.set("walk.layout", state.layout);
  if (state.layout === "split") setExpanded(false);
  map.invalidateSize();
  if (state.index >= 0) goTo(state.index, { force: true });
}

layoutBtn.addEventListener("click", () => setLayout(state.layout === "sheet" ? "split" : "sheet"));
wide.addEventListener("change", () => {
  map.invalidateSize();
  goTo(state.index, { force: true, scroll: false });
});

// ---------- language ----------

// ---------- the four walks: picker, intro header and quiz ----------

const lengthOf = (w) => buildRoute(routeData, w).mainCum.at(-1);
const minutesOf = (w, pace = profile.pace) => walkMinutes(lengthOf(w), stopsOf(w).length, pace);
const pintsLabel = (w) => t("pintsLabel", { n: w.level });

// The walk menu in the top bar: the four walks and the quiz.
const picker = document.querySelector(".walk-picker");
const walkButton = document.getElementById("walk-button");
const walkMenu = document.getElementById("walk-menu");
function setMenu(open) {
  walkMenu.hidden = !open;
  walkButton.setAttribute("aria-expanded", String(open));
}
walkButton.addEventListener("click", () => setMenu(walkMenu.hidden));
document.addEventListener("click", (e) => {
  if (!walkMenu.hidden && !e.target.closest(".walk-switch")) setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || walkMenu.hidden) return;
  setMenu(false);
  walkButton.focus();
});
function renderWalks() {
  picker.innerHTML = WALKS.map(
    (w) => `
    <a class="walk-tile" href="?start=${w.start}&end=${w.end}" data-walk="${w.id}"${w === named ? ' aria-current="true"' : ""}>
      <span class="tile-name">${w.name}</span>
      ${pints(w.level, pintsLabel(w))}
      <span class="tile-meta">${formatDistance(lengthOf(w))} · ${formatHours(minutesOf(w))} h</span>
      <span class="tile-route">${w.route}</span>
    </a>`,
  ).join("");
  walkButton.querySelector(".wb-name").textContent = named.name;
  walkButton.querySelector(".wb-pints").innerHTML = pints(named.level, pintsLabel(named));
  walkButton.setAttribute("aria-label", `${t("chooseWalk")}: ${named.name}, ${pintsLabel(named)}`);
  const intro = document.getElementById("intro");
  intro.querySelector("h2").textContent = named.name;
  intro.querySelector(".intro-pints").innerHTML = pints(named.level, pintsLabel(named));
  applyInterests();
}

const quiz = createQuiz({
  getLang,
  reduceMotion,
  stats: (w, answers) => `${formatDistance(lengthOf(w))} · ${t("aboutHours", { h: formatHours(minutesOf(w, answers.pace)) })}`,
  // Up to five stops, taking one for each interest in turn so one interest can't fill the list,
  // then shown in walk order.
  picksFor: (w, likes) => {
    const stops = stopsOf(w);
    const queues = likes.map((tag) => stops.filter((s) => s.tags.includes(tag)));
    const picked = new Set();
    while (picked.size < 5 && queues.some((q) => q.length)) {
      for (const q of queues) {
        while (q.length && picked.has(q[0])) q.shift();
        if (q.length && picked.size < 5) picked.add(q.shift());
      }
    }
    return stops.filter((s) => picked.has(s)).map((s) => s.title[getLang()]);
  },
  onChoose: (w, answers) => {
    store.set("walk.profile", JSON.stringify(answers));
    location.href = `?start=${w.start}&end=${w.end}`;
  },
});
document.querySelector(".quiz-launch").addEventListener("click", () => {
  setMenu(false);
  quiz.open();
});

function renderLang() {
  applyI18n();
  renderWalks();
  quiz.refresh();
  langBtn.textContent = t("langButton");
  renderSteps();
  labelMarkers();
}

langBtn.addEventListener("click", () => {
  setLang(getLang() === "en" ? "it" : "en");
  renderLang();
});

// ---------- GPS ----------

let watchId = null;
let gpsDot = null;
let gpsRing = null;

// "You are here": the sidekick they picked in the quiz, or a plain blue dot.
function youAreHere(at) {
  const sidekick = SIDEKICK_ICONS[profile.sidekick] ? profile.sidekick : null;
  if (!sidekick) return L.circleMarker(at, { radius: 7, color: "#fff", weight: 2, fillColor: "#1a73e8", fillOpacity: 1, interactive: false });
  return L.marker(at, {
    icon: L.divIcon({ className: `me-marker sidekick-${sidekick}`, html: sidekickSvg(sidekick), iconSize: [40, 40] }),
    interactive: false,
    keyboard: false,
    zIndexOffset: 2000,
  });
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => toastEl.classList.remove("show"), 4000);
}

function stopGps() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  gpsDot?.remove();
  gpsRing?.remove();
  gpsDot = gpsRing = null;
  gpsBtn.setAttribute("aria-pressed", "false");
  gpsBtn.dataset.i18nAria = "gpsOn";
  gpsBtn.setAttribute("aria-label", t("gpsOn"));
}

gpsBtn.addEventListener("click", () => {
  if (watchId !== null) return stopGps();
  if (!("geolocation" in navigator)) return toast(t("gpsUnsupported"));
  let first = true;
  gpsBtn.setAttribute("aria-pressed", "true");
  gpsBtn.dataset.i18nAria = "gpsOff";
  gpsBtn.setAttribute("aria-label", t("gpsOff"));
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => {
      const at = [coords.latitude, coords.longitude];
      if (!gpsDot) {
        gpsRing = L.circle(at, { radius: coords.accuracy, color: "#1a73e8", weight: 1, fillOpacity: 0.1, interactive: false }).addTo(map);
        gpsDot = youAreHere(at).addTo(map);
      } else {
        gpsDot.setLatLng(at);
        gpsRing.setLatLng(at).setRadius(coords.accuracy);
      }
      // Pan once so the dot is visible; after that the map is left alone.
      if (first) map.panTo(at, { animate: !reduceMotion.matches });
      first = false;
    },
    () => {
      toast(t("gpsError"));
      stopGps();
    },
    { enableHighAccuracy: true, maximumAge: 10000 },
  );
});

// ---------- photos ----------
// Credits live in images/credits.json. A photo with no entry there (one of our own) gets no caption.

for (const img of document.querySelectorAll(".photo img")) {
  const hide = () => (img.closest(".photo").hidden = true);
  // The module runs after parsing, so an image may already have failed before this listener exists.
  if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) hide();
  img.addEventListener("error", hide);
}

// Captions change card heights, so they must be in place before the first jump to a stop;
// otherwise the split layout scrolls to a card that then slides away from the reading line.
const creditsReady = fetch("images/credits.json")
  .then((res) => (res.ok ? res.json() : {}))
  .catch(() => ({}))
  .then((credits) => {
    for (const fig of document.querySelectorAll(".photo[data-photo]")) {
      const c = credits[fig.dataset.photo];
      if (!c) continue;
      const cap = document.createElement("figcaption");
      const label = document.createElement("span");
      label.dataset.i18n = "photo";
      label.textContent = t("photo");
      const source = Object.assign(document.createElement("a"), { href: c.sourceUrl, target: "_blank", rel: "noopener", textContent: c.author });
      const licence = c.licenseUrl
        ? Object.assign(document.createElement("a"), { href: c.licenseUrl, target: "_blank", rel: "noopener", textContent: c.license })
        : document.createTextNode(c.license);
      cap.append(label, ": ", source, ", ", licence);
      fig.append(cap);
    }
  });

// ---------- start ----------

await creditsReady;

setLang(initialLang());
renderLang();
setLayout(store.get("walk.layout") ?? "sheet");
const fromHash = pages.findIndex((p) => `#${p.id}` === location.hash);
goTo(fromHash >= 0 ? fromHash : 0, { force: true });
document.body.classList.add("ready");
if (firstVisit) quiz.open();

// Read-only handle for the Playwright tests.
window.theWalk = {
  get index() {
    return state.index;
  },
  get layout() {
    return state.layout;
  },
  get pageIds() {
    return pages.map((p) => p.id);
  },
  get walk() {
    return { ...walk, name: named.name };
  },
  toggleInterest: (tag) => legendEl.querySelector(`[data-interest="${tag}"]`)?.click(),
  get profile() {
    return { ...profile };
  },
  get quizOpen() {
    return quiz.isOpen;
  },
  // Where each stop sits on the line: its index, and how far its pin is from the line in metres.
  stops: () =>
    pages
      .filter((p) => p._walk && !p._walk.detour)
      .map((p) => ({ id: p.id, label: p.dataset.label, idx: p._walk.idx, offLine: Math.round(haversine(route.main[p._walk.idx], latLngOf(p))) })),
  routeGaps: () => route.main.slice(1).filter((pt, i) => haversine(route.main[i], pt) > 200).length,
  walkedPoints: () => walkedLine.getLatLngs().length,
  center: () => map.getCenter(),
  goTo: (i) => goTo(i),
};
