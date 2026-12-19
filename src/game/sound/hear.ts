import type { HeroAudio } from './audio';

/**
 * `?hear`: the name of each sound on screen as it is played, newest on top, so that "that one" can be
 * said by name. The names are those of the sound lab (`?sounds`).
 */
export function named(audio: HeroAudio, host: HTMLElement): HeroAudio {
  const list = document.createElement('div');
  list.id = 'heard';
  list.style.cssText = 'position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:30;font:15px/1.5 ui-monospace,Menlo,monospace;color:#fff;text-align:right;text-shadow:0 1px 3px #000;pointer-events:none';
  host.appendChild(list);
  const start = performance.now();
  const silent = new Set(['weather', 'unlock', 'toggleMute', 'useContext', 'constructor']);
  const show = (value: unknown) => (typeof value === 'number' ? value.toFixed(2) : String(value));
  return new Proxy(audio, {
    get(target, key) {
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      if (typeof key !== 'string' || silent.has(key)) return value.bind(target);
      return (...args: unknown[]) => {
        // (Too far off to be heard.)
        if (/^(slime|rabbit|boar|bird|lap|munch)/.test(key) && typeof args[0] === 'number' && args[0] < 0.02) return (value as (...a: unknown[]) => unknown).apply(target, args);
        const line = document.createElement('div');
        line.textContent = `${((performance.now() - start) / 1000).toFixed(1)}s  ${key}(${args.map(show).join(', ')})`;
        list.prepend(line);
        while (list.children.length > 14) list.lastChild!.remove();
        [...list.children].forEach((c, i) => ((c as HTMLElement).style.opacity = String(1 - i * 0.06)));
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}
