/**
 * Makes the sounds of foley.ts away from the game's own thread, and hands each back as it is done (`makeAhead`).
 * The longest take a quarter of a second each on a Mac and seconds on a phone, all at once: made on the game's
 * thread they stopped it that long (docs/playing-on-a-phone.md).
 */
import { FOLEY, versions, type FoleyName } from './foley';

self.onmessage = (e: MessageEvent<{ names: FoleyName[] }>) => {
  for (const name of e.data.names) {
    for (let v = 0; v < versions(name); v++) {
      const from = performance.now();
      const data = FOLEY[name]().done();
      (self as unknown as Worker).postMessage({ name, v, data, ms: Math.round(performance.now() - from) }, [data.buffer]);
    }
  }
  (self as unknown as Worker).postMessage({ done: true });
};
