# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Henrique, a Portuguese speaker learning Finnish. The app is made for him; other people can have their own account. He practises mostly on an Android phone, usually at home, where he can speak aloud and record himself.

## Product Purpose

Helps him say things in Finnish, not just recognise them. Success is being able to talk at work, handle daily life in Finnish (flats, offices, shops, appointments), talk with friends, and pass a language test.

## Positioning

Spoken Finnish (puhekieli) comes first, with the written form beside it. Notes explain Finnish through European Portuguese.

## Operating Context

- Short rounds, stopped whenever he likes. A sentence is met, said aloud from memory, checked and rated by him. Some reviews are listening instead: the Finnish plays and he works out the meaning.
- A course of 12 chapters adds conversations, grammar, sound pairs and writing. Typed answers are checked.
- Works offline. When signed in, progress syncs to his own server.
- Shipped as an Android app that wraps the page in a WebView. The same page also runs as a claude.ai artifact.

## Capabilities and Constraints

- Six levels, Helsinki (A1) to Inari (B1+), with sentences getting steadily harder. The route shows his level.
- Topics: work, flat and bureaucracy, shops and getting around, friends.
- English translations; Portuguese translations and grammar notes, European Portuguese only.
- Recording is for his own comparison by ear. In the Android app, "Check my speech" also shows what the phone understood; it is not a pronunciation score.
- Private use, never published. Plain HTML and JavaScript with no build step.
- The test he may take (YKI is one example) and its date are undecided. Tests also use written Finnish.

## Brand Commitments

- Name: Pohjoiseen ("to the north").
- The look follows a reference he supplied on 2026-12-26 (see CLAUDE.md).
- Calm voice: no streaks, reminders, pressure to practise daily, or ads.

## Evidence on Hand

- 211 sentences and 412 words in `www/data.json`, and 132 numbers in `www/learn.json`, with audio made by a synthetic voice. The course is in `www/course.json`. Some sentences are adapted from Tatoeba (CC BY), credited on the card.
- The Finnish was written or adapted by an AI and hasn't been checked by a native speaker. Don't present it as verified.

## Product Principles

1. Speaking from memory comes before everything else on the screen.
2. Spoken form first, written form always within reach.
3. Progress is honest: a sentence counts once remembered on a later day.
4. Stopping is always fine.
