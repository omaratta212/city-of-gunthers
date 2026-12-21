/**
 * The HUD: a chalkboard of things to do, a coffee card, a paper map, and the
 * paper notes people talk on. Every setter touches the DOM only when its value
 * changed, so a frame in which nothing changed costs the page nothing.
 */
import type { AABB2 } from '../../contracts';
import { clamp } from '../math';
import { Minimap } from './minimap';
import { CSS } from './style';

const NIGHT = 'night';
/** what the clock calls the hour, from five in the morning round to five again */
const PARTS: ReadonlyArray<readonly [number, string]> = [
  [8, 'morning'],
  [12, 'late morning'],
  [17, 'afternoon'],
  [19, 'golden hour'],
  [21, 'evening'],
  [24, NIGHT],
];

/** The controls menu on the title card: what it does, then the keys. */
const MENU: ReadonlyArray<readonly [string, string]> = [
  ['Walk', 'W A S D'],
  ['Jog', 'Shift'],
  ['Look', 'mouse'],
  ['Zoom', 'scroll'],
  ['Talk, sit', 'E'],
  ['Sound', 'M'],
  ['Hide all this', 'H'],
];

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = cls;
  el.innerHTML = html;
  return el;
}

/** "CITY OF GUNTHERS", letter by letter, so the stylesheet can lean them. */
function lettered(text: string): string {
  const word = (w: string): string => `<span>${[...w].map((ch) => `<span>${ch}</span>`).join('')}</span>`;
  return text
    .split(' ')
    .map((w) => (w === 'OF' ? `<span class="cog-of">${[...w].map((ch) => `<span>${ch}</span>`).join('')}</span>` : word(w)))
    .join(' ');
}

/** 7.5 -> "07:30" */
function clockText(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class Hud {
  readonly root: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly boards: Record<'odd' | 'mugs', HTMLElement>;
  private readonly tally: HTMLElement;
  private readonly stamps: HTMLElement[] = [];
  private readonly time: HTMLElement;
  private readonly part: HTMLElement;
  private readonly map: Minimap;
  private readonly prompt: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly bubbleText: HTMLElement;
  private readonly toastBox: HTMLElement;
  private readonly burst: HTMLElement;
  private readonly burstTitle: HTMLElement;
  private readonly burstText: HTMLElement;
  private readonly total: number;
  private readonly countB: HTMLElement;
  private width = 1;
  private height = 1;
  private hidden = false;
  private promptLast: string | null = null;
  private bubbleLast: string | null = null;
  private bubbleSeen = false;
  private bubbleHalf = 80;
  /** the note's height plus its tail, so a tall Gunther never pushes it off the top of the screen */
  private bubbleTall = 90;
  private bubbleMeasure = false;
  private bubbleAt = { x: NaN, y: NaN };
  private clockLast = '';

  constructor(ui: HTMLElement, colliders: ReadonlyArray<AABB2>, halfSize: number, mugs: number) {
    this.total = mugs;
    this.root = node('div', 'cog-hud');
    const head = document.head.appendChild(document.createElement('style'));
    head.textContent = CSS;

    // things to do
    const quests = node('div', 'cog-board cog-quests', '<h2>Things to do</h2>');
    this.boards = {
      odd: node('p', 'cog-quest', '<i class="cog-box"></i><span class="cog-text">Find the Gunther who stopped bleaching.</span>'),
      mugs: node('p', 'cog-quest', '<i class="cog-box"></i><span class="cog-text">Coffee run</span>'),
    };
    this.tally = node('span', 'cog-tally');
    this.boards.mugs.append(this.tally);
    quests.append(this.boards.odd, this.boards.mugs);

    // the clock
    this.time = node('b');
    this.part = node('span');
    const clock = node('div', 'cog-clock');
    clock.append(this.time, this.part);

    // the paper map and the coffee card
    this.map = new Minimap(colliders, halfSize);
    const stamps = node('div', 'cog-stamps');
    for (let i = 0; i < mugs; i++) {
      const stamp = node('i');
      this.stamps.push(stamp);
      stamps.append(stamp);
    }
    const count = node('p', 'cog-count', `<i class="cog-mug"></i>Mugs <b>0</b> / ${mugs}`);
    this.tally.textContent = `0 / ${mugs}`;
    const card = node('div', 'cog-board cog-card', '<h2>Coffee card</h2>');
    card.append(stamps, count);
    const corner = node('div', 'cog-corner');
    corner.append(this.map.canvas, card);
    this.countB = count.querySelector('b')!;

    this.prompt = node('p', 'cog-prompt', '<kbd>E</kbd><span></span>');
    this.bubble = node('div', 'cog-bubble');
    this.bubbleText = node('p');
    const note = node('div', 'cog-note');
    note.append(this.bubbleText, node('small', '', '<kbd>E</kbd> next &nbsp;·&nbsp; walk away to leave'));
    this.bubble.append(note);
    this.toastBox = node('p', 'cog-toast');
    this.burst = node('div', 'cog-banner');
    this.burstTitle = node('h1');
    this.burstText = node('p');
    this.burst.append(this.burstTitle, this.burstText);

    // the title card
    this.title = node('div', 'cog-title', '<div class="cog-board cog-sheet"></div>');
    const sheet = this.title.firstElementChild!;
    sheet.innerHTML =
      `<h1>${lettered('CITY OF GUNTHERS')}</h1>` +
      '<p class="cog-quote">&ldquo;It&rsquo;s like a city of Gunthers.&rdquo;<cite>&mdash; Phoebe, on where Rachel moved</cite></p>' +
      `<ul class="cog-menu">${MENU.map(([what, keys]) => `<li><span>${what}</span><i class="cog-dots"></i><span class="cog-keys-row">${keys}</span></li>`).join('')}</ul>` +
      '<p class="cog-begin">Click to begin</p>' +
      '<p class="cog-fine">A fond parody. One ordinary person, everyone else Gunther.</p>';

    this.root.append(quests, clock, corner, this.prompt, this.bubble, this.toastBox, this.burst, node('p', 'cog-keys', 'M sound &nbsp;·&nbsp; H hide'), this.title);
    this.show(this.prompt, false);
    this.show(this.bubble, false);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    ui.append(this.root);
  }

  private run: (() => void) | null = null;

  /** `begin` runs once: on the card's click, or on `begin()` from a key press. */
  onBegin(begin: () => void): void {
    this.run = begin;
    this.title.addEventListener('click', () => this.begin());
  }

  /** Take the card down and start. Safe to call more than once. */
  begin(): void {
    if (this.title.dataset.leave) return;
    this.title.dataset.leave = '1';
    this.run?.();
    window.setTimeout(() => this.show(this.title, false), 470);
  }

  /** CSS pixels: the note over a head is placed in these. */
  get viewport(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  setMuted(muted: boolean): void {
    this.root.dataset.muted = muted ? '1' : '0';
  }

  setQuest(quest: 'odd' | 'mugs', done: boolean): void {
    const was = this.boards[quest].dataset.done === '1';
    if (was !== done) this.boards[quest].dataset.done = done ? '1' : '0';
  }

  setMugs(n: number): void {
    const stamp = this.stamps[n - 1];
    if (stamp) stamp.dataset.punch = '1';
    const text = `${n} / ${this.total}`;
    if (this.tally.textContent !== text) {
      this.tally.textContent = text;
      this.countB.textContent = String(n);
    }
  }

  /** `hours` is the time of day on a 24-hour clock. */
  setClock(hours: number): void {
    const text = clockText(hours);
    if (text === this.clockLast) return;
    this.clockLast = text;
    this.time.textContent = text;
    this.part.textContent = hours < 5 || hours >= 21 ? NIGHT : PARTS.find(([until]) => hours < until)![1];
  }

  /** The one thing E does right now, or nothing. */
  setPrompt(text: string | null): void {
    if (text === this.promptLast) return;
    this.promptLast = text;
    if (text === null) {
      this.show(this.prompt, false);
      return;
    }
    this.prompt.lastElementChild!.textContent = text;
    if (this.hidden) return;
    this.show(this.prompt, true);
  }

  /** What the Gunther is saying, or `null` to take the note down. */
  setBubble(text: string | null, odd = false): void {
    if (text === this.bubbleLast && odd === (this.bubble.dataset.odd === '1')) return;
    this.bubbleLast = text;
    this.bubble.dataset.odd = odd ? '1' : '0';
    this.bubbleAt.x = NaN;
    if (text === null) {
      this.show(this.bubble, false);
      this.bubbleSeen = false;
      return;
    }
    this.bubbleText.textContent = text;
    // the one layout read this module does outside a resize: how wide the new note is
    this.bubbleHalf = this.bubble.offsetWidth / 2 || 80;
    this.bubbleMeasure = true;
    this.show(this.bubble, this.bubbleSeen);
  }

  /** Hang the note by its tail on (x, y), CSS pixels from the top-left of the screen. */
  pointBubble(x: number, y: number, seen: boolean): void {
    const show = seen && this.bubbleLast !== null;
    if (show !== this.bubbleSeen) {
      this.bubbleSeen = seen;
      this.show(this.bubble, show);
      if (!show) return;
    } else if (!show) {
      return;
    }
    if (this.bubbleMeasure) {
      // once per new line, when the note is on screen and has a real height
      this.bubbleMeasure = false;
      this.bubbleTall = this.bubble.offsetHeight + 30 || 90;
    }
    const at = this.bubbleAt;
    const px = Math.round(clamp(x, this.bubbleHalf + 10, this.width - this.bubbleHalf - 10) * 2) / 2;
    const py = Math.round(Math.max(y, this.bubbleTall + 8));
    if (px === at.x && py === at.y) return;
    at.x = px;
    at.y = py;
    this.bubble.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%) translateY(-18px)`;
  }

  /** A word in passing: `html` is this module's own string, never a citizen's. */
  toast(html: string): void {
    if (!this.hidden) this.note(html);
  }

  /** A place's name on the way in. `name` is the city's own text: set as text, never as markup. */
  arrive(name: string): void {
    if (this.hidden) return;
    this.toastBox.innerHTML = '<small>now at</small>';
    const line = document.createElement('b');
    line.textContent = name;
    this.toastBox.append(line);
    this.replay(this.toastBox);
  }

  /** The same note, whether or not the board is hidden. */
  private note(html: string): void {
    this.toastBox.innerHTML = html;
    this.replay(this.toastBox);
  }

  /** Something got done. It stays four seconds and takes itself down. */
  banner(title: string, text: string): void {
    this.burstTitle.textContent = title;
    this.burstText.textContent = text;
    if (this.hidden) return;
    this.replay(this.burst);
  }

  setHidden(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    this.root.dataset.hidden = hidden ? '1' : '0';
    if (hidden) {
      // the one thing that still shows while everything is hidden: how to get it back
      this.note('Board hidden &mdash; <b>H</b> brings it back');
    } else {
      this.replayOff(this.toastBox);
      if (this.promptLast !== null) this.show(this.prompt, true);
    }
  }

  /** `?top`, the plan view a build is photographed from: no board at all, not even the title. */
  setBlank(blank: boolean): void {
    this.root.dataset.blank = blank ? '1' : '0';
  }

  drawMap(x: number, z: number, heading: number): void {
    this.map.draw(x, z, heading);
  }

  private show(el: HTMLElement, on: boolean): void {
    const next = on ? '1' : '0';
    if (el.dataset.show !== next) el.dataset.show = next;
  }

  /** Restart a CSS animation that only runs while `data-live` is set. */
  private replay(el: HTMLElement): void {
    el.removeAttribute('data-live');
    // read a box so the browser notices the attribute went before it comes back
    void el.offsetWidth;
    el.setAttribute('data-live', '1');
  }

  private replayOff(el: HTMLElement): void {
    el.removeAttribute('data-live');
  }

  private resize(): void {
    this.width = this.root.clientWidth || window.innerWidth;
    this.height = this.root.clientHeight || window.innerHeight;
    this.bubbleAt.x = NaN;
  }

}
