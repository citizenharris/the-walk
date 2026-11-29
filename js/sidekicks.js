// The quiz sidekicks, drawn as the "you are here" marker. 32×32 SVGs, one per answer to the
// sidekick question in quiz.js.

export const SIDEKICK_ICONS = {
  pigeon: `
    <path d="M7 18 L1.5 15 L3 20.5 Z" fill="#6f747d"/>
    <ellipse cx="14" cy="18.5" rx="9" ry="6" fill="#8c929c"/>
    <path d="M9 17 q5 -4 10 0" fill="none" stroke="#6f747d" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="22" cy="11" r="4.6" fill="#9aa0aa"/>
    <path d="M18.5 14.2 q3.5 2.4 6.5 0" fill="none" stroke="#5f9e7f" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M26.3 10.2 l3.4 1.2 l-3.4 1.2 z" fill="#e7b27a"/>
    <circle cx="23.2" cy="10" r="1.1" fill="#d35400"/>
    <path d="M12.5 24.2 v3.3 M16 24.2 v3.3" stroke="#d98b8b" stroke-width="1.6" stroke-linecap="round"/>`,
  beefeater: `
    <path d="M5 31 q11 -11 22 0 z" fill="#c8312b"/>
    <path d="M13 26.5 h6 M14 29 h4" stroke="#d9a63a" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="16" cy="17" r="6" fill="#f2c9a0"/>
    <path d="M10.4 18 q5.6 8.5 11.2 0 q-5.6 3 -11.2 0 z" fill="#ece8df"/>
    <circle cx="13.8" cy="16" r="0.9" fill="#1c1b19"/>
    <circle cx="18.2" cy="16" r="0.9" fill="#1c1b19"/>
    <path d="M8 11.5 q8 -10 16 0 z" fill="#1c1b19"/>
    <rect x="5" y="10.5" width="22" height="2.8" rx="1.4" fill="#1c1b19"/>
    <path d="M12 7.5 l1.5 1.5 l1.5 -1.5" stroke="#c8312b" stroke-width="1.2" fill="none"/>`,
  busker: `
    <path d="M18.5 13.5 L27 5" stroke="#5a3a1a" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M25.6 3.2 l3.2 3.2 l-2 2 l-3.2 -3.2 z" fill="#3b2412"/>
    <circle cx="11.5" cy="21.5" r="6.5" fill="#c47a2c"/>
    <circle cx="17" cy="16" r="4.8" fill="#c47a2c"/>
    <circle cx="13.6" cy="19.4" r="2" fill="#3b2412"/>
    <path d="M8.5 24.5 l4 -4" stroke="#8a4f17" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M4 4 v7.5" stroke="#1c1b19" stroke-width="1.5"/>
    <ellipse cx="2.8" cy="11.6" rx="1.9" ry="1.4" fill="#1c1b19"/>
    <path d="M4 4 q3 1 3 3.5" stroke="#1c1b19" stroke-width="1.5" fill="none"/>`,
  cabbie: `
    <rect x="12.5" y="6" width="7" height="2.8" rx="1" fill="#f2c230"/>
    <path d="M2.5 22 v-4.5 q0 -2.5 2.5 -2.5 h3 l3.2 -5.5 h10.6 l3.2 5.5 h1.5 q3 0 3 3 v4 z" fill="#1c1b19"/>
    <path d="M11.8 10.8 h4 v4.2 h-6.4 z M17 10.8 h4 l2.5 4.2 h-6.5 z" fill="#cfe3f3"/>
    <circle cx="8.5" cy="22.5" r="3" fill="#3a3a3a" stroke="#fff" stroke-width="1.2"/>
    <circle cx="24" cy="22.5" r="3" fill="#3a3a3a" stroke="#fff" stroke-width="1.2"/>
    <rect x="26.5" y="17.5" width="2.5" height="1.6" rx="0.5" fill="#f2c230"/>`,
};

export const sidekickSvg = (id) => `<svg viewBox="0 0 32 32" aria-hidden="true">${SIDEKICK_ICONS[id]}</svg>`;
