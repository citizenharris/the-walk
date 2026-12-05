// The quiz's choice of walk, tested without a browser page.
import { test, expect } from "@playwright/test";
import { WALKS, recommend, nearChangingOfTheGuard } from "../js/walks.js";

const pick = (answers) => recommend(answers).name;

test("there's one named walk for each start and ending", () => {
  const combos = WALKS.map((w) => `${w.start}/${w.end}`);
  expect(new Set(combos).size).toBe(4);
  expect(WALKS.map((w) => w.level)).toEqual([1, 2, 3, 4]);
});

test("the walk is as long as the shorter of their time and their energy", () => {
  expect(pick({ time: 1, energy: 4 })).toBe("The Half");
  expect(pick({ time: 4, energy: 1 })).toBe("The Half");
  expect(pick({ time: 2, energy: 2 })).toBe("The Pint");
  expect(pick({ time: 3, energy: 3 })).toBe("The Round");
  expect(pick({ time: 4, energy: 4 })).toBe("The Lock-In");
});

test("interests pull towards the royal start or the East End ending", () => {
  expect(pick({ time: 3, energy: 3, interests: ["history"] })).toBe("The Pint");
  expect(pick({ time: 3, energy: 3, interests: ["street"] })).toBe("The Round");
  // An ending with dinner doesn't fit "home in time for tea", however much they like street food.
  expect(pick({ time: 2, energy: 2, interests: ["food", "street"] })).toBe("The Pint");
  // Interests never push someone into a walk well beyond what they said they can do.
  expect(pick({ time: 1, energy: 1, interests: ["history", "street", "food"] })).toBe("The Half");
});

test("every walk is somebody's answer", () => {
  const all = ["history", "art", "food", "views", "street"];
  const seen = new Set();
  for (let time = 1; time <= 4; time++)
    for (let energy = 1; energy <= 4; energy++)
      for (let mask = 0; mask < 32; mask++) seen.add(pick({ time, energy, interests: all.filter((_, i) => mask & (1 << i)) }));
  expect([...seen].sort()).toEqual(WALKS.map((w) => w.name).sort());
});

test("walking speed and a late start change how much fits in the time", () => {
  expect(pick({ time: 3, energy: 4, pace: "londoner" })).toBe("The Lock-In");
  expect(pick({ time: 3, energy: 4, pace: "tourist" })).toBe("The Pint");
  expect(pick({ time: 3, energy: 4, startAt: "late" })).toBe("The Pint");
  // Day and night means a midday start still has time for anything.
  expect(pick({ time: 4, energy: 4, startAt: "late" })).toBe("The Lock-In");
});

test("the sidekick and the company nudge the choice", () => {
  // The sidekick is half an interest, and a group leans towards dinner: both only break near ties.
  expect(pick({ time: 3, energy: 3, interests: ["history"] })).toBe("The Pint");
  expect(pick({ time: 3, energy: 3, interests: ["history"], sidekick: "busker" })).toBe("The Round");
  expect(pick({ time: 3, energy: 3, interests: ["history"], sidekick: "pigeon" })).toBe("The Pint");
  expect(pick({ time: 3, energy: 3, interests: ["history"], sidekick: "pigeon", company: "group" })).toBe("The Round");
  // Families get one level less than their time and energy allow.
  expect(pick({ time: 4, energy: 4, company: "family" })).toBe("The Round");
  expect(pick({ time: 1, energy: 1, company: "family" })).toBe("The Half");
});

test("the Changing of the Guard counts as near only from 10:30 to 11:15", () => {
  const at = (h, m) => nearChangingOfTheGuard(h * 60 + m);
  expect([at(10, 10), at(10, 29), at(10, 30), at(10, 50), at(11, 15), at(11, 16), at(12, 10)]).toEqual([false, false, true, true, true, false, false]);
});
