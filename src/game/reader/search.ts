import { CATALOGUE, type CatalogueBook } from './catalogue';
import type { Progress } from './progress';

/**
 * The reader's search: plain words over the catalogue's titles, what each book teaches and its other words.
 * No model: "I want to build a table" finds the books with "table" in them. The reply is a sentence made from
 * the catalogue ("Simple Furniture has the table. 3 points. You have 1."), so it can never promise what is not
 * there. A model may later choose the books and say the sentence more warmly; it must not make up the facts.
 */

/** Words that say nothing about what is wanted. */
const EMPTY = new Set(
  'i me my a an the to of for and or in on at with how do does can could would want wanna need like make making made build building built some something book books is are it its what which where who there please learn teach'.split(' ')
);

/** A word cut to its stem, near enough for "tables"/"table", "shelves"/"shelf". */
const stem = (word: string) => {
  if (word.length < 5) return word.replace(/([^s])s$/, '$1');
  return word.replace(/ves$/, 'f').replace(/ies$/, 'y').replace(/([^s])e?s$/, '$1').replace(/ing$/, '');
};

export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length > 1 && !EMPTY.has(w))
    .map(stem);

export interface Found {
  book: CatalogueBook;
  score: number;
  /** What of the book the words met: a thing it teaches, or its title. */
  matched: string;
  /** The reader's answer about this book, in one or two short sentences. */
  says: string;
}

export function search(query: string, progress: Progress): Found[] {
  const asked = wordsOf(query);
  if (!asked.length) return [];
  const found: Found[] = [];
  for (const book of CATALOGUE) {
    let score = 0;
    let matched = '';
    const meets = (text: string, weight: number) => {
      const have = wordsOf(text);
      const hits = asked.filter((w) => have.some((h) => h === w || (w.length > 3 && h.length > 3 && (h.startsWith(w) || w.startsWith(h)))));
      if (hits.length) {
        score += weight * hits.length;
        return true;
      }
      return false;
    };
    for (const thing of book.teaches) if (meets(thing, 3) && !matched) matched = thing;
    if (meets(book.title, 2) && !matched) matched = book.title;
    for (const w of book.words ?? []) meets(w, 1);
    if (score > 0) found.push({ book, score, matched, says: answer(book, matched, progress) });
  }
  return found.sort((a, b) => b.score - a.score);
}

function answer(book: CatalogueBook, matched: string, progress: Progress): string {
  const s = progress.state;
  const has = matched && matched !== book.title ? `<i>${book.title}</i> has the ${matched}.` : `<i>${book.title}</i>.`;
  if (progress.owns(book.id)) return `${has} It is in your library.`;
  if (book.placeholder) return `${has} Not out yet.`;
  const cost = `${book.price} point${book.price === 1 ? '' : 's'}`;
  if (s.level < book.level) return `${has} ${cost}, from level ${book.level}. You are level ${s.level}.`;
  return `${has} ${cost}. You have ${s.points}.`;
}
