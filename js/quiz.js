// "Which walk are you?": three questions, then a walk. Builds its own overlay.

import { INTERESTS, recommend } from "./walks.js";
import { SIDEKICK_ICONS, sidekickSvg } from "./sidekicks.js";

const TEXT = {
  en: {
    kicker: "Which walk are you?",
    skip: "Skip",
    count: "Question {n} of {total}",
    multi: "Pick as many as you like",
    next: "Next",
    reveal: "Show me my walk",
    back: "Back",
    youGot: "You got…",
    picks: "Picked for you",
    go: "Let's go",
    retake: "Take it again",
    pints: "{n} of 4 pints",
  },
  it: {
    kicker: "Quale passeggiata fa per te?",
    skip: "Salta",
    count: "Domanda {n} di {total}",
    multi: "Scegli quante vuoi",
    next: "Avanti",
    reveal: "Mostrami la mia passeggiata",
    back: "Indietro",
    youGot: "Ti è uscita…",
    picks: "Scelte per te",
    go: "Andiamo",
    retake: "Rifai il quiz",
    pints: "{n} pinte su 4",
  },
};

// Answers to single-choice questions are stored under the question id; "numeric" ones as numbers.
// Answers to company, lunch, rain and sidekick switch on matching data-if="question:answer" tips in index.html.
export const QUESTIONS = [
  {
    id: "sidekick",
    q: { en: "Pick your London sidekick", it: "Scegli il tuo compagno londinese" },
    answers: [
      { value: "pigeon", en: ["A pigeon", "Goes anywhere, eats anything"], it: ["Un piccione", "Va ovunque, mangia di tutto"] },
      { value: "beefeater", en: ["A Beefeater", "Knows where the bodies are buried"], it: ["Un Beefeater", "Sa dove sono sepolti i cadaveri"] },
      { value: "busker", en: ["A busker", "Follows the music and the crowds"], it: ["Un artista di strada", "Segue la musica e la folla"] },
      { value: "cabbie", en: ["A black-cab driver", "Knows a shortcut, and has opinions"], it: ["Un tassista londinese", "Conosce una scorciatoia, e ha le sue opinioni"] },
    ],
  },
  {
    id: "company",
    q: { en: "Who's coming with you?", it: "Chi viene con te?" },
    answers: [
      { value: "solo", en: ["Just me", "Main character energy"], it: ["Solo io", "Protagonista assoluto"] },
      { value: "couple", en: ["My other half", "Romantic riverside vibes"], it: ["La mia dolce metà", "Atmosfera romantica sul fiume"] },
      { value: "family", en: ["The whole family", "Snacks and toilet breaks"], it: ["Tutta la famiglia", "Merende e pause bagno"] },
      { value: "group", en: ["The gang", "There will be pints"], it: ["La compagnia", "Ci saranno pinte"] },
    ],
  },
  {
    id: "time",
    numeric: true,
    q: { en: "How long have you got?", it: "Quanto tempo hai?" },
    answers: [
      { value: 1, en: ["Half a day", "Back by mid-afternoon"], it: ["Mezza giornata", "Di ritorno a metà pomeriggio"] },
      { value: 2, en: ["Most of the day", "Home in time for tea"], it: ["Quasi tutto il giorno", "A casa per l'ora del tè"] },
      { value: 3, en: ["The whole day", "Dinner out? Go on then"], it: ["Tutto il giorno", "Cena fuori? Volentieri"] },
      { value: 4, en: ["Day and night", "Don't wait up"], it: ["Giorno e notte", "Non aspettatemi alzati"] },
    ],
  },
  {
    id: "startAt",
    q: { en: "What time are you setting off?", it: "A che ora parti?" },
    answers: [
      { value: "early", en: ["Crack of dawn", "Out the door by 9"], it: ["All'alba", "Fuori casa entro le 9"] },
      { value: "mid", en: ["Civilised", "Half ten, after a proper breakfast"], it: ["Con calma", "Verso le dieci e mezza, dopo una bella colazione"] },
      { value: "late", en: ["After a lie-in", "Around midday, no judgement"], it: ["Dopo una bella dormita", "Verso mezzogiorno, senza giudicare"] },
    ],
  },
  {
    id: "energy",
    numeric: true,
    q: { en: "How much do you feel like walking?", it: "Quanta voglia hai di camminare?" },
    answers: [
      { value: 1, en: ["A gentle amble", "Plenty of sitting down, please"], it: ["Una passeggiatina", "Con tante pause per sedersi"] },
      { value: 2, en: ["A proper walk", "Comfy shoes on"], it: ["Una bella camminata", "Scarpe comode ai piedi"] },
      { value: 3, en: ["A long one", "I'll sleep well tonight"], it: ["Una lunga camminata", "Stanotte dormirò bene"] },
      { value: 4, en: ["Bring it on", "My feet are made of iron"], it: ["Mettimi alla prova", "Ho i piedi di ferro"] },
    ],
  },
  {
    id: "pace",
    q: { en: "How fast do you walk?", it: "Quanto cammini veloce?" },
    answers: [
      { value: "tourist", en: ["Tourist pace", "I stop for every photo"], it: ["Passo da turista", "Mi fermo per ogni foto"] },
      { value: "between", en: ["Somewhere in between", "Neither dawdling nor racing"], it: ["Una via di mezzo", "Né lento né di corsa"] },
      { value: "londoner", en: ["Londoner pace", "Get out of my way"], it: ["Passo da londinese", "Levatevi di mezzo"] },
    ],
  },
  {
    id: "interests",
    multi: true,
    q: { en: "What gets you excited?", it: "Cosa ti entusiasma?" },
    answers: [
      { value: "history", en: ["History & royals", "Palaces, kings and the odd beheading"], it: ["Storia e reali", "Palazzi, re e qualche decapitazione"] },
      { value: "art", en: ["Art & theatre", "Galleries, Shakespeare, a bit of culture"], it: ["Arte e teatro", "Gallerie, Shakespeare e un po' di cultura"] },
      { value: "food", en: ["Food & markets", "Lunch is the main event"], it: ["Cibo e mercati", "Il pranzo è l'evento principale"] },
      { value: "views", en: ["Views & photos", "Bridges, skylines, the perfect selfie"], it: ["Panorami e foto", "Ponti, skyline e il selfie perfetto"] },
      { value: "street", en: ["Street art & nightlife", "Graffiti, bagels, somewhere loud for dinner"], it: ["Street art e vita notturna", "Graffiti, bagel e un posto vivace per cena"] },
    ],
  },
  {
    id: "lunch",
    q: { en: "Lunch at Borough Market. What are you grabbing?", it: "Pranzo a Borough Market. Cosa prendi?" },
    answers: [
      { value: "cheese", en: ["Something cheesy", "A toasted cheese sandwich, obviously"], it: ["Qualcosa di formaggioso", "Un toast al formaggio, ovvio"] },
      { value: "meat", en: ["Something meaty", "A roll the size of my head"], it: ["Qualcosa di carne", "Un panino grande come la mia testa"] },
      { value: "sweet", en: ["Something sweet", "Doughnuts, then more doughnuts"], it: ["Qualcosa di dolce", "Ciambelle, e poi altre ciambelle"] },
      { value: "sniff", en: ["I'll know it when I smell it", "Follow the nose"], it: ["Lo saprò quando lo annuserò", "Seguo il naso"] },
    ],
  },
  {
    id: "rain",
    q: { en: "It starts raining. What do you do?", it: "Inizia a piovere. Cosa fai?" },
    answers: [
      { value: "carry-on", en: ["Carry on", "It's only water"], it: ["Vado avanti", "È solo acqua"] },
      { value: "gallery", en: ["Duck into a gallery", "Art, but make it dry"], it: ["Mi rifugio in un museo", "Arte, ma all'asciutto"] },
      { value: "pub", en: ["Duck into a pub", "Obviously"], it: ["Mi rifugio in un pub", "Ovviamente"] },
    ],
  },
];

const SIDEKICK_LINES = {
  pigeon: { en: "Your pigeon will be very interested in your lunch.", it: "Il tuo piccione sarà molto interessato al tuo pranzo." },
  beefeater: { en: "Your Beefeater has a story for every stone.", it: "Il tuo Beefeater ha una storia per ogni pietra." },
  busker: { en: "Your busker knows exactly where the crowds are.", it: "Il tuo artista di strada sa esattamente dove c'è gente." },
  cabbie: { en: "Your cabbie still thinks you should have got a taxi.", it: "Il tuo tassista pensa ancora che avresti dovuto prendere un taxi." },
};

for (const id of QUESTIONS.find((q) => q.id === "interests").answers.map((a) => a.value)) if (!INTERESTS[id]) throw new Error(`Unknown interest ${id}`);

const GLASS = '<path d="M6 4h12l-1.6 17H7.6z"/>';

// A row of four pint glasses, `level` of them full.
export function pints(level, label) {
  const glasses = [1, 2, 3, 4]
    .map((i) => `<svg viewBox="0 0 24 24" class="${i <= level ? "full" : "empty"}" aria-hidden="true">${GLASS}${i <= level ? '<path class="head" d="M6 4h12l-.4 4H6.4z"/>' : ""}</svg>`)
    .join("");
  return `<span class="pints" role="img" aria-label="${label}">${glasses}</span>`;
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// stats(walk, answers) -> "9.4 km · about 5 hours with lunch"; picksFor(walk, interests) -> stop titles;
// onChoose(walk, answers) is called when they accept the result.
export function createQuiz({ getLang, stats, picksFor, onChoose, reduceMotion }) {
  const root = document.createElement("div");
  root.id = "quiz";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  document.body.append(root);

  let step = 0;
  let answers = { interests: [] };
  let result = null;
  const tx = (key, vars = {}) => TEXT[getLang()][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]);

  function render() {
    const lang = getLang();
    root.setAttribute("aria-label", tx("kicker"));
    if (result) return renderResult(lang);
    const q = QUESTIONS[step];
    const chosen = (v) => (q.multi ? answers.interests.includes(v) : answers[q.id] === v);
    root.innerHTML = `
      <div class="quiz-card" data-step="${step}">
        <div class="quiz-top">
          <span class="quiz-kicker">${tx("kicker")}</span>
          <button type="button" class="quiz-skip">${tx("skip")}</button>
        </div>
        <div class="quiz-progress"><span style="width:${((step + 1) / (QUESTIONS.length + 1)) * 100}%"></span></div>
        <p class="quiz-count">${tx("count", { n: step + 1, total: QUESTIONS.length })}</p>
        <h2 class="quiz-q" tabindex="-1">${q.q[lang]}</h2>
        ${q.multi ? `<p class="quiz-hint">${tx("multi")}</p>` : ""}
        <div class="quiz-answers">
          ${q.answers
            .map(
              (a, i) => `
            <button type="button" class="quiz-answer" data-value="${a.value}" aria-pressed="${chosen(a.value)}" style="--i:${i}">
              ${SIDEKICK_ICONS[a.value] ? `<span class="qa-icon">${sidekickSvg(a.value)}</span>` : ""}
              <span class="qa-title">${a[lang][0]}</span>
              <span class="qa-sub">${a[lang][1]}</span>
            </button>`,
            )
            .join("")}
        </div>
        <div class="quiz-nav">
          ${step ? `<button type="button" class="quiz-back">← ${tx("back")}</button>` : "<span></span>"}
          ${q.multi ? `<button type="button" class="quiz-next">${tx(step === QUESTIONS.length - 1 ? "reveal" : "next")} →</button>` : ""}
        </div>
      </div>`;
    root.querySelector(".quiz-q").focus({ preventScroll: true });
  }

  function renderResult(lang) {
    const w = result;
    const picks = picksFor(w, answers.interests);
    root.innerHTML = `
      <div class="quiz-card quiz-result">
        <div class="quiz-top">
          <span class="quiz-kicker">${tx("kicker")}</span>
          <button type="button" class="quiz-skip">${tx("skip")}</button>
        </div>
        <div class="quiz-progress"><span style="width:100%"></span></div>
        <p class="quiz-count">${tx("youGot")}</p>
        <div class="pub-sign" tabindex="-1">
          <span class="pub-the">The</span>
          <span class="pub-name">${esc(w.name.replace(/^The /, ""))}</span>
          ${pints(w.level, tx("pints", { n: w.level }))}
        </div>
        <p class="quiz-stats">${stats(w, answers)}</p>
        ${answers.sidekick ? `<p class="quiz-sidekick"><span class="qa-icon">${sidekickSvg(answers.sidekick)}</span>${SIDEKICK_LINES[answers.sidekick][lang]}</p>` : ""}
        <p class="quiz-blurb">${w.blurb[lang]}</p>
        ${picks.length ? `<h3 class="quiz-picks-title">${tx("picks")}</h3><ul class="quiz-picks">${picks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
        <div class="quiz-nav">
          <button type="button" class="quiz-retake">↺ ${tx("retake")}</button>
          <button type="button" class="quiz-go">${tx("go")} →</button>
        </div>
      </div>`;
    root.querySelector(".pub-sign").focus({ preventScroll: true });
  }

  function advance() {
    if (step < QUESTIONS.length - 1) step++;
    else result = recommend(answers);
    render();
  }

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.classList.contains("quiz-skip")) return close();
    if (btn.classList.contains("quiz-back")) {
      step--;
      return render();
    }
    if (btn.classList.contains("quiz-next")) return advance();
    if (btn.classList.contains("quiz-retake")) return open();
    if (btn.classList.contains("quiz-go")) return onChoose(result, answers);
    if (btn.classList.contains("quiz-answer")) {
      const q = QUESTIONS[step];
      if (q.multi) {
        const v = btn.dataset.value;
        answers.interests = answers.interests.includes(v) ? answers.interests.filter((x) => x !== v) : [...answers.interests, v];
        btn.setAttribute("aria-pressed", String(answers.interests.includes(v)));
        return;
      }
      answers[q.id] = q.numeric ? Number(btn.dataset.value) : btn.dataset.value;
      for (const b of root.querySelectorAll(".quiz-answer")) b.setAttribute("aria-pressed", String(b === btn));
      // A beat to see the tap land before the next question.
      setTimeout(advance, reduceMotion.matches ? 0 : 260);
    }
  });

  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  function open() {
    step = 0;
    answers = { interests: [] };
    result = null;
    root.hidden = false;
    document.body.classList.add("quiz-open");
    render();
  }

  function close() {
    root.hidden = true;
    document.body.classList.remove("quiz-open");
  }

  return {
    open,
    close,
    refresh: () => !root.hidden && render(),
    get isOpen() {
      return !root.hidden;
    },
  };
}
