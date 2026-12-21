/**
 * The HUD's whole stylesheet, in one string. The look is a café chalkboard:
 * dark green slate, cream chalk, a burnt-orange accent, and every box drawn
 * slightly crooked. CSS only — no images, no fonts loaded, no SVG.
 */

/** System handwriting faces, most-characterful first. Nothing is downloaded. */
export const HAND = '"Chalkboard SE", Chalkboard, "Bradley Hand", "Marker Felt", "Segoe Print", "Comic Sans MS", "Comic Neue", cursive';

const INK = '#f4ecdc';
const SLATE = '#24382f';
const ACCENT = '#d9772f';
const PAPER = '#f8f1e0';

export const CSS = `
.cog-hud {
  position: absolute; inset: 0; overflow: hidden;
  color: ${INK};
  font-family: ${HAND};
  font-size: 16px; line-height: 1.35; letter-spacing: 0.02em;
  text-shadow: 0 0 1px rgba(244, 236, 220, 0.55), 0 1px 0 rgba(14, 20, 16, 0.35);
  -webkit-user-select: none; user-select: none;
  -webkit-font-smoothing: antialiased;
}
.cog-hud *, .cog-hud *::before, .cog-hud *::after { box-sizing: border-box; margin: 0; padding: 0; }
.cog-hud [data-show="0"] { display: none; }
.cog-hud kbd {
  display: inline-block; min-width: 1.7em; padding: 0 0.4em;
  border: 2px solid currentColor; border-radius: 8px 6px 9px 6px / 6px 9px 6px 8px;
  font: inherit; font-size: 0.82em; font-weight: 700; line-height: 1.45; text-align: center;
  vertical-align: 1px; text-shadow: none;
}
.cog-hud h2 { font-size: 13px; font-weight: 400; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.78; }

/* ---------- a chalkboard ---------- */
.cog-board {
  position: absolute; padding: 12px 18px 14px;
  background:
    radial-gradient(ellipse at 28% 18%, rgba(255, 255, 255, 0.08), transparent 58%),
    repeating-radial-gradient(circle at 72% 84%, rgba(255, 255, 255, 0.03) 0 2px, transparent 2px 6px),
    ${SLATE};
  border: 3px solid rgba(244, 236, 220, 0.92);
  border-radius: 16px 26px 14px 22px / 22px 14px 26px 16px;
  box-shadow: 0 12px 30px rgba(10, 16, 12, 0.38), inset 0 0 44px rgba(0, 0, 0, 0.28);
}

/* ---------- things to do, top left ---------- */
.cog-quests { top: 18px; left: 18px; min-width: 250px; transform: rotate(-0.7deg); }
.cog-quests h2 { margin-bottom: 6px; }
.cog-quest { display: flex; align-items: flex-start; gap: 10px; padding: 5px 0; font-size: 16px; }
.cog-box {
  position: relative; flex: none; width: 18px; height: 18px; margin-top: 2px;
  border: 2px solid rgba(244, 236, 220, 0.85); border-radius: 6px 3px 7px 4px;
}
.cog-text { position: relative; padding-right: 2px; transition: opacity 0.4s; }
.cog-text::after {
  content: ""; position: absolute; left: -2px; right: -2px; top: 57%; height: 2px; border-radius: 2px;
  background: ${ACCENT}; transform: scaleX(0); transform-origin: left center;
  transition: transform 0.5s ease-out 0.2s;
}
.cog-quest[data-done="1"] .cog-text { opacity: 0.78; }
.cog-quest[data-done="1"] .cog-text::after { transform: scaleX(1); }
.cog-quest[data-done="1"] .cog-box { border-color: ${ACCENT}; }
.cog-quest[data-done="1"] .cog-box::after {
  content: ""; position: absolute; left: 2px; top: 2px; width: 10px; height: 4px;
  border-left: 3px solid ${ACCENT}; border-bottom: 3px solid ${ACCENT};
  transform: rotate(-45deg); transform-origin: left bottom;
  animation: cog-tick 0.35s ease-out 0.25s both;
}
.cog-tally { margin-left: auto; padding-left: 12px; color: ${ACCENT}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.cog-quest[data-done="1"] .cog-tally { color: ${INK}; }

/* ---------- the clock, top centre ---------- */
.cog-clock {
  position: absolute; top: 16px; left: 50%; transform: translateX(-50%);
  padding: 4px 16px; font-size: 17px; white-space: nowrap;
  background: rgba(36, 56, 47, 0.82); border: 2px solid rgba(244, 236, 220, 0.8);
  border-radius: 18px 22px 16px 24px / 22px 16px 24px 18px;
  font-variant-numeric: tabular-nums;
}
.cog-clock b { font-weight: 400; }
.cog-clock span { margin-left: 10px; opacity: 0.8; font-size: 14px; letter-spacing: 0.06em; }

/* ---------- map and coffee card, top right ---------- */
.cog-corner { position: absolute; top: 18px; right: 18px; display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.cog-map {
  display: block; width: 168px; height: 168px;
  border: 3px solid rgba(244, 236, 220, 0.92); border-radius: 22px 14px 20px 16px / 14px 22px 16px 20px;
  background: ${PAPER}; box-shadow: 0 12px 30px rgba(10, 16, 12, 0.38);
  transform: rotate(0.8deg);
}
.cog-card { position: relative; min-width: 178px; padding: 10px 14px 12px; transform: rotate(-0.9deg); }
.cog-stamps { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 7px 0 4px; }
.cog-stamps i {
  display: block; width: 17px; height: 17px;
  border: 2px dashed rgba(244, 236, 220, 0.62); border-radius: 52% 46% 54% 48%;
}
.cog-stamps i[data-punch="1"] {
  border: 2px solid ${ACCENT};
  background: radial-gradient(circle at 35% 32%, #f6b070, ${ACCENT} 72%);
  box-shadow: 0 0 10px rgba(217, 119, 47, 0.55);
  animation: cog-punch 0.4s cubic-bezier(0.2, 1.7, 0.4, 1) both;
}
.cog-count { font-size: 16px; font-variant-numeric: tabular-nums; }
.cog-count b { color: ${ACCENT}; font-weight: 400; }
.cog-mug {
  position: relative; display: inline-block; width: 20px; height: 15px; margin-right: 9px;
  border: 2px solid currentColor; border-radius: 2px 2px 7px 7px; vertical-align: -2px;
}
.cog-mug::after {
  content: ""; position: absolute; right: -8px; top: 2px; width: 5px; height: 7px;
  border: 2px solid currentColor; border-left: 0; border-radius: 0 7px 7px 0;
}
.cog-mug::before {
  content: ""; position: absolute; left: 4px; top: -9px; width: 2px; height: 6px;
  border-radius: 2px; background: currentColor; transform: rotate(10deg);
  box-shadow: 7px -2px 0 currentColor;
}

/* ---------- "press E", bottom centre ---------- */
.cog-prompt {
  position: absolute; left: 50%; bottom: 7.5vh; transform: translateX(-50%);
  padding: 7px 16px 8px; font-size: 18px; white-space: nowrap;
  background: rgba(36, 56, 47, 0.86); border: 2px solid rgba(244, 236, 220, 0.9);
  border-radius: 22px 18px 24px 16px / 18px 24px 16px 22px;
  box-shadow: 0 8px 22px rgba(10, 16, 12, 0.35);
  animation: cog-rise 0.16s ease-out both;
}
.cog-prompt kbd { margin-right: 8px; }

/* ---------- what a Gunther says: a paper note, taped up ---------- */
.cog-bubble {
  position: absolute; left: 0; top: 0; width: max-content; max-width: min(78vw, 340px);
  transform-origin: 50% 100%; will-change: transform;
}
.cog-note {
  position: relative; padding: 15px 17px 11px; color: #22402f; background: ${PAPER}; text-shadow: none;
  border-radius: 3px 7px 9px 4px; box-shadow: 0 14px 28px rgba(10, 16, 12, 0.42);
  transform: rotate(-1.2deg); animation: cog-pop 0.24s cubic-bezier(0.2, 1.5, 0.4, 1) both;
}
.cog-note::before {
  content: ""; position: absolute; left: 50%; top: -10px; width: 78px; height: 19px; margin-left: -39px;
  background: rgba(217, 119, 47, 0.8); transform: rotate(-3deg); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
}
.cog-note::after {
  content: ""; position: absolute; left: 50%; bottom: -13px; margin-left: -9px;
  border: 9px solid transparent; border-top: 14px solid ${PAPER}; border-bottom: 0;
}
.cog-note p { font-size: 19px; line-height: 1.28; overflow-wrap: break-word; }
.cog-note small { display: block; margin-top: 7px; font-size: 12px; letter-spacing: 0.05em; opacity: 0.68; }
.cog-bubble[data-odd="1"] .cog-note { background: #fff7dc; box-shadow: 0 0 0 3px ${ACCENT}, 0 14px 28px rgba(10, 16, 12, 0.42); }

/* ---------- a word in passing, and a thing achieved ---------- */
.cog-toast {
  position: absolute; left: 50%; top: 15vh; transform: translateX(-50%);
  padding: 6px 18px 7px; font-size: 20px; white-space: nowrap; opacity: 0;
  border-top: 2px solid rgba(244, 236, 220, 0.9); border-bottom: 2px solid rgba(244, 236, 220, 0.9);
  text-shadow: 0 0 2px rgba(244, 236, 220, 0.7), 0 2px 3px rgba(14, 20, 16, 0.75), 0 0 14px rgba(14, 20, 16, 0.9);
}
.cog-toast[data-live="1"] { animation: cog-toast 2.8s ease both; }
.cog-toast { text-align: center; }
.cog-toast small { display: block; margin-bottom: 2px; font-size: 12px; letter-spacing: 0.14em; opacity: 0.8; }
.cog-toast b { font-weight: 400; color: ${ACCENT}; }
.cog-banner {
  position: absolute; left: 50%; top: max(23%, 150px); width: min(92vw, 560px); padding: 14px 10px;
  transform: translateX(-50%); text-align: center; opacity: 0;
}
.cog-banner::before, .cog-banner::after { content: ""; position: absolute; left: 9%; right: 9%; height: 3px; border-radius: 3px; background: ${ACCENT}; }
.cog-banner::before { top: 0; transform: rotate(-1.4deg) scaleX(0); }
.cog-banner::after { bottom: 0; transform: rotate(1.1deg) scaleX(0); }
.cog-banner[data-live="1"] { animation: cog-banner 4.4s ease both; }
.cog-banner[data-live="1"]::before { animation: cog-stroke-top 0.5s ease-out 0.2s both; }
.cog-banner[data-live="1"]::after { animation: cog-stroke-bottom 0.5s ease-out 0.32s both; }
.cog-banner h1 { font-size: clamp(28px, 5.2vw, 50px); font-weight: 400; line-height: 1.05; }
.cog-banner p { margin-top: 7px; font-size: clamp(16px, 2.3vw, 21px); text-shadow: 0 0 2px rgba(244, 236, 220, 0.6), 0 2px 3px rgba(14, 20, 16, 0.8); }

.cog-keys { position: absolute; right: 20px; bottom: 16px; font-size: 12px; letter-spacing: 0.05em; opacity: 0.72; }
.cog-hud[data-muted="1"] .cog-keys::before { content: "sound off · "; color: #d9772f; opacity: 1; }

/* ---------- the title card ---------- */
.cog-title {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 16px; cursor: pointer; pointer-events: auto;
  background: radial-gradient(ellipse at 50% 42%, rgba(16, 24, 20, 0.06) 0%, rgba(12, 18, 15, 0.7) 100%);
}
.cog-sheet {
  width: min(94vw, 680px); padding: 30px 46px 24px; text-align: center;
  transform: rotate(-0.5deg); animation: cog-in 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.1) both;
}
.cog-sheet h1 { font-size: clamp(26px, 3.7vw + 12px, 54px); font-weight: 400; line-height: 1; letter-spacing: 0.03em; white-space: nowrap; }
.cog-sheet h1 > span > span { display: inline-block; }
.cog-sheet h1 > span > span:nth-child(3n + 1) { transform: rotate(-5deg) translateY(1px); }
.cog-sheet h1 > span > span:nth-child(3n) { transform: rotate(4deg) translateY(-2px); }
.cog-sheet h1 > span > span:nth-child(4n) { color: ${ACCENT}; }
.cog-sheet h1 .cog-of { font-size: 0.5em; vertical-align: 0.35em; letter-spacing: 0.1em; }
.cog-sheet h1 .cog-of > span:nth-child(n) { transform: none; color: ${INK}; }
.cog-sheet h1 .cog-gap { width: 0.3em; }
.cog-quote { margin: 16px 0 0; font-size: clamp(16px, 2.4vw, 23px); font-style: italic; }
.cog-quote cite { display: block; margin-top: 5px; font-size: 0.72em; font-style: normal; letter-spacing: 0.08em; opacity: 0.78; }
.cog-menu { width: min(100%, 390px); margin: 20px auto 0; list-style: none; text-align: left; font-size: 15px; }
.cog-menu li { display: flex; align-items: baseline; gap: 10px; padding: 3px 0; }
.cog-menu .cog-dots { flex: 1; border-bottom: 2px dotted rgba(244, 236, 220, 0.42); transform: translateY(-5px); }
.cog-menu .cog-keys-row { white-space: nowrap; }
.cog-begin { margin-top: 22px; font-size: clamp(19px, 3.2vw, 28px); color: ${ACCENT}; animation: cog-pulse 1.5s ease-in-out infinite; }
.cog-fine { margin-top: 14px; font-family: system-ui, sans-serif; font-size: 11px; letter-spacing: 0.02em; opacity: 0.62; text-shadow: none; }
.cog-title[data-leave="1"] { animation: cog-fade 0.45s ease-in both; pointer-events: none; }
.cog-title[data-leave="1"] .cog-sheet { animation: cog-drop 0.45s ease-in both; }

.cog-hud[data-hidden="1"] > :not(.cog-title) { opacity: 0; transition: opacity 0.25s; }
.cog-hud[data-hidden="1"] .cog-toast[data-live="1"] { opacity: 1; }
.cog-hud[data-blank="1"] > * { display: none; }

@keyframes cog-tick { from { width: 0; height: 0; } to { width: 10px; height: 4px; } }
@keyframes cog-punch { from { transform: scale(2.2) rotate(-30deg); } to { transform: none; } }
@keyframes cog-rise { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
@keyframes cog-pop { from { opacity: 0; transform: rotate(4deg) scale(0.5); } to { opacity: 1; transform: rotate(-1.2deg) scale(1); } }
@keyframes cog-toast {
  0% { opacity: 0; transform: translate(-50%, 10px); letter-spacing: 0.2em; }
  12% { opacity: 1; transform: translate(-50%, 0); letter-spacing: 0.06em; }
  80% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -8px); }
}
@keyframes cog-banner {
  0% { opacity: 0; transform: translateX(-50%) scale(0.6) rotate(-3deg); }
  12% { opacity: 1; transform: translateX(-50%) scale(1.05) rotate(0.6deg); }
  20% { transform: translateX(-50%) scale(1) rotate(0deg); }
  84% { opacity: 1; transform: translateX(-50%) scale(1); }
  100% { opacity: 0; transform: translateX(-50%) scale(1) translateY(-14px); }
}
@keyframes cog-stroke-top { to { transform: rotate(-1.4deg) scaleX(1); } }
@keyframes cog-stroke-bottom { to { transform: rotate(1.1deg) scaleX(1); } }
@keyframes cog-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@keyframes cog-in { from { opacity: 0; transform: rotate(-0.5deg) scale(0.86) translateY(18px); } to { opacity: 1; transform: rotate(-0.5deg) scale(1) translateY(0); } }
@keyframes cog-fade { to { opacity: 0; } }
@keyframes cog-drop { to { opacity: 0; transform: rotate(-0.5deg) scale(0.9) translateY(24px); } }

@media (max-width: 760px), (max-height: 560px) {
  .cog-hud { font-size: 14px; }
  .cog-quests { min-width: 0; padding: 8px 12px 10px; }
  .cog-quest { font-size: 14px; }
  .cog-clock { display: none; }
  .cog-map { width: 112px; height: 112px; }
  .cog-card { display: none; }
  .cog-sheet { padding: 20px 18px 16px; }
  .cog-menu { font-size: 13px; }
  .cog-keys { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .cog-hud *, .cog-hud *::before, .cog-hud *::after { animation-duration: 0.01s !important; animation-iteration-count: 1 !important; transition: none !important; }
}
`;
