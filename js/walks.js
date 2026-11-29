// The four walks, the interests the quiz asks about, and how answers become a walk.
// No DOM here, so the tests can import it directly.

// Each walk is a start and an ending (see data-start / data-end in index.html), ordered short to long.
// Pub names stay in English in both languages, like a real pub sign.
export const WALKS = [
  {
    id: "half",
    route: "Vauxhall → St Katharine Docks",
    name: "The Half",
    start: "vauxhall",
    end: "docks",
    level: 1,
    blurb: {
      en: "Short, sweet and all by the river. You'll see most of the postcards and be sitting down with a drink at the Dickens Inn by mid-afternoon.",
      it: "Breve, piacevole e tutta lungo il fiume. Vedrai quasi tutte le cartoline e a metà pomeriggio sarai seduto con un drink al Dickens Inn.",
    },
  },
  {
    id: "pint",
    route: "Green Park → St Katharine Docks",
    name: "The Pint",
    start: "green-park",
    end: "docks",
    level: 2,
    blurb: {
      en: "The royal start. Buckingham Palace, St James's Park and Downing Street, then the whole South Bank to a drink by the docks.",
      it: "La partenza reale. Buckingham Palace, St James's Park e Downing Street, poi tutta la South Bank fino a un drink accanto ai docks.",
    },
  },
  {
    id: "round",
    route: "Vauxhall → Shoreditch",
    name: "The Round",
    start: "vauxhall",
    end: "shoreditch",
    level: 3,
    blurb: {
      en: "The river walk, then over Tower Bridge into the East End for markets, bagels and dinner in Shoreditch.",
      it: "La passeggiata lungo il fiume, poi oltre Tower Bridge nell'East End tra mercati, bagel e cena a Shoreditch.",
    },
  },
  {
    id: "lock-in",
    route: "Green Park → Shoreditch",
    name: "The Lock-In",
    start: "green-park",
    end: "shoreditch",
    level: 4,
    blurb: {
      en: "The whole lot. Palace to Parliament, the full South Bank, then the East End until dinner. Don't make plans for tomorrow.",
      it: "Tutto quanto. Dal Palazzo al Parlamento, tutta la South Bank, poi l'East End fino a cena. Non prendere impegni per domani.",
    },
  },
];

export const walkFor = ({ start, end }) => WALKS.find((w) => w.start === start && w.end === end);

// Stops carry data-tags with these ids. Each colour marks matching stops on the map; none is the route's
// red or the location blue.
export const INTERESTS = {
  history: { en: "history", it: "storia", color: "#7b4fa0" },
  art: { en: "art", it: "arte", color: "#2c5fc7" },
  food: { en: "food & pubs", it: "cibo e pub", color: "#e6a817" },
  views: { en: "views", it: "panorami", color: "#17a08a" },
  street: { en: "street life", it: "vita di strada", color: "#d6457f" },
};

// Each sidekick counts as half an interest.
export const SIDEKICKS = { pigeon: "food", beefeater: "history", busker: "street", cabbie: "views" };

// Walking speed in km/h for each answer to "How fast do you walk?", and the clock time each start answer means.
export const PACES = { tourist: 3.5, between: 4, londoner: 5 };
export const START_TIMES = { early: 9 * 60, mid: 10 * 60 + 30, late: 12 * 60 };

// The Changing of the Guard starts at 11:00 in the Palace forecourt, with crowds from about 10:30.
// Arriving between then and 11:15 is worth a tip; earlier means a long wait, later and it's mostly over.
export const nearChangingOfTheGuard = (clockMinutes) => clockMinutes >= 10 * 60 + 30 && clockMinutes <= 11 * 60 + 15;

// Walking at 4 km/h unless they say otherwise, plus 5 minutes at each stop after the first and an hour for lunch.
export const DWELL_MIN = 5;
export const LUNCH_MIN = 60;
export const metresPerMinute = (pace) => ((PACES[pace] ?? PACES.between) * 1000) / 60;
export const walkMinutes = (metres, stops, pace) => metres / metresPerMinute(pace) + DWELL_MIN * Math.max(0, stops - 1) + LUNCH_MIN;

// time and energy are 1-4; the rest are answers to the other questions, all optional.
// How long a walk they can take is the lower of their time and their energy. Time stretches for fast
// walkers and shrinks for slow ones and for a midday start, and families get one level less. A walk longer
// than that costs a lot, a shorter one a little. Then likes pull towards a start or an ending: history towards
// the royal start, street life and food towards the East End, and a group towards dinner in Shoreditch.
// Ties go to the shorter walk.
export function recommend({ time, energy, interests = [], sidekick, pace, startAt, company }) {
  let timeCap = time + (pace === "londoner" ? 1 : pace === "tourist" ? -1 : 0);
  if (startAt === "late" && time < 4) timeCap -= 1;
  const can = Math.max(1, Math.min(4, timeCap, energy) - (company === "family" ? 1 : 0));
  const like = (tag) => (interests.includes(tag) ? 1 : 0) + (SIDEKICKS[sidekick] === tag ? 0.5 : 0);
  const score = (w) => {
    let s = w.level > can ? -3 * (w.level - can) : -(can - w.level);
    if (w.start === "green-park") s += 1.5 * like("history");
    if (w.end === "shoreditch") s += 1.5 * like("street") + like("food") + (company === "group" ? 0.5 : 0);
    return s;
  };
  return WALKS.reduce((best, w) => (score(w) > score(best) ? w : best));
}
