import { drawing, NAMES } from '../home/book';
import { needsOf, PLANS, type PlanDef, type PlanId } from '../home/builds';
import type { Material } from '../world/level';
import { bookById, CATALOGUE, type CatalogueBook } from './catalogue';
import type { Progress } from './progress';
import { search } from './search';

/**
 * The reader's screen: an e-ink reader held up in front of the view (docs/reader.md). Library, Store, Search,
 * and a book read page by page. Plain HTML over the game: black on a paper-grey screen, no colour, no
 * movement but the flash of an e-ink page being redrawn.
 */

export type Tab = 'library' | 'store' | 'search' | 'read';

export interface ReaderScreenOptions {
  progress: Progress;
  stock: (material: Material) => number;
  made: (plan: PlanId) => number;
  /** "Mark a place for it": the reader closes and the hero chooses where the thing goes. */
  onBuild: (plan: PlanDef) => void;
  onClose: () => void;
}

export interface ReaderScreen {
  readonly isOpen: boolean;
  readonly tab: Tab;
  open: (tab?: Tab) => void;
  close: () => void;
  show: (tab: Tab) => void;
  read: (bookId: string, page?: number) => void;
  turn: (by: number) => void;
  find: (query: string) => void;
  /** Draw again (the numbers changed). */
  refresh: () => void;
  element: HTMLElement;
}

const STYLE = `
#reader { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 40;
  background: rgba(10, 12, 10, 0.42); font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif; }
#reader.hidden { display: none; }
#reader .device { height: min(90vh, 980px); aspect-ratio: 0.74; max-width: 94vw; box-sizing: border-box;
  padding: 22px 22px 48px; border-radius: 26px; background: linear-gradient(160deg, #3a3a3d, #252527 55%, #1d1d1f);
  box-shadow: 0 18px 50px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -2px 4px rgba(0,0,0,0.5);
  position: relative; }
#reader .device::after { /* the hairline crack in one corner of the glass */
  content: ''; position: absolute; right: 4.2%; top: 3.6%; width: 46px; height: 30px; pointer-events: none;
  background: linear-gradient(32deg, transparent 48%, rgba(255,255,255,0.35) 49%, transparent 51%) ,
              linear-gradient(68deg, transparent 60%, rgba(255,255,255,0.22) 61%, transparent 62.5%); }
#reader .screen { height: 100%; box-sizing: border-box; padding: 4.5% 6% 3%; display: flex; flex-direction: column;
  background: #e3e1d9; color: #1a1a1a; border-radius: 3px; overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(0,0,0,0.25), inset 0 2px 6px rgba(0,0,0,0.18);
  background-image: radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px); background-size: 3px 3px; }
#reader .screen.flash { filter: invert(1); }
#reader header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px;
  border-bottom: 1.5px solid #1a1a1a; padding-bottom: 8px; font-size: 15px; }
#reader nav { display: flex; gap: 4px; }
#reader nav button { font: inherit; font-size: 16px; background: none; border: 0; padding: 2px 8px; color: #1a1a1a; cursor: pointer; }
#reader nav button.on { background: #1a1a1a; color: #e3e1d9; }
#reader .status { font-size: 13px; letter-spacing: 0.02em; text-align: right; white-space: nowrap; margin-left: auto; }
#reader .bar { display: inline-block; width: 56px; height: 7px; border: 1px solid #1a1a1a; vertical-align: middle; margin: 0 6px; }
#reader .bar i { display: block; height: 100%; background: #1a1a1a; }
#reader main { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 2px 6px; scrollbar-width: thin; }
#reader main.reading { overflow: hidden; }
#reader footer { border-top: 1px solid #1a1a1a; padding-top: 6px; font-size: 12px; display: flex; justify-content: space-between; }
#reader footer button.close { font-size: 12px; padding: 2px 10px; }
#reader h2 { font-weight: normal; font-size: 26px; margin: 4px 0 2px; }
#reader h3 { font-weight: normal; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; margin: 0 0 10px; }
#reader .row { display: grid; grid-template-columns: 44px 1fr auto; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px dotted #6b6b6b; }
#reader .row .spine { width: 36px; height: 50px; border: 1.5px solid #1a1a1a; display: flex; align-items: center; justify-content: center;
  font-size: 20px; box-shadow: 3px 3px 0 #1a1a1a; background: #e3e1d9; }
#reader .row.locked { color: #6b6b6b; }
#reader .row.locked .spine { border-color: #6b6b6b; box-shadow: 3px 3px 0 #9a9a9a; }
#reader .title { font-size: 19px; }
#reader .blurb { font-size: 13.5px; line-height: 1.35; margin-top: 2px; }
#reader .teaches { font-size: 12.5px; font-style: italic; margin-top: 3px; }
#reader .why { font-size: 12.5px; margin-top: 4px; }
#reader button.act { font: inherit; font-size: 14px; border: 1.5px solid #1a1a1a; background: #e3e1d9; color: #1a1a1a;
  padding: 6px 12px; cursor: pointer; white-space: nowrap; border-radius: 2px; }
#reader button.act:hover:not(:disabled) { background: #1a1a1a; color: #e3e1d9; }
#reader button.act:disabled { border-color: #8a8a8a; color: #8a8a8a; cursor: default; }
#reader .empty { font-style: italic; padding: 20px 0; }
#reader form { display: flex; gap: 8px; margin-bottom: 8px; }
#reader input { flex: 1; font: inherit; font-size: 17px; background: transparent; border: 0; border-bottom: 1.5px solid #1a1a1a;
  padding: 6px 2px; color: #1a1a1a; outline: none; }
#reader .says { font-size: 15px; line-height: 1.4; margin: 6px 0 2px; }
#reader .page { display: flex; flex-direction: column; gap: 8px; height: 100%; }
#reader .page .running { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; display: flex; justify-content: space-between; }
#reader .page .about { font-size: 14px; line-height: 1.4; font-style: italic; margin: 0; }
#reader .page .pic { flex: none; display: flex; justify-content: center; filter: grayscale(1) contrast(1.35); }
#reader .page .pic svg { max-width: 100%; max-height: 130px; height: auto; width: auto; }
#reader .page dl { margin: 0; font-size: 14px; display: grid; grid-template-columns: 1fr auto; gap: 2px 18px; }
#reader .page dt { grid-column: 1 / -1; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; margin-top: 4px; }
#reader .page dd { margin: 0; display: contents; }
#reader .page dd.short span:last-child { text-decoration: underline; }
#reader .page .steps { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; }
#reader .page ol { margin: 0; padding-left: 22px; font-size: 13px; line-height: 1.36; }
#reader .page .prose { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center;
  font-size: 22px; line-height: 1.6; white-space: pre-line; padding: 0 6%; }
#reader .page .foot { flex: none; display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 8px; border-top: 1px dotted #6b6b6b; font-size: 13px; }
#reader .page h2 { margin: 0; }
#reader-toast { position: absolute; left: 22px; bottom: 74px; z-index: 30; pointer-events: none; display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
  font-family: 'Iowan Old Style', Palatino, Georgia, serif; }
#reader-toast div { background: rgba(227, 225, 217, 0.94); color: #1a1a1a; border: 1.5px solid #1a1a1a; padding: 5px 11px; font-size: 15px;
  transition: opacity 0.6s; box-shadow: 3px 3px 0 rgba(0,0,0,0.5); }
#reader-toast div.big { font-size: 18px; padding: 8px 14px; }
`;

const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

export function createReaderScreen(root: HTMLElement, options: ReaderScreenOptions): ReaderScreen {
  const style = document.getElementById('reader-style') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'reader-style' }));
  style.textContent = STYLE;
  const { progress } = options;

  const element = document.createElement('div');
  element.id = 'reader';
  element.className = 'hidden';
  element.innerHTML = `<div class="device"><div class="screen"><header></header><main></main><footer></footer></div></div>`;
  root.appendChild(element);
  const screen = element.querySelector('.screen') as HTMLElement;
  const header = element.querySelector('header') as HTMLElement;
  const main = element.querySelector('main') as HTMLElement;
  const footer = element.querySelector('footer') as HTMLElement;

  let isOpen = false;
  let tab: Tab = 'library';
  let reading = '';
  let page = 0;
  let query = '';
  let note = '';

  /** An e-ink screen goes black for a moment as it draws a new page. */
  const flash = () => {
    screen.classList.add('flash');
    setTimeout(() => screen.classList.remove('flash'), 90);
  };

  const status = () => {
    const s = progress.state;
    const { have, want } = progress.into;
    return `Level ${s.level}<span class="bar" title="${have} of ${want}"><i style="width:${Math.min(100, (100 * have) / want).toFixed(1)}%"></i></span>${have} / ${want} · <b>${s.points}</b> point${s.points === 1 ? '' : 's'}`;
  };

  const teaches = (b: CatalogueBook) => (b.teaches.length ? `<div class="teaches">Makes: ${b.teaches.join(', ')}</div>` : '');
  const spine = (b: CatalogueBook) => `<div class="spine">${b.title[0]}</div>`;

  const storeButton = (b: CatalogueBook) => {
    if (progress.owns(b.id)) return `<button class="act" data-read="${b.id}">Read</button>`;
    const no = progress.cannotBuy(b.id);
    return `<button class="act" data-buy="${b.id}" ${no ? 'disabled' : ''}>${b.placeholder ? 'Soon' : `Buy · ${b.price} pt${b.price === 1 ? '' : 's'}`}</button>`;
  };

  const library = () => {
    const owned = CATALOGUE.filter((b) => progress.owns(b.id));
    return `<h3>Your books</h3>${owned
      .map((b) => `<div class="row">${spine(b)}<div><div class="title">${b.title}</div><div class="blurb">${b.blurb}</div>${teaches(b)}</div><button class="act" data-read="${b.id}">Read</button></div>`)
      .join('')}${owned.length < 2 ? '<div class="empty">More books are in the Store, bought with the points that come with each level.</div>' : ''}`;
  };

  const store = () => {
    const shown = CATALOGUE.filter((b) => !progress.owns(b.id)).sort((a, b) => Number(!!a.placeholder) - Number(!!b.placeholder) || a.level - b.level || a.price - b.price);
    if (!shown.length) return '<h3>Store</h3><div class="empty">You have every book there is, for now.</div>';
    return `<h3>Store</h3>${note ? `<div class="says">${note}</div>` : ''}${shown
      .map((b) => {
        const no = progress.cannotBuy(b.id);
        return `<div class="row ${no ? 'locked' : ''}">${spine(b)}<div><div class="title">${b.title}</div><div class="blurb">${b.blurb}</div>${teaches(b)}<div class="why">${b.placeholder ? '' : `${b.price} points · level ${b.level}`}${no && !b.placeholder ? ` · ${no}` : ''}</div></div>${storeButton(b)}</div>`;
      })
      .join('')}`;
  };

  const searching = () => {
    const found = query ? search(query, progress) : [];
    const results = !query
      ? '<div class="empty">Type what you want to make or learn, such as “a table” or “something to sit on”.</div>'
      : found.length
        ? found.map((f) => `<div class="row">${spine(f.book)}<div><div class="says">${f.says}</div>${teaches(f.book)}</div>${storeButton(f.book)}</div>`).join('')
        : `<div class="empty">No book has “${escape(query)}” in it.</div>`;
    return `<h3>Search</h3><form><input type="text" placeholder="I want to build…" value="${escape(query)}" autocomplete="off" spellcheck="false"><button class="act" type="submit">Find</button></form>${note ? `<div class="says">${note}</div>` : ''}${results}`;
  };

  const plan = (book: CatalogueBook, id: PlanId, at: number, of: number) => {
    const p = PLANS[id];
    const needs = needsOf(p);
    let enough = true;
    const parts = (Object.keys(needs) as Material[])
      .map((m) => {
        const need = needs[m]!;
        const have = Math.min(options.stock(m), need);
        if (have < need) enough = false;
        return `<dd class="${have < need ? 'short' : ''}"><span>${need} ${NAMES[m][need > 1 ? 1 : 0]}</span><span>${have} of ${need} to hand</span></dd>`;
      })
      .join('');
    const made = options.made(id);
    const steps = p.howTo ?? p.parts.map((part) => part.say);
    const make = p.wall ? '<button class="act" disabled>Hung on a wall: not yet</button>' : `<button class="act" data-build="${id}">${enough ? 'Make it here' : 'Mark a place for it'}</button>`;
    return `<div class="page">
      <div class="running"><span>${book.title}</span><span>${at + 1} of ${of}</span></div>
      <h2>${p.title}</h2>
      <p class="about">${p.about}</p>
      <div class="pic">${drawing(p, 300, 170)}</div>
      <dl><dt>Of wood</dt>${parts}</dl>
      <dl><dt>How it is made${made ? ` · made ${made === 1 ? 'once' : `${made} times`}` : ''}</dt></dl>
      <div class="steps"><ol>${steps.map((s) => `<li>${s.replace(/^[\d–]+\.\s*/, '')}</li>`).join('')}</ol></div>
      <div class="foot"><button class="act" data-turn="-1" ${at === 0 ? 'disabled' : ''}>‹</button>${make}<button class="act" data-turn="1" ${at >= of - 1 ? 'disabled' : ''}>›</button></div>
    </div>`;
  };

  const reader = () => {
    const book = bookById(reading);
    if (!book) return library();
    const count = book.plans?.length ?? book.pages?.length ?? 1;
    page = Math.min(Math.max(0, page), count - 1);
    if (book.plans) return plan(book, book.plans[page], page, count);
    return `<div class="page"><div class="running"><span>${book.title}</span><span>${ROMAN[page + 1] ?? page + 1}</span></div>
      <div class="prose">${book.pages?.[page] ?? ''}</div>
      <div class="foot"><button class="act" data-turn="-1" ${page === 0 ? 'disabled' : ''}>‹</button><button class="act" data-tab="library">Library</button><button class="act" data-turn="1" ${page >= count - 1 ? 'disabled' : ''}>›</button></div></div>`;
  };

  const render = () => {
    const tabs: Array<[Tab, string]> = [
      ['library', 'Library'],
      ['store', 'Store'],
      ['search', 'Search'],
    ];
    header.innerHTML = `<nav>${tabs.map(([t, name]) => `<button data-tab="${t}" class="${tab === t || (tab === 'read' && t === 'library') ? 'on' : ''}">${name}</button>`).join('')}</nav><span class="status">${status()}</span>`;
    main.innerHTML = tab === 'library' ? library() : tab === 'store' ? store() : tab === 'search' ? searching() : reader();
    main.classList.toggle('reading', tab === 'read');
    footer.innerHTML = `<span>${tab === 'read' ? '← → page · ' : ''}1 Library · 2 Store · 3 Search</span><button class="act close" data-close="1">Close · R</button>`;
    const input = main.querySelector('input');
    if (input && tab === 'search') {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  };

  const show = (next: Tab) => {
    if (next !== tab) flash();
    tab = next;
    note = '';
    render();
  };
  const read = (id: string, at = 0) => {
    if (!progress.owns(id)) return;
    if (reading !== id) page = 0;
    reading = id;
    if (at) page = at;
    tab = 'read';
    flash();
    render();
  };
  const turn = (by: number) => {
    if (tab !== 'read') return;
    const before = page;
    page += by;
    render();
    if (page !== before) flash();
  };
  const find = (q: string) => {
    query = q.trim();
    tab = 'search';
    note = '';
    render();
  };

  // The page's own keys go nowhere else while the reader is up: typing "wasd" in the search must not walk him.
  element.addEventListener('keydown', (e) => {
    const typing = (e.target as HTMLElement).tagName === 'INPUT';
    if (typing) {
      e.stopPropagation();
      if (e.code === 'Escape') close();
    }
  });
  element.addEventListener('submit', (e) => {
    e.preventDefault();
    find((main.querySelector('input') as HTMLInputElement).value);
  });
  for (const type of ['click', 'mousedown', 'mouseup', 'wheel'] as const) element.addEventListener(type, (e) => e.stopPropagation());
  element.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest('button');
    // A tap outside the device closes it (on a touch screen there is no R or Esc).
    if (!button && e.target === element) {
      close();
      return;
    }
    if (!button) return;
    const d = button.dataset;
    if (d.close) {
      close();
      return;
    }
    if (d.tab) show(d.tab as Tab);
    else if (d.read) read(d.read);
    else if (d.turn) turn(Number(d.turn));
    else if (d.buy) {
      const no = progress.buy(d.buy);
      note = no ?? `<i>${bookById(d.buy)!.title}</i> is in your library now.`;
      flash();
      render();
    } else if (d.build) {
      const p = PLANS[d.build as PlanId];
      close();
      options.onBuild(p);
    }
  });

  const open = (at: Tab = tab === 'read' ? 'read' : 'library') => {
    isOpen = true;
    tab = at;
    note = '';
    element.classList.remove('hidden');
    flash();
    render();
  };
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    element.classList.add('hidden');
    (document.activeElement as HTMLElement | null)?.blur?.();
    options.onClose();
  };

  return {
    get isOpen() {
      return isOpen;
    },
    get tab() {
      return tab;
    },
    open,
    close,
    show,
    read,
    turn,
    find,
    refresh: () => {
      if (!isOpen) return;
      // (Not while he is typing a search: only the numbers at the top.)
      if (document.activeElement?.tagName === 'INPUT' && element.contains(document.activeElement)) header.querySelector('.status')!.innerHTML = status();
      else render();
    },
    element,
  };
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
