# Woodshed

A practice tracker for guitar and bass. Pick how many days a week you practise, follow a 24-session intermediate course per instrument, and keep your weekly streak.

Plain HTML, CSS and JavaScript. No framework, no build step, no accounts, no tracking. About 104 KB on first load, and it works offline once installed.

## Use it on your phone

Open the site, then:

- **iPhone (Safari):** Share, then Add to Home Screen.
- **Android (Chrome):** menu, then Install app.

Progress is stored only on that device. Use **Progress > Export backup** to move it or keep a copy.

## How it counts

- The next session is always the next unfinished one. A missed day never skips content.
- The weekly goal counts different days practised, Monday to Sunday, so any day can make up another.
- The streak counts weeks that met the goal. The current week cannot break it until it ends.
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
| `js/schedule.js` | Week, streak and course-position rules |
| `js/store.js` | Saving, backup import and link validation |
| `js/views/` | One file per screen |

## Credits

Lesson videos belong to their creators and are played from YouTube. Fonts are Archivo and Geist, under the SIL Open Font Licence (see `fonts/`).
