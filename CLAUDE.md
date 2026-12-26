# Pohjoiseen

A Finnish speaking-practice app for one person, Henrique. Private use, never published. He practises mostly on an Android phone.

## Rules from Henrique

- No streaks, reminders, pressure to practise daily, or ads.
- Spoken Finnish (puhekieli) comes first, with the written form beside it.
- English translations and Portuguese grammar notes. Portuguese is **European only** (autocarro, telemóvel, pequeno-almoço, "estou a fazer"), never Brazilian or any other variant.
- The roadmap shows his level, and sentences get steadily harder from Helsinki (A1) to Inari (B1+).
- Topics: work (`w`), flats and bureaucracy (`h`), shops and getting around (`s`), friends (`f`).
- The look follows a reference he supplied: dark only, navy cards, blue and amber. The colours are the variables at the top of `www/index.html`; `app/res/values/app.xml` repeats two of them.

## Layout

- `www/`: the whole app. `index.html` (plain JS, no build step), `data.json` (sentences and words), `audio-1..6.json` and `audio-w.json` (base64 MP3 by clip name), `library.json` (8,000 Tatoeba examples, English only).
- `app/`: a small Android WebView shell. `MainActivity.java` serves `www/` from the APK; `Native.java` (`window.Native`) does the API calls and updates and keeps the login token away from the page.
- `api/`: PHP 8.1+ and MySQL on cPanel, modelled on gm-tracker. `api/migrations/NNN_name.sql` apply themselves after a deploy.
- `tools/make_audio.py`: records the audio with an Azure or Google voice.
- `docs/SETUP.md`: accounts, secrets and the first release.

## Data

Each sentence in `data.json`: `id` (never change it: progress is stored under it), `lv` 1 to 6, `tp` topic, `sp` spoken, `wr` written, `en`, `po` Portuguese translation, `pt` Portuguese note, `gl` one gloss per word of `sp` split on spaces, `ctx` situation (may be empty), `alt` three look-alike wrong answers for the placement check, `src` Tatoeba id (CC BY, credited on the card), `n` word count, `score` difficulty for ordering. A new or changed sentence needs new audio.

The sentences were written or adapted by an AI and haven't been checked by a native speaker.

## Progress and sync

Progress lives in localStorage and works offline. When signed in, `sync()` sends cards changed since the last sync to `POST /sync` and merges the reply; the newest `t` wins per card. The same page also runs as a claude.ai artifact, where `window.claude`'s `db` stores progress instead and `window.Native` doesn't exist. Keep both working.

## Learning path

- A sentence moves up only when he remembers it on a later day than he last practised it. Saying it again before it is due changes nothing.
- A round has up to four new sentences (two when more than four older ones are due), with up to six due ones mixed in. One new sentence comes from an earlier level if any were skipped.
- Reviews of sentences in box 2 and 4 are listening: the Finnish plays and he works out the meaning. Missing one puts it back to box 1, so it still counts as said.
- 70% of a level said opens the next. The level check stops at two misses in a level.

## Building and testing

- `node tools/test_path.js` checks the learning path rules. Run it after changing `session`, `rate` or `answer`.
- The APK is built by the `build-apk` workflow. `app/build.sh` runs on Ubuntu only (24.04 packages, listed at its top), not on Windows. It compiles against API 23, so newer Android APIs aren't available at compile time; moving to Gradle is fine if one is needed. Don't use lambdas in the Java code.
- API tests: `api/tests/smoke.sh` with `DB_DSN`, `DB_USER` and `DB_PASS` for an empty database. The `check` workflow runs them.
- `www/` can be served with `python -m http.server -d www` and opened in a browser; recording works on localhost.
- Never commit `signing/` or `config.php`, and never replace the signing key.
