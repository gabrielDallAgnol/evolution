import type { FeatureDef } from '../features';
import { happenings } from '../features';
import { PLANS, type PlanId } from '../home/builds';
import type { StepId } from '../home/house';
import { bookById } from './catalogue';
import { createProgress, EXPERIENCE, POINTS_PER_LEVEL, type Gained, type Saved } from './progress';
import { createReaderScreen, type Tab } from './readerScreen';
import { search } from './search';

/**
 * The reader: the hero's e-reader, his one thing from home (docs/reader.md, and "The reader" in
 * docs/episodes-one-and-two.md). R opens it: Library, Store, Search. It also keeps his experience, levels and
 * points, which it gives for what he does:
 *
 * - found by itself, by looking at the house every half second: a step of the house finished, a thing made from a
 *   book, a tool found, the first log carried;
 * - told through `happenings` (features.ts): a food eaten, a creature beaten, anything else done a first time;
 * - or asked for from a script or another feature: `__GAME__.features.reader.gain(amount, why)`.
 *
 * Kept in the browser like the house (`spire.reader.v1`); `?fresh` forgets it with the house.
 */

const SAVE_KEY = 'spire.reader.v1';
/** The key that opens and closes it (free in input.ts: R for reader). */
const KEY = 'KeyR';

const HOUSE_STEPS: Array<[StepId, string]> = [
  ['wall', 'Mended the wall'],
  ['door', 'Hung the door'],
  ['bench', 'Made a ladder'],
  ['ladder', 'Stood the ladder up'],
  ['roof', 'Mended the roof'],
  ['fire', 'Laid the fire'],
  ['bed', 'Made a bed'],
];

export const readerFeature: FeatureDef = {
  name: 'reader',
  when: (world) => !world.alone,
  create: (world) => {
    const { house, modes } = world;
    const keeps = !modes.has('verify') && !modes.has('moves');
    if ([...modes.keys()].some((k) => k.includes('fresh'))) localStorage.removeItem(SAVE_KEY);
    let saved: Saved | null = null;
    try {
      const raw = keeps ? (JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Saved | null) : null;
      if (raw?.version === 1) saved = raw;
    } catch {
      // Unreadable: start again.
    }
    const progress = createProgress(saved, (s) => {
      if (keeps) localStorage.setItem(SAVE_KEY, JSON.stringify(s));
      screen?.refresh();
    });

    const root = world.renderer.domElement.parentElement ?? document.body;

    // ----- What was gained, shown for a moment at the foot of the screen -----
    const toasts = document.createElement('div');
    toasts.id = 'reader-toast';
    root.appendChild(toasts);
    const toast = (text: string, big = false, seconds = 3.2) => {
      const line = document.createElement('div');
      line.textContent = text;
      if (big) line.className = 'big';
      toasts.appendChild(line);
      setTimeout(() => (line.style.opacity = '0'), seconds * 1000);
      setTimeout(() => line.remove(), seconds * 1000 + 700);
    };
    const told = (g: Gained) => {
      if (g.amount > 0) toast(`+${g.amount} · ${g.why}`);
      for (const level of g.levels) {
        toast(`Level ${level} · ${POINTS_PER_LEVEL} points to spend · R`, true, 6);
        world.say(`Level ${level}. The reader has points to spend · R`, 6);
      }
      return g;
    };
    const gain = (amount: number, why: string, key?: string) => told(progress.gain(amount, why, key));
    /** Experience for doing something the first time only. */
    const first = (what: string, why = what) => {
      if (progress.state.done[`first:${what}`]) return null;
      return gain(EXPERIENCE.first, why, `first:${what}`);
    };

    happenings.hear((h) => {
      if (h.kind === 'ate') gain(EXPERIENCE.ate, `Ate ${h.what}`, `ate:${h.what}`);
      else if (h.kind === 'defeated') gain(EXPERIENCE.defeated, `Beat a ${h.what}`, `defeated:${h.what}`);
      else first(h.what);
    });

    // ----- The screen -----
    // (Esc with the mouse captured is eaten by the browser, which lets the mouse go: game.ts would take that for a
    // pause. While the reader is up, that news is kept from game.ts: the reader frees the mouse itself.)
    const keepLockNews = (e: Event) => e.stopImmediatePropagation();
    const screen = createReaderScreen(root, {
      progress,
      stock: (m) => house.builds.stock(m),
      made: (plan) => house.builds.made(plan),
      onBuild: (plan) => house.builds.startAiming(plan.id),
      onClose: () => window.removeEventListener('pointerlockchange', keepLockNews, true),
    });
    const open = (tab?: Tab) => {
      if (screen.isOpen) return;
      window.addEventListener('pointerlockchange', keepLockNews, true);
      if (document.pointerLockElement) document.exitPointerLock();
      progress.markOpened();
      screen.open(tab);
    };
    /** The paper book (book.ts) is open: the reader waits. */
    const bookOpen = () => {
      const book = document.getElementById('book');
      return !!book && !book.classList.contains('hidden');
    };

    // ----- What he has done, found by looking -----
    let looked = 0;
    let playedFor = 0;
    let hinted = false;
    const look = () => {
      for (const [id, why] of HOUSE_STEPS) {
        if (house.done(id) && progress.count('steps', id)) gain(EXPERIENCE.houseStep, why, `house:${id}`);
      }
      for (const plan of Object.keys(PLANS) as PlanId[]) {
        const n = house.builds.made(plan);
        const counted = progress.made(plan);
        // (Never counted down: what was made comes back only once the logs have loaded.)
        if (n <= counted) continue;
        for (let i = counted; i < n; i++) gain(EXPERIENCE.build, `Made a ${PLANS[plan].title.toLowerCase()}`, `build:${plan}`);
        progress.made(plan, n);
      }
      for (const tool of house.tools) if (progress.count('tools', tool)) gain(EXPERIENCE.tool, `Found the ${tool}`, `tool:${tool}`);
      if (world.level.usables.some((u) => u.kind === 'carry' && u.taken)) first('carry', 'Carried a log');
    };

    return {
      update: (step) => {
        const keys = step.input.keysPressed;
        if (screen.isOpen) {
          if (keys.has('Escape') || keys.has(KEY)) screen.close();
          else if (keys.has('Digit1')) screen.show('library');
          else if (keys.has('Digit2')) screen.show('store');
          else if (keys.has('Digit3')) screen.show('search');
          else if (keys.has('ArrowRight')) screen.turn(1);
          else if (keys.has('ArrowLeft')) screen.turn(-1);
        } else if (keys.has(KEY) && step.playing && !bookOpen() && !house.builds.aiming) {
          open();
        }
        if (!step.playing) return;
        looked += step.dt;
        if (looked > 0.5) {
          looked = 0;
          look();
        }
        playedFor += step.dt;
        if (!hinted && playedFor > 8 && !progress.state.opened) {
          hinted = true;
          world.say('Your reader is in your pocket · R', 6);
        }
      },
      holdsControls: () => screen.isOpen,
      api: {
        get isOpen() {
          return screen.isOpen;
        },
        get tab() {
          return screen.tab;
        },
        get state() {
          return progress.state;
        },
        get into() {
          return progress.into;
        },
        open,
        close: () => screen.close(),
        show: (tab: Tab) => screen.show(tab),
        read: (id: string, page?: number) => screen.read(id, page),
        turn: (by: number) => screen.turn(by),
        find: (query: string) => screen.find(query),
        /** The answer to a question, as the search gives it: [{ book, says }]. */
        search: (query: string) => search(query, progress).map((f) => ({ book: f.book.id, says: f.says.replace(/<[^>]+>/g, '') })),
        buy: (id: string) => {
          const no = progress.buy(id);
          return no ?? `bought ${bookById(id)?.title}`;
        },
        /** Experience for `why`; repeats of `key` (or `why`) give less. */
        gain,
        addPoints: (amount: number, why: string) => {
          progress.addPoints(amount, why);
          toast(`+${amount} point${amount === 1 ? '' : 's'} · ${why}`);
        },
        first,
      },
    };
  },
};
