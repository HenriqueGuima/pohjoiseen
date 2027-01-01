# Pohjoiseen

A Finnish course app made for Henrique. Private use, never published; other people can have their own account. He practises mostly on an Android phone.

## Rules from Henrique

- Achievements and a goal of his own are welcome (2026-12-26), but nothing resets and they can be switched off.
- One optional reminder is allowed (2026-12-26): off by default, silent, at his chosen time and days, and only when something is due.
- No streaks, other reminders, pressure to practise daily, or ads.
- Spoken Finnish (puhekieli) comes first, with the written form beside it.
- English translations and Portuguese grammar notes. Every title is in English, grammar and sounds included (2027-01-01). Portuguese is **European only** (autocarro, telemóvel, pequeno-almoço, "estou a fazer"), never Brazilian or any other variant.
- The roadmap shows his level, and sentences get steadily harder from Helsinki (A1) to Inari (B1+).
- Topics: work (`w`), flats and bureaucracy (`h`), shops and getting around (`s`), friends (`f`).
- The look follows a reference he supplied on 2026-12-26: near-black background, navy header, mint buttons, illustrated chapters with wavy edges and round lesson buttons, one main button at the bottom of a lesson. The colours are the variables at the top of `www/index.html`; `app/res/values/app.xml` and the `bars` call in `draw` repeat a few. Backgrounds are our own SVG drawings (`SCENE`); the people are Open Peeps by Pablo Stanley (CC0) since 2027-01-01, because Henrique found our own figures weird. Never copy art or characters from other apps.
- Variety matters: speaking, listening, writing, grammar and sounds. Typed answers are checked.

## Layout

- `www/`: the whole app. `index.html` (plain JS, no build step), `data.json` (sentences and words), `audio-1..6.json` and `audio-w.json` (base64 MP3 by clip name), `library.json` (8,000 Tatoeba examples, English only), `course.json` (12 chapters), `learn.json` (word and number sets), `verbs.json` (verbs and their forms), `pics.json` (pictures: `of` item to picture names, `art` the SVG, from Microsoft's Fluent Emoji flat set, MIT, in the npm package `@iconify-json/fluent-emoji-flat`; flags are ours, and a few dark ones were lightened). Leave out a picture rather than use one that misleads. Audio packs `d`, `g` and `p` hold the conversations, drills and sound pairs, `e` the words' example sentences and `n` the numbers.
- `www/people.json`: the poses and heads for the scenes, made by `tools/people.js` and `tools/people.py`. `peep(who, x, pose, top, second colour, face)` places one; Veera is blonde with a bun and stands on the right, Tiago has short dark hair and stands on the left. Use the faces Smile, Calm and Tired: the ones with teeth look like a grimace.
- `app/`: a small Android WebView shell. `MainActivity.java` serves `www/` from the APK; `Native.java` (`window.Native`) does the API calls and updates and keeps the login token away from the page. `Speech.java` is the phone's own Finnish voice and speech recognition.
- `api/`: PHP 8.1+ and MySQL on cPanel, modelled on gm-tracker. `api/migrations/NNN_name.sql` apply themselves after a deploy.
- `tools/make_audio.py`: records the audio with a free local voice (Supertonic 3), listens back with a recogniser and retries clips that come out wrong. It can use Azure or Google instead. Run it after adding or changing any Finnish text. For a clip that sounds wrong although the recogniser passed it, choose the take in `tools/takes.json`. All clips were checked on 2026-12-27 with a recogniser that writes sounds instead of words (allosaurus, language `fin`), comparing old and new takes as MP3; do the same after a report, since the word recogniser misses blurred vowels. It is unreliable on single short words. Its cache (`audio-cache/`) isn't in git: without it everything is recorded again.
- `docs/SETUP.md`: accounts, secrets and the first release.

## Data

Each sentence in `data.json`: `id` (never change it: progress is stored under it), `lv` 1 to 6, `tp` topic, `sp` spoken, `wr` written, `en`, `po` Portuguese translation, `pt` Portuguese note with its Finnish words between `*…*` (shown in mint; `x` in `course.json` works the same), `gl` one gloss per word of `sp` split on spaces, `ctx` situation (may be empty), `alt` three look-alike wrong answers for the placement check, `src` Tatoeba id (CC BY, credited on the card), `n` word count, `score` difficulty for ordering. A new or changed sentence needs new audio.

Each word in `data.json`: `lv`, `w`, `en`, `po` Portuguese, and `x`, an example (`sp`, `wr`, `en`, `po`) with the word between `*…*` in `sp` and `wr`; the learner fills in that form. Its clips and progress id (`v-<position>`) follow its position, so add at the end.

`learn.json`: `v` word sets (`id`, `lv`, `ch` chapter that opens it, `t` title, `w` word positions) and `n` number sets (the same, `x` Portuguese note, `i` items: `d` digits, `sp`, `wr`, and `en`/`po` when digits aren't enough). Progress ids are `n-<set>-<position>`, so add at the end here too. `g` holds grammar topics 13 and up, shaped like the ones in `course.json` plus `cat` (heading), `ch` (chapter that opens it) and `ask` (the guess before the rule, first option right). `GT` is all of them, 1 to 12 included. `y` holds the YKI word sets (words in `data.json`, examples in written Finnish, no chapter).

`yki.json`: practice tasks for the intermediate YKI test, all written for this app: `k` kind (`r` reading, `l` listening, `w` writing, `s` situations, `d` dialogue, `t` telling, `o` opinion), `tp` topic, `t` title, `en`. `q` is question, options (first is right) and the line that proves it; `ln` speaker and sentence; `model` a model answer; `ck` checklist. Never call them official.

`course.json`: `gl` word meanings for the conversations; `ch` chapters, each with `i` number, `lv` stop, `t` title, `ctx` scene, `s` sentence ids, `lines` (`w` A is Veera, B is Tiago, whom the learner plays), `q` question (first option is right), `g` grammar (`t`, `x` and rows of spoken, written, Portuguese), `drills` (`q` with `___`, `h` hint, `a` accepted answers, spoken first), `p` sound pairs (word, meaning, word, meaning). Chapter and item numbers are progress ids, so add at the end and never reorder.

The Finnish was written or adapted by an AI and hasn't been checked by a native speaker.

## Progress and sync

Progress lives in localStorage and works offline. When signed in, `sync()` sends cards changed since the last sync to `POST /sync` and merges the reply; the newest `t` wins per card. The same page also runs as a claude.ai artifact, where `window.claude`'s `db` stores progress instead and `window.Native` doesn't exist. Keep both working.

## Lessons and exercises

- A round is a queue in `ui.q` of `[id, kind]`. `meet`, `say` and `hear` are drawn by `V.practise`; every other kind is a function in `STEP` that returns the body and the footer. To add a kind: a `STEP` entry, `goal` if it is typed, `cue` if it plays by itself, and a place in `lesson`, `mixed` or the Practise menu.
- `judge` marks typed Finnish: spoken and written forms mix freely, a missing "I" or "you" is fine, and wrong dots or length count as nearly right. `node tools/test_answers.js` checks it.
- Exercise records share `st.cards` with the sentences: `g3-2`, `p3-1`, `les-3-talk`, `x-dict-<sentence>`, `x-gap-…`, `x-write-…`. Writing a whole sentence also counts as saying it.
- `ui.out` keeps the worst result per item for the list at the end of a round, and `ui.re` says what Another round repeats (lessons have none).
- A round he leaves is kept in `localStorage.pohjoiseenRound` (`hold`) and offered on Path and Practise (`carry`). It stays on that phone and isn't synced.
- Taps within 400 ms of a redraw are ignored during a round, and `play` stops his recording first. Keep the main rating button above the other two: a double tap on Show the answer must not land on it.
- `after(id, kind, rating)` decides a card's box and due date; both `rate` and the labels under the rating buttons use it. `ui.undo` holds the last rating for one step. Undoing a first-ever rating leaves its time in `st.gone`, which syncs as a card with `due` 0; `merge` drops such cards.
- `play` marks its own button as Loading… or Stop through `paint`, so a new sound button only needs `data-play`. `fit` lets the footer scroll away when it takes over a third of the screen.
- Keyboard: Enter presses the main button but never a rating, Space plays or stops, 1 to 3 choose or rate. Audio errors show in `#oops` with Try again.
- `curly` turns straight apostrophes in the data into ’ when it loads, so the JSON files keep straight ones.
- Words and numbers (`study`): meet, recognise (`vpick`, changes no record), produce (`vtype`, `nsay`), use (`vuse`, `nhear`). `revKind` picks the exercise for a review from the box.
- `dueNow` lists everything due (sentences, words, numbers, drills) for the Review button.
- `st.days` counts answers per day and skill (`SKILL`) and the day's totals: `k` [learned, learning] and `d` [most ready to review, 0]. It syncs; the larger count wins.
- `achievements` works badges out from the cards and `st.days`; `fresh` gives the ones to celebrate at the end of a round. What was celebrated, the goal and the off switch are in `localStorage.pohjoiseenAch` and aren't synced.
- `www/vendor.js` holds the rolling numbers (see `tools/vendor.md`); everything must work without it. Confetti and snow are `burst` and `snow`: never use a canvas for them, it left his phone with a white screen.
- `lines` draws Finnish with every word tappable; a tap opens `openWord`'s sheet. `analyse` finds a verb form in `verbs.json` (`v` verbs: `w`, `en`, `po`, `p` main written forms, `s` spoken ones, `i` its place among the words; `f` form to verb and codes, read by `formText`; `gl` meanings of other words) and uses the words before it to choose between codes. New Finnish text needs its new verb forms and meanings there: `test_path.js` lists what's missing. Verb positions are progress ids (`verb-<n>`) and clip names (`b<n>`), so add at the end.
- YKI tasks are drawn by `V.yt` with `YV`, not by rounds. `clock` counts down without redrawing; `yk-<id>` records how many were right or ticked; drafts stay in `localStorage.pohjoiseenDrafts`.
- Saved cards are records `sv-<id>`, so they sync and can be removed like any other.
- `finCard` is the screen for a finished chapter, shown once at the end of a round (`ui.fin`, then `ui.seen`) and again from its postcard on Progress (`V.fin`). `les-<n>-done` and `les-<n>-start` are ordinary records.
- `sfx` plays the short sounds and `play` waits for them; `move` animates cards and results and respects reduced motion. `plan` hands the reminder (`Reminder.java`) what is due on the next 30 days.
- Tricky ones are records that were missed and are due. They are offered, never pushed.

## Accounts

Anyone with the app can create an account, up to 20 new ones a day in all; Henrique dropped invitation codes on 2026-12-26. App updates are only offered when signed in. Everything else is in `api/private/account.php`.

## Reports

The triangle at the top of an exercise reports a mistake (`report`, `api/private/reports.php`). Reports wait in localStorage until they can be sent. The oldest account is the owner and sees everyone's in Settings, with a button that copies them for Claude.

## Learning path

- A sentence moves up only when he remembers it on a later day than he last practised it. Saying it again before it is due changes nothing.
- A round has up to four new sentences (two when more than four older ones are due), with up to six due ones mixed in. One new sentence comes from an earlier level if any were skipped.
- Reviews of sentences in box 2 and 4 are listening: the Finnish plays and he works out the meaning. Missing one puts it back to box 1, so it still counts as said.
- 70% of a level said opens the next. The level check stops at two misses in a level.

## Building and testing

- Henrique wants finished, tested updates released without being asked first (2026-12-27): push to `main`, run `build-apk` with the next version and check what `/health` offers. Still ask before anything that deletes data, changes accounts or costs money.
- `node tools/test_path.js` checks the learning path rules and the word and number data. Run it after changing `session`, `rate` or `answer`.
- The APK is built by the `build-apk` workflow. `app/build.sh` runs on Ubuntu only (24.04 packages, listed at its top), not on Windows. It compiles against API 23, so newer Android APIs aren't available at compile time; moving to Gradle is fine if one is needed. Don't use lambdas in the Java code.
- API tests: `api/tests/smoke.sh` with `DB_DSN`, `DB_USER` and `DB_PASS` for an empty database. The `check` workflow runs them.
- `www/` can be served with `python -m http.server -d www` and opened in a browser; recording works on localhost.
- Never commit `signing/` or `config.php`, and never replace the signing key.
