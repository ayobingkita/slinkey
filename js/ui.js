// Tiny DOM helpers. User text only ever goes in as text nodes, never as HTML.
import { toUTC } from './schedule.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== false && c !== null && c !== undefined));
  return el;
}

const PATHS = {
  today: 'M12 3c4.6 0 8 1.4 8 4.4C20 12.3 14.8 21 12 21S4 12.3 4 7.4C4 4.4 7.4 3 12 3Z',
  neck: 'M5 3v18M19 3v18M5 8h14M5 14h14M10 3v18M14 3v18',
  library: 'M4 4v16M9 4v16M14 5l5 14',
  progress: 'M5 20v-6M12 20V9M19 20V4',
  play: 'M8 5.5v13l10-6.5-10-6.5Z',
  stop: 'M7 7h10v10H7Z',
  check: 'M5 12.5l4.5 4.5L19 7',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  back: 'M20 12H5M11 6l-6 6 6 6',
  external: 'M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5',
  link: 'M10 14a4 4 0 0 0 5.6 0l3-3A4 4 0 0 0 13 5.4l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3A4 4 0 0 0 11 18.6l1-1',
  timer: 'M12 8v5l3 2M9 3h6M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  flame: 'M12 3c4 2.5 7 6.5 7 11a7 7 0 0 1-14 0c0-2.5 1.2-4.5 3-6 0 2 .8 3 2.200 3.500C9.800 8.500 10.500 5.500 12 3Z',
  minus: 'M6 12h12',
  cross: 'M7 7l10 10M17 7L7 17',
  plus: 'M12 6v12M6 12h12',
};

export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export const button = (label, { variant = 'ink', iconName, onclick, ...rest } = {}) =>
  h('button', { type: 'button', class: `btn btn-${variant}`, onclick, ...rest }, h('span', {}, label), iconName && icon(iconName));

export const linkButton = (label, href, { variant = 'ink', iconName = 'arrow', ...rest } = {}) =>
  h('a', { class: `btn btn-${variant}`, href, ...rest },
    iconName === 'back' && icon(iconName), h('span', {}, label), iconName && iconName !== 'back' && icon(iconName));

export const extLink = (href, props, ...children) =>
  h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, ...children);

/** Segmented single choice. */
export function segmented(label, options, value, onchange, keyPrefix) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const [optionValue, text] of options) {
    group.append(h('button', {
      type: 'button',
      'aria-pressed': String(optionValue === value),
      'data-key': `${keyPrefix}-${optionValue}`,
      'data-value': optionValue,
      onclick: () => {
        for (const b of group.children) b.setAttribute('aria-pressed', String(b.dataset.value === String(optionValue)));
        onchange(optionValue);
      },
    }, text));
  }
  return group;
}

/** A button that needs a second tap before doing something destructive. */
export function confirmButton(label, confirmLabel, action, { variant = 'line', context, ...rest } = {}) {
  let armed = false;
  let armedAt = 0;
  let timer = null;
  const text = h('span', { 'aria-live': 'polite' }, label);
  const btn = h('button', {
    type: 'button',
    class: `btn btn-${variant}`,
    ...rest,
    onclick: () => {
      if (armed) {
        if (performance.now() - armedAt < 400) return; // a double tap is not a yes
        clearTimeout(timer);
        action();
        return;
      }
      armed = true;
      armedAt = performance.now();
      text.textContent = confirmLabel;
      btn.classList.add('armed');
      timer = setTimeout(() => {
        armed = false;
        text.textContent = label;
        btn.classList.remove('armed');
      }, 4000);
    },
  }, text, context && h('span', { class: 'sr-only' }, ` ${context}`));
  return btn;
}

/** An error shown under a field until it is edited. show() also moves focus there. */
export function fieldError(field, id) {
  const el = h('p', { class: 'error', id });
  const clear = () => {
    el.textContent = '';
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  };
  field.addEventListener('input', clear);
  return {
    el,
    clear,
    show(message) {
      el.textContent = message;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', id);
      field.focus();
    },
  };
}

/** Decorative instrument strings; call pluck() to make them ring. */
export function strings(instrument) {
  return h('div', { class: 'strings', 'aria-hidden': 'true' }, Array.from({ length: instrument === 'bass' ? 4 : 6 }, () => h('i')));
}

export function pluck(el) {
  if (!el) return;
  el.classList.remove('ringing');
  void el.offsetWidth; // restart the animation
  el.classList.add('ringing');
}

const DATE_FORMATS = {
  long: { weekday: 'long' },
  short: { weekday: 'short' },
  day: { day: 'numeric' },
  date: { day: 'numeric', month: 'short' },
  full: { weekday: 'short', day: 'numeric', month: 'short' },
};

export const formatDate = (key, style) => new Intl.DateTimeFormat('en-GB', { ...DATE_FORMATS[style], timeZone: 'UTC' }).format(toUTC(key));

export const capital = (s) => s[0].toUpperCase() + s.slice(1);

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function toast(message) {
  const host = document.getElementById('toast');
  const item = h('p', {}, message);
  host.replaceChildren(item);
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => host.replaceChildren(), 4500);
}

/** One burst of fret dots for finishing a session. */
export function celebrate() {
  if (reducedMotion()) return;
  const layer = h('div', { class: 'burst', 'aria-hidden': 'true' });
  for (let i = 0; i < 18; i += 1) {
    const dot = h('i');
    const angle = (i / 18) * Math.PI * 2;
    const reach = 90 + (i % 3) * 45;
    dot.style.setProperty('--x', `${Math.cos(angle) * reach}px`);
    dot.style.setProperty('--y', `${Math.sin(angle) * reach}px`);
    layer.append(dot);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1000);
}
