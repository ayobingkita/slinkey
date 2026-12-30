# SLINKEY

SLINKEY helps you practise guitar and bass. You choose your days, work through 24 intermediate sessions for each instrument, and try to meet your goal every week.

It’s written in plain HTML, CSS and JavaScript with no build step. There are no accounts or tracking, the first load is under 165 KB, and it works offline once installed.

## Use it on your phone

Open the site, then:

- **iPhone (Safari):** Share, then Add to Home Screen.
- **Android (Chrome):** menu, then Install app.

Progress is stored only on that device. Use **Progress > Export backup** to move it or keep a copy.

## Songwriter mode

With Guitar chosen, switch on **Songwriter mode** to swap the guitar course for 24 sessions on chords: colour notes, voicings, inversions, sequences, other tunings and whole songs. Each has chord diagrams you can tap to hear, a tuning helper where needed, a writing task and tips. The sketchpad puts chords in a row, loops them and saves your ideas. Your normal guitar course keeps its own progress.

## A session

Warm up, learn, drill, use it. Learn ends with a three-question quick check; a missed question comes back in a later warm-up. "Use it" gives a real playing situation, a jam sequence with a backing band made by the app (Listen, Keep it simple, Add the skill, On your own), a play-along video and a task.

## How it counts

- You always get the next unfinished session, so missing a day skips nothing.
- The weekly goal counts the days you practise from Monday to Sunday, so you can make up a missed day later that week.
- Your streak is the number of weeks in a row you met the goal. The current week can’t break it until it ends.
- Changing your practice days applies from this week; earlier weeks keep their old goal.

## Work on it

```
node tools/serve.mjs        # http://127.0.0.1:4173
node --test tests/*.test.js
node tools/check-links.mjs  # are all lesson links still alive?
```

After changing any app file, run `node tools/stamp-sw.mjs` so installed phones pick up the new version. A test fails if you forget.

| Where | What |
|---|---|
| `js/course.js` | Sessions, drills, tempos and lesson links |
| `js/chords.js` | Songwriter mode sessions, shapes and questions |
| `js/voicing.js` | Tunings and what each chord shape sounds |
| `js/schedule.js` | Week, streak and course-position rules |
| `js/practice.js` | Quiz questions, jam charts and play-along videos |
| `js/quiz.js`, `js/jam.js` | Comeback rules and the backing band |
| `js/store.js` | Saving, backup import and link validation |
| `js/views/` | One file per screen |

## Credits

Lesson and play-along videos belong to their creators and are played from YouTube. Fonts are Archivo and Geist, under the SIL Open Font Licence (see `fonts/`).
