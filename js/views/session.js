// Focus mode: four phases, a lesson video, a metronome, and the finish form.
import { h, icon, button, linkButton, extLink, segmented, strings, pluck, toast, celebrate, capital, newId } from '../ui.js';
import { PHASES, TOTAL_SESSIONS, splitMinutes, checkedMinutes, suggestAdvance } from '../schedule.js';
import { getSession, BLOCKS } from '../course.js';
import { createMetronome, clampBpm } from '../metronome.js';
import { safeUrl, youtubeId } from '../store.js';
import { getPractice } from '../practice.js';
import { recordAnswer, dueReviews } from '../quiz.js';
import { stopGroups } from '../jam.js';
import { questionCard } from './quiz.js';
import { jamPanel } from './jam.js';

const PHASE_NAMES = { warm: 'Warm up', learn: 'Learn', drill: 'Drill', play: 'Use it' };

function phaseTimer(minutes, timers) {
  let id = null;
  const label = h('span', {}, `${minutes} min`);
  const btn = h('button', { type: 'button', class: 'timer', 'aria-label': `Start ${minutes} minute timer` }, icon('timer'), label);
  const reset = () => {
    clearInterval(id);
    id = null;
    label.textContent = `${minutes} min`;
    btn.classList.remove('running');
    btn.setAttribute('aria-label', `Start ${minutes} minute timer`);
  };
  btn.addEventListener('click', () => {
    if (id !== null) return reset();
    timers.forEach((stop) => stop()); // one countdown at a time
    const end = Date.now() + minutes * 60000; // wall clock, so a locked screen does not pause it
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      label.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      if (!left) {
        reset();
        navigator.vibrate?.([120, 80, 120]);
        toast('Time’s up. Tick it off and move on.');
      }
    };
    btn.classList.add('running');
    btn.setAttribute('aria-label', 'Stop timer');
    id = setInterval(tick, 500);
    tick();
  });
  timers.push(reset);
  return btn;
}

/** The player is only downloaded after a tap. stop() puts the thumbnail back, which ends the sound. */
function player(id, title, quiet) {
  const frame = h('div', { class: 'video-frame' });
  const facade = h('button', { type: 'button', class: 'facade', 'aria-label': `Play here: ${title}` },
    h('img', { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', width: '320', height: '180', loading: 'lazy', decoding: 'async', onerror: (e) => e.target.remove() }),
    h('span', { class: 'play-dot' }, icon('play')));
  const stop = () => frame.replaceChildren(facade);
  facade.addEventListener('click', () => {
    quiet(stop);
    frame.replaceChildren(h('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
      title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    }));
  });
  stop();
  return { el: frame, stop };
}

function videoPanel(ctx, instrument, session, quiet) {
  let current = null;
  const stop = () => current?.stop();
  const key = `${instrument}:${session.n}`;
  const host = h('div', { class: 'video' });

  const draw = () => {
    const swapped = ctx.state.swaps[key];
    const url = swapped ?? `https://www.youtube.com/watch?v=${session.video.id}`;
    const id = youtubeId(url);
    const caption = swapped ? `Your link · ${new URL(url).hostname.replace('www.', '')}` : `${session.video.channel} · ${session.video.minutes} min`;
    const title = swapped ? 'Your own lesson for this session' : session.video.title;

    current = id ? player(id, title, () => quiet(stop)) : null;

    const input = h('input', { type: 'text', id: 'swap-url', autocapitalize: 'none', spellcheck: 'false', placeholder: 'https://youtube.com/watch?v=…', autocomplete: 'off', inputmode: 'url' });
    const swapForm = h('form', {
      class: 'swap-form',
      onsubmit: (event) => {
        event.preventDefault();
        const next = safeUrl(input.value);
        if (!next) return toast('That doesn’t look like a web link. Paste one that starts with https://');
        ctx.state.swaps[key] = next;
        ctx.commit();
        draw();
      },
    },
      h('label', { for: 'swap-url' }, 'Link to use for this session'),
      h('div', { class: 'inline' }, input, h('button', { type: 'submit', class: 'btn btn-line' }, 'Use it')),
      swapped && button('Restore original', {
        variant: 'line',
        onclick: () => {
          delete ctx.state.swaps[key];
          ctx.commit();
          draw();
        },
      }));

    host.replaceChildren(
      current ? current.el : '',
      h('p', { class: 'video-title' }, title),
      h('p', { class: 'muted' }, caption),
      h('div', { class: 'actions' },
        extLink(url, { class: 'btn btn-line' }, h('span', {}, id ? 'Open in YouTube' : 'Open lesson'), icon('external'))),
      h('details', {}, h('summary', {}, icon('link'), 'Swap this lesson'), swapForm));
  };
  draw();
  return { el: host, stop };
}

function metronomePanel(ctx, instrument, drill, quiet) {
  const display = h('output', { class: 'bpm', 'aria-live': 'off' });
  const dots = h('div', { class: 'beats', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('i')));
  const art = strings(instrument);
  const metro = createMetronome({
    onBeat: (beat) => {
      [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === beat));
      if (beat === 0) pluck(art);
    },
  });
  const slider = h('input', { type: 'range', min: '40', max: '240', step: '1', 'aria-label': 'Tempo in beats per minute' });
  const toggle = h('button', { type: 'button', class: 'btn btn-accent metro-toggle' }, h('span', {}, 'Start metronome'), icon('play'));
  let touched = false;

  const set = (value, byUser = true) => {
    metro.setBpm(value);
    slider.value = String(metro.bpm);
    display.textContent = String(metro.bpm);
    if (byUser) touched = true;
  };
  const sync = () => {
    toggle.replaceChildren(h('span', {}, metro.running ? 'Stop' : 'Start metronome'), icon(metro.running ? 'stop' : 'play'));
    toggle.setAttribute('aria-pressed', String(metro.running));
  };

  const stop = () => {
    metro.stop();
    [...dots.children].forEach((dot) => dot.classList.remove('on'));
    sync();
  };
  slider.addEventListener('input', () => set(slider.value));
  toggle.addEventListener('click', async () => {
    if (metro.running) {
      stop();
    } else {
      quiet(stop);
      touched = true;
      if (!(await metro.start())) toast('This browser can’t play the metronome.');
    }
    sync();
  });
  set(drill.from, false);

  const step = (delta, label) => h('button', { type: 'button', class: 'step', 'aria-label': `${delta > 0 ? 'Raise' : 'Lower'} tempo by ${Math.abs(delta)}`, onclick: () => set(metro.bpm + delta) }, label);

  const el = h('div', { class: 'metronome' },
    art,
    h('div', { class: 'tempo' }, step(-5, '−5'), step(-1, '−1'), h('div', {}, display, h('span', { class: 'muted' }, 'BPM')), step(1, '+1'), step(5, '+5')),
    slider,
    dots,
    h('div', { class: 'targets' },
      button(`Start at ${drill.from}`, { variant: 'line', onclick: () => set(drill.from) }),
      button(`Target ${drill.to}`, { variant: 'line', onclick: () => set(drill.to) })),
    segmented('Which beats click', [['all', 'Every beat'], ['backbeat', '2 and 4']], 'all', (mode) => metro.setMode(mode), 'metro'),
    toggle);

  return { el, stop, close: () => metro.close(), used: () => (touched ? metro.bpm : null) };
}

export function sessionView(ctx, instrument, n) {
  const session = getSession(instrument, n);
  if (!session) return null;
  const { state, today, commit, go } = ctx;
  const parts = splitMinutes(state.minutes);
  const timers = [];

  const fresh = () => ({ instrument, session: n, date: today, checks: { warm: false, learn: false, drill: false, play: false } });
  const draft = state.draft;
  const checks = draft && draft.instrument === instrument && draft.session === n && draft.date === today ? { ...draft.checks } : fresh().checks;

  const answers = draft && draft.instrument === instrument && draft.session === n && draft.date === today ? { ...draft.answers } : {};
  const practice = getPractice(instrument, n);

  // One sound at a time: whatever starts, everything else stops.
  const sources = new Set([stopGroups]);
  const quiet = (keep) => sources.forEach((stop) => stop !== keep && stop());

  const video = videoPanel(ctx, instrument, session, quiet);
  const metro = metronomePanel(ctx, instrument, session.drill, quiet);
  const jam = jamPanel(instrument, practice.jam, { quiet: () => quiet(jam.stop) });
  const along = player(practice.track.id, practice.track.title, () => quiet(along.stop));
  [video.stop, metro.stop, jam.stop, along.stop].forEach((stop) => sources.add(stop));

  const saveDraft = () => {
    state.draft = { ...fresh(), checks: { ...checks }, answers: { ...answers } };
    commit();
  };

  // Missed questions from other sessions come back during the warm-up.
  const comebacks = dueReviews(state.review, instrument, n).map((r) =>
    questionCard(getPractice(instrument, r.session).quiz[r.q], {
      instrument,
      label: `Coming back from session ${r.session}: ${getSession(instrument, r.session).title}`,
      quiet: () => quiet(stopGroups),
      onAnswer: (choice) => {
        state.review = recordAnswer(state.review, instrument, r.session, r.q, choice === 0);
        commit();
      },
    }));

  const quickCheck = practice.quiz.map((question, q) =>
    questionCard(question, {
      instrument,
      chosen: answers[q],
      quiet: () => quiet(stopGroups),
      onAnswer: (choice) => {
        answers[q] = choice;
        state.review = recordAnswer(state.review, instrument, n, q, choice === 0);
        saveDraft();
      },
    }));

  const bar = h('div', { class: 'phase-bar', role: 'progressbar', 'aria-label': 'Session progress', 'aria-valuemin': '0', 'aria-valuemax': '4' }, PHASES.map(() => h('i')));
  const finishBtn = h('button', { type: 'submit', class: 'btn btn-accent' }, h('span', {}, 'Finish session'), icon('check'));
  const finishHint = h('p', { class: 'muted' });
  const advanceHost = h('div', {});
  let rating = null;
  let advance = null; // null until the player chooses

  const refresh = () => {
    const count = PHASES.filter((p) => checks[p]).length;
    [...bar.children].forEach((seg, i) => seg.classList.toggle('on', checks[PHASES[i]]));
    bar.setAttribute('aria-valuenow', String(count));
    bar.setAttribute('aria-valuetext', `${count} of 4 parts done`);
    finishBtn.disabled = count === 0;
    finishHint.textContent = count === 0 ? 'Tick at least one part to save this session.' : `${checkedMinutes(checks, parts)} minutes will be saved.`;
    const value = advance ?? suggestAdvance(checks, rating);
    advanceHost.replaceChildren(segmented('Next time', [['yes', n < TOTAL_SESSIONS ? 'Move on' : 'Mark done'], ['no', 'Repeat this one']], value ? 'yes' : 'no', (v) => {
      advance = v === 'yes';
    }, 'advance'));
  };

  const phase = (key, ...body) => {
    const check = h('button', { type: 'button', class: 'check', 'aria-pressed': String(checks[key]), 'data-key': `check-${key}` }, h('span', { class: 'box' }, icon('check')), h('span', {}, 'Done'));
    const section = h('section', { class: `phase${checks[key] ? ' done' : ''}` },
      h('header', {}, h('h2', {}, PHASE_NAMES[key]), phaseTimer(parts[key], timers)),
      body,
      check);
    check.addEventListener('click', () => {
      checks[key] = !checks[key];
      check.setAttribute('aria-pressed', String(checks[key]));
      section.classList.toggle('done', checks[key]);
      saveDraft();
      refresh();
      if (checks[key]) navigator.vibrate?.(15);
    });
    return section;
  };

  const bpmInput = h('input', { type: 'number', id: 'best-bpm', min: '40', max: '240', inputmode: 'numeric', placeholder: `Target ${session.drill.to}` });
  const note = h('textarea', { id: 'note', rows: '3', maxlength: '500', placeholder: 'What clicked? What still buzzes?' });

  const finish = h('form', {
    class: 'finish',
    onsubmit: (event) => {
      event.preventDefault();
      const minutes = checkedMinutes(checks, parts);
      if (!PHASES.some((p) => checks[p])) return;
      const counted = advance ?? suggestAdvance(checks, rating);
      const bpm = bpmInput.value ? clampBpm(bpmInput.value) : metro.used();
      const given = Object.values(answers);
      const quiz = given.length ? { right: given.filter((a) => a === 0).length, total: given.length } : null;
      state.log.push({ id: newId(), date: ctx.now(), instrument, session: n, minutes, rating, counted, bpm, note: note.value.trim(), quiz });
      state.draft = null;
      if (bpm) state.bpm[instrument] = bpm;
      commit();
      celebrate();
      toast(counted ? `Session ${n} done. Nice work.` : `Practice saved. Session ${n} is still next.`);
      go('#today');
    },
  },
    h('h2', {}, 'Wrap up'),
    h('p', { id: 'rate-label' }, 'How did it feel?'),
    segmented('How did it feel', [['easy', 'Easy'], ['right', 'Just right'], ['hard', 'Hard']], null, (v) => {
      rating = v;
      refresh();
    }, 'rating'),
    h('p', {}, 'Next time'),
    advanceHost,
    h('label', { for: 'best-bpm' }, 'Best clean tempo (BPM)'),
    bpmInput,
    h('label', { for: 'note' }, 'Note to yourself'),
    note,
    finishHint,
    finishBtn);

  const el = h('div', { class: 'page session' },
    h('header', { class: 'session-head' },
      linkButton('Back', '#today', { variant: 'line', iconName: 'back' }),
      bar),
    h('h1', {}, session.title),
    h('p', { class: 'meta' }, `${capital(instrument)} · Session ${n} of ${TOTAL_SESSIONS} · ${BLOCKS[session.block].name}${session.checkpoint ? ' · Checkpoint' : ''}`),
    h('p', { class: 'goal' }, session.goal),
    h('div', { class: 'phases' },
      phase('warm', h('p', {}, session.warm), comebacks),
      phase('learn', video.el, h('p', {}, h('strong', {}, 'Watch for: '), session.learn), h('h3', {}, 'Quick check'), quickCheck),
      phase('drill', h('h3', {}, session.drill.name), h('p', {}, session.drill.how), metro.el),
      phase('play',
        h('h3', {}, 'The situation'),
        h('p', { class: 'scene' }, practice.scene),
        h('h3', {}, 'Jam with the band'),
        jam.el,
        h('h3', {}, 'Play along'),
        along.el,
        h('p', { class: 'video-title' }, practice.track.title),
        h('p', { class: 'muted' }, practice.track.channel),
        h('div', { class: 'actions' }, extLink(`https://www.youtube.com/watch?v=${practice.track.id}`, { class: 'btn btn-line' }, h('span', {}, 'Open in YouTube'), icon('external'))),
        h('h3', {}, 'On your own'),
        h('p', {}, session.play))),
    finish);

  refresh();

  // Keep the screen awake while practising, where the browser allows it.
  let lock = null;
  let closed = false;
  const keepAwake = async () => {
    try {
      if (document.visibilityState !== 'visible') return;
      lock = await navigator.wakeLock?.request('screen');
      if (closed) lock?.release();
    } catch { /* low battery or unsupported: not essential */ }
  };
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake);

  return {
    el,
    title: session.title,
    cleanup() {
      closed = true;
      document.removeEventListener('visibilitychange', keepAwake);
      lock?.release().catch(() => {});
      timers.forEach((stop) => stop());
      metro.close();
      jam.close();
      stopGroups();
    },
  };
}
