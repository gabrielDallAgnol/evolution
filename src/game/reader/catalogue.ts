import { BOOKS, PLANS, type PlanId } from '../home/builds';

/**
 * Every book the reader knows: those the hero owns and those in its store (docs/reader.md).
 * The answers the reader gives are always chosen from this list, never made up, so that a model put in later
 * (docs/episodes-one-and-two.md, "Asking the reader in words") can only point at what is here.
 *
 * A book with `plans` teaches things that can be made (builds.ts) and is read as the step-by-step building.
 * A book marked `placeholder` is a promise: what it teaches is not in the game yet, and it cannot be bought.
 */
export interface CatalogueBook {
  id: string;
  title: string;
  /** One line, as the store shows it. */
  blurb: string;
  /** What it teaches, in plain words: shown, and searched. */
  teaches: string[];
  /** The things it makes (builds.ts), when it is a book of building. */
  plans?: PlanId[];
  /** Pages of plain text, when it is a book to read and not to build from. */
  pages?: string[];
  /** Points to buy it. */
  price: number;
  /** The level it needs before it can be bought. */
  level: number;
  /** Owned from the start. */
  owned?: boolean;
  /** Not in the game yet: shown in the store, not to be bought. */
  placeholder?: boolean;
  /** More words it should be found by. */
  words?: string[];
}

const plansOf = (id: string): PlanId[] => BOOKS[id]?.plans ?? [];
const titlesOf = (plans: PlanId[]) => plans.map((p) => PLANS[p].title.toLowerCase().replace(/^(a|an|the) /, ''));

export const CATALOGUE: readonly CatalogueBook[] = [
  {
    id: 'yellow_coat',
    title: 'The Little Yellow Coat',
    blurb: 'A picture book for small children. It was already on the reader.',
    teaches: [],
    // (Placeholder text: the book's real pages are to be written with the story, docs/story-and-world.md.)
    pages: [
      'A small someone in a yellow coat\nwent out to see the rain.',
      'The puddles said hello.\nThe wind said go home.\nThe little yellow coat said: not yet.',
      'And when the sun came back,\nsomeone was waiting by the door.',
    ],
    price: 0,
    level: 1,
    owned: true,
    words: ['children', 'story', 'rain'],
  },
  {
    id: 'simple_furniture',
    title: BOOKS.simple_furniture.title,
    blurb: 'Stools, a table, a bench and a shelf, from logs and sticks, with no tools but the axe.',
    plans: plansOf('simple_furniture'),
    teaches: titlesOf(plansOf('simple_furniture')),
    price: 3,
    level: 1,
    words: ['furniture', 'seat', 'sit', 'chair', 'desk', 'shelves', 'wood', 'log'],
  },
  {
    id: 'shelter',
    title: 'Roofs and Shelters',
    blurb: 'A lean-to, shutters, a porch roof. (Placeholder: not in the game yet.)',
    teaches: ['lean-to', 'shutters', 'porch roof'],
    price: 5,
    level: 2,
    placeholder: true,
    words: ['roof', 'rain', 'house', 'window', 'cover'],
  },
  {
    id: 'hearth',
    title: 'Fire and Hearth',
    blurb: 'A stone fire ring, a spit, a drying rack. (Placeholder: not in the game yet.)',
    teaches: ['fire ring', 'spit', 'drying rack'],
    price: 4,
    level: 2,
    placeholder: true,
    words: ['fire', 'cook', 'cooking', 'warm', 'meat', 'smoke'],
  },
  {
    id: 'fences',
    title: 'Fences and Snares',
    blurb: 'A rail fence, a gate, a snare for small game. (Placeholder: not in the game yet.)',
    teaches: ['rail fence', 'gate', 'snare'],
    price: 6,
    level: 3,
    placeholder: true,
    words: ['trap', 'rabbit', 'hunt', 'garden', 'keep out', 'boar'],
  },
  {
    id: 'hand_tools',
    title: 'Hand Tools',
    blurb: 'A mallet, a wooden spade, a stone knife. (Placeholder: not in the game yet.)',
    teaches: ['mallet', 'spade', 'stone knife'],
    price: 6,
    level: 3,
    placeholder: true,
    words: ['tool', 'tools', 'dig', 'cut', 'hammer', 'knife'],
  },
  {
    id: 'rafts',
    title: 'Rafts and Small Boats',
    blurb: 'A log raft and a paddle, for deep water. (Placeholder: not in the game yet.)',
    teaches: ['log raft', 'paddle'],
    price: 10,
    level: 5,
    placeholder: true,
    words: ['boat', 'river', 'water', 'cross', 'swim', 'float'],
  },
];

export const bookById = (id: string): CatalogueBook | undefined => CATALOGUE.find((b) => b.id === id);
