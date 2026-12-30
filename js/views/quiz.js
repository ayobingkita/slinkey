// One quick-check question: text, a fretboard dot, or a sound, with the reason shown after answering.
import { h, icon, button, toast } from '../ui.js';
import { shuffledOrder, soundGroups } from '../quiz.js';
import { playGroups } from '../jam.js';

const STRING_NAMES = { guitar: ['E', 'A', 'D', 'G', 'B', 'e'], bass: ['E', 'A', 'D', 'G'] };
const SPOKEN = { guitar: ['low E', 'A', 'D', 'G', 'B', 'high E'], bass: ['E', 'A', 'D', 'G'] };

/** Five frets around the dot, highest string on top, as you see it in a tab. */
function fretMap(instrument, { string, fret }) {
  const first = Math.max(1, fret - 2);
  const frets = Array.from({ length: 5 }, (_, i) => first + i);
  const rows = STRING_NAMES[instrument].map((name, s) =>
    h('div', { class: 'fret-row' },
      h('span', { class: 'fret-name' }, name),
      frets.map((f) => h('span', { class: 'fret-cell' }, s === string && f === fret && h('b'))))).reverse();
  return h('div', { class: 'fretmap', translate: 'no', role: 'img', 'aria-label': `Fretboard with a dot on the ${SPOKEN[instrument][string]} string, fret ${fret}` },
    rows,
    h('div', { class: 'fret-row fret-numbers' }, h('span', { class: 'fret-name' }), frets.map((f) => h('span', {}, String(f)))));
}

/**
 * question: from practice.js, where options[0] is right. chosen: index into those options, or undefined.
 * onAnswer(index) is called once. quiet() stops other sounds before the ear sample plays.
 */
export function questionCard(question, { instrument, chosen, onAnswer, quiet, label }) {
  let picked = chosen;
  const feedback = h('p', { class: 'why', 'aria-live': 'polite' });

  const buttons = shuffledOrder(question.options.length).map((index) => {
    const mark = h('span', { class: 'option-mark' });
    const el = h('button', { type: 'button', class: 'option' }, h('span', {}, question.options[index]), mark);
    el.addEventListener('click', () => {
      if (picked !== undefined) return;
      picked = index;
      reveal();
      onAnswer(index);
    });
    return { el, index, mark };
  });

  function reveal() {
    for (const { el, index, mark } of buttons) {
      const state = index === 0 ? 'right' : index === picked ? 'wrong' : 'other';
      el.classList.add(state);
      el.setAttribute('aria-disabled', 'true');
      if (state === 'right') mark.replaceChildren(icon('check'), h('span', { class: 'sr-only' }, 'Correct answer'));
      if (state === 'wrong') mark.replaceChildren(icon('cross'), h('span', { class: 'sr-only' }, 'Your answer'));
    }
    feedback.replaceChildren(h('strong', {}, picked === 0 ? 'Right. ' : 'Not quite. '), question.why);
  }

  const el = h('div', { class: 'question' },
    label && h('p', { class: 'muted' }, label),
    h('p', { class: 'ask' }, question.q),
    question.type === 'fret' && fretMap(instrument, question.fret),
    question.type === 'ear' && button('Play the sound', {
      variant: 'line',
      iconName: 'play',
      onclick: async () => {
        quiet?.();
        if (!(await playGroups(soundGroups(question.sound)))) toast('This browser can’t play sounds. Try another browser.');
      },
    }),
    h('div', { class: 'options', role: 'group', 'aria-label': 'Answers' }, buttons.map((b) => b.el)),
    feedback);

  if (picked !== undefined) reveal();
  return el;
}
