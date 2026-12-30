// Focus mode: four phases, a lesson video, a metronome, and the finish form.
import { h, icon, button, linkButton, extLink, segmented, strings, pluck, toast, celebrate, capital, newId, fieldError } from '../ui.js';
import { PHASES, sessionsIn, splitMinutes, checkedMinutes, suggestAdvance, played, replays } from '../schedule.js';
import { getSession, blocksFor } from '../course.js';
import { createMetronome, clampBpm } from '../metronome.js';
import { safeUrl, youtubeId } from '../store.js';
import { getPractice } from '../practice.js';
import { recordAnswer, dueReviews } from '../quiz.js';
import { stopGroups } from '../jam.js';
import { questionCard } from './quiz.js';
import { jamPanel } from './jam.js';
import { chordGrid, tuningHelper, sketchButton } from './chord.js';
import { tabPlayer, sourceNote, TAB_KEY } from './groove.js';

const PHASE_NAMES = { warm: 'Warm up', learn: 'Learn', drill: 'Drill', play: 'Use it' };

function phaseTimer(minutes, timers) {
  let id = null;
  const label = h('span', {}, `${minutes}\u00a0min`);
  const btn = h('button', { type: 'button', class: 'timer', 'aria-label': `Start ${minutes} minute timer` }, icon('timer'), label);
  const reset = () => {
    clearInterval(id);
    id = null;
    label.textContent = `${minutes}\u00a0min`;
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
    const video = h('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
      title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    frame.replaceChildren(video);
    video.focus();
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
    const caption = swapped ? `Your link · ${new URL(url).hostname.replace('www.', '')}` : `${session.video.channel} · ${session.video.minutes}\u00a0min`;
    const title = swapped ? 'Your own lesson for this session' : session.video.title;

    current = id ? player(id, title, () => quiet(stop)) : null;

    const input = h('input', { type: 'text', id: 'swap-url', name: 'lesson-url', autocapitalize: 'none', spellcheck: 'false', placeholder: 'https://youtube.com/watch?v=…', autocomplete: 'off', inputmode: 'url' });
    const error = fieldError(input, 'swap-error');
    const redraw = () => {
      draw();
      host.querySelector('summary').focus();
    };
    const swapForm = h('form', {
      class: 'swap-form',
      onsubmit: (event) => {
        event.preventDefault();
        const next = safeUrl(input.value);
        if (!next) return error.show('That doesn’t look like a web link. Paste one that starts with https://');
        ctx.state.swaps[key] = next;
        ctx.commit();
        redraw();
      },
    },
      h('label', { for: 'swap-url' }, 'Link to use for this session'),
      h('div', { class: 'inline' }, input, h('button', { type: 'submit', class: 'btn btn-line' }, 'Save link')),
      error.el,
      swapped && button('Restore original', {
        variant: 'line',
        onclick: () => {
          delete ctx.state.swaps[key];
          ctx.commit();
          redraw();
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
  const slider = h('input', { type: 'range', name: 'tempo', autocomplete: 'off', min: '40', max: '240', step: '1', 'aria-label': 'Tempo in beats per minute' });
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
      if (!(await metro.start())) toast('This browser can’t play the metronome. Try another browser.');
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
  const grooves = instrument === 'grooves';
  const total = sessionsIn(instrument);
  const parts = splitMinutes(grooves ? 20 : state.minutes); // a groove a day is one short sitting
  const timers = [];

  const fresh = () => ({ instrument, session: n, date: today, checks: { warm: false, learn: false, drill: false, play: false } });
  const draft = state.draft;
  const saved = draft && draft.instrument === instrument && draft.session === n && draft.date === today ? draft : null;
  const checks = saved ? { ...saved.checks } : fresh().checks;
  const answers = saved ? { ...saved.answers } : {};
  let rating = saved?.rating ?? null;
  let advance = saved?.advance ?? null; // null until the player chooses
  const practice = getPractice(instrument, n);

  // One sound at a time: whatever starts, everything else stops.
  const sources = new Set([stopGroups]);
  const quiet = (keep) => sources.forEach((stop) => stop !== keep && stop());

  const video = videoPanel(ctx, instrument, session, quiet);
  const metro = metronomePanel(ctx, instrument, session.drill, quiet);
  const jam = jamPanel(instrument, practice.jam, { quiet: () => quiet(jam.stop) });
  // Chord sessions have no play-along video: the band and the sketchpad do that job.
  const along = practice.track && player(practice.track.id, practice.track.title, () => quiet(along.stop));
  [video.stop, metro.stop, jam.stop, along?.stop].forEach((stop) => stop && sources.add(stop));

  const players = [];
  const tab = (of, bars, name, targets = false, groovePractice = getPractice(instrument, of.n)) => {
    const made = tabPlayer({ session: of, jam: groovePractice.jam, bars, name, targets, quiet });
    players.push(made);
    sources.add(made.stop);
    return made.el;
  };
  const drillTab = grooves && tab(session, session.full, 'the full groove', true);
  const drillPlayer = grooves && players.at(-1);
  const back = grooves ? replays(state.log, today, n).map((r) => getSession(instrument, r)) : [];
  const chords = instrument === 'chords';

  const saveDraft = () => {
    state.draft = { ...fresh(), checks: { ...checks }, answers: { ...answers }, note: note.value, tempo: bpmInput.value, rating, advance };
    commit();
  };

  // Missed questions from other sessions come back during the warm-up.
  const comebacks = dueReviews(state.review, instrument, n).map((r) =>
    questionCard(getPractice(instrument, r.session).quiz[r.q], {
      instrument: played(instrument),
      label: `Coming back from session ${r.session}: ${getSession(instrument, r.session).title}`,
      quiet: () => quiet(stopGroups),
      onAnswer: (choice) => {
        state.review = recordAnswer(state.review, instrument, r.session, r.q, choice === 0);
        commit();
      },
    }));

  const quickCheck = practice.quiz.map((question, q) =>
    questionCard(question, {
      instrument: played(instrument),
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
  const finishHint = h('p', { class: 'muted', id: 'finish-hint' });
  const advanceHost = h('div', {});

  const refresh = () => {
    const count = PHASES.filter((p) => checks[p]).length;
    [...bar.children].forEach((seg, i) => seg.classList.toggle('on', checks[PHASES[i]]));
    bar.setAttribute('aria-valuenow', String(count));
    bar.setAttribute('aria-valuetext', `${count} of 4 parts done`);
    finishHint.className = 'muted';
    finishHint.textContent = count === 0 ? 'Tick at least one part to save this session.' : `${checkedMinutes(checks, parts)}\u00a0minutes will be saved.`;
    const value = advance ?? suggestAdvance(checks, rating);
    advanceHost.replaceChildren(segmented('Next time', [['yes', n < total ? 'Move on' : 'Mark done'], ['no', 'Repeat this one']], value ? 'yes' : 'no', (v) => {
      advance = v === 'yes';
      saveDraft();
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

  const bpmInput = h('input', { type: 'number', id: 'best-bpm', name: 'best-bpm', 'data-key': 'best-bpm', autocomplete: 'off', min: '40', max: '240', inputmode: 'numeric', placeholder: `e.g. ${session.drill.to}…` });
  const note = h('textarea', { id: 'note', name: 'note', 'data-key': 'note', autocomplete: 'off', rows: '3', maxlength: '500', placeholder: 'e.g. Chorus clicked, B string still buzzes…' });
  bpmInput.value = saved?.tempo ?? '';
  note.value = saved?.note ?? '';
  bpmInput.addEventListener('input', saveDraft);
  note.addEventListener('input', saveDraft);

  const finish = h('form', {
    class: 'finish',
    onsubmit: (event) => {
      event.preventDefault();
      const minutes = checkedMinutes(checks, parts);
      if (!PHASES.some((p) => checks[p])) {
        const first = el.querySelector('.check');
        finishHint.className = 'error';
        first.setAttribute('aria-describedby', finishHint.id);
        first.focus();
        return;
      }
      const counted = advance ?? suggestAdvance(checks, rating);
      const bpm = bpmInput.value ? clampBpm(bpmInput.value) : drillPlayer ? drillPlayer.used() : metro.used();
      const given = Object.values(answers);
      const quiz = given.length ? { right: given.filter((a) => a === 0).length, total: given.length } : null;
      state.log.push({ id: newId(), date: ctx.now(), instrument, session: n, minutes, rating, counted, bpm, note: note.value.trim(), quiz });
      state.draft = null;
      if (bpm) state.bpm[instrument] = bpm;
      commit();
      celebrate();
      const unit = grooves ? 'Groove' : 'Session';
      toast(counted ? `${unit} ${n} done. Nice work.` : `Practice saved. ${unit} ${n} is still next.`);
      go('#today');
    },
  },
    h('h2', {}, 'Wrap up'),
    h('p', { id: 'rate-label' }, 'How did it feel?'),
    segmented('How did it feel', [['easy', 'Easy'], ['right', 'Just right'], ['hard', 'Hard']], rating, (v) => {
      rating = v;
      saveDraft();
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
    h('p', { class: 'meta' }, `${grooves ? `Groove mode · ${session.region} · Groove` : `${capital(instrument)} · Session`} ${n} of ${total} · ${blocksFor(instrument)[session.block].name}${session.checkpoint ? ' · Checkpoint' : ''}`),
    h('p', { class: 'goal' }, session.goal),
    h('div', { class: 'phases' },
      phase('warm', chords && session.tuning !== 'std' && tuningHelper(session.tuning, () => quiet(stopGroups)), back.length > 0 && [
        h('p', {}, 'Play these again first, so they stay in your hands.'),
        back.map((old) => h('details', { class: 'replay' }, h('summary', {}, `Groove ${old.n}: ${old.title}`), tab(old, old.full, old.title))),
        h('h3', {}, 'Today’s rhythm'),
      ], h('p', {}, session.warm), comebacks),
      phase('learn',
        (chords || grooves) && h('div', { class: 'idea' }, session.idea.map((text) => h('p', {}, text))),
        grooves && sourceNote(session),
        video.el,
        h('p', {}, h('strong', {}, 'Watch for: '), session.learn),
        chords && [
          h('h3', {}, 'The shapes'),
          h('p', { class: 'muted' }, 'Tap a shape to hear it. The labels show each note’s job: R is the root, then 3, 5, 7 and up.'),
          chordGrid(session.shapes, session.tuning, () => quiet(stopGroups)),
          session.easy && h('p', {}, h('strong', {}, 'Easier: '), session.easy),
        ],
        grooves && [
          h('h3', {}, 'The simple version'),
          h('p', {}, h('strong', {}, 'Notes: '), `${session.notes}. ${session.noteText}`),
          h('p', { class: 'muted' }, TAB_KEY),
          tab(session, session.simple, 'the simple version'),
        ],
        h('h3', {}, 'Quick check'), quickCheck),
      phase('drill', h('h3', {}, session.drill.name), h('p', {}, session.drill.how), drillTab || metro.el),
      phase('play',
        h('h3', {}, 'The situation'),
        h('p', { class: 'scene' }, practice.scene),
        h('h3', {}, 'Jam with the band'),
        jam.el,
        along && [
          h('h3', {}, 'Play along'),
          along.el,
          h('p', { class: 'video-title' }, practice.track.title),
          h('p', { class: 'muted' }, practice.track.channel),
          h('div', { class: 'actions' }, extLink(`https://www.youtube.com/watch?v=${practice.track.id}`, { class: 'btn btn-line' }, h('span', {}, 'Open in YouTube'), icon('external'))),
        ],
        grooves && [
          h('h3', {}, `One lick: ${session.lick.name}`),
          tab(session, session.lick.bars, 'the lick'),
          h('h3', {}, 'Teacher’s tips'),
          h('ul', { class: 'tips' }, session.tips.map((tip) => h('li', {}, tip))),
          h('p', {}, h('strong', {}, 'Common mistake: '), session.avoid),
          h('h3', {}, 'Listen to'),
          h('ul', { class: 'tips' }, session.listen.map((song) => h('li', {}, song))),
        ],
        h('h3', {}, chords ? 'Write' : grooves ? 'Make it yours' : 'On your own'),
        h('p', {}, session.play),
        chords && [
          h('h3', {}, 'Teacher’s tips'),
          h('ul', { class: 'tips' }, session.tips.map((tip) => h('li', {}, tip))),
          h('div', { class: 'actions' }, sketchButton(ctx, session, practice.jam)),
        ])),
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
      players.forEach((p) => p.close());
      stopGroups();
    },
  };
}
