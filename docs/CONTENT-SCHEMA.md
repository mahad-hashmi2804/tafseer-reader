# Content schema

Everything the site shows comes from files under `config/` and `content/`, turned into JSON under `site/data/` by
`tools/build.py`. The page code (`web/assets/app.js`) contains no tafsir text; it only reads these files.

## Source files (edit these)

| File | What it holds |
|---|---|
| `config/site.json` | Title, notices, intro, `reportEmail` (problem reports by email where there are no accounts), `routing` (`hash` or `path`), `qfRelay` |
| `config/tafsirs.json` | One entry per work: `key`, names, author, death date, source URL template (`{s}`, `{a}`), `about` panel, `enabled` |
| `content/surahs/NNN/tafsir/KEY.txt` | The tafsir: `### 1,2` section header (ayat it covers), `> Arabic` segment, `= English` for that segment, `~ natural paragraph`, `@ arabic \| translit \| meaning` glossary |
| `content/surahs/NNN/notes/KEY.txt` | Study notes: `### ayat \| pages`, then `- note` lines |
| `content/surahs/NNN/review.json` | Optional reviewer record, see below |
| `content/shared/sources.json` | Provenance per work, see below |
| `content/shared/people.json` | Who's-who notes, see below |
| `content/shared/lane/` | Lane's Lexicon shards, made by `tools/make_lane.py` (see its header for the source) |
| `content/shared/qac/quran-morphology.txt` | Quranic Arabic Corpus morphology (roots, lemmas, grammar) |
| `content/help/NN-topic.md` | The user manual, one topic per file, see below |

### Passage keys
A passage (one row on the page) is addressed as `<work>` + `<sec>:<seg>`: `sec` is the first ayah of the section (`### 12,13` → `12`), `seg` is the 0-based index of the `>` segment within that section, counting across paragraphs. Lecture items, reports, `review.json` and the `xref` block all use this key.

### review.json
```json
{"tabari": {"12:3": {"status": "reviewed", "by": "Name", "date": "2027-01-10"}}}
```
`status` is one of `ai` (not yet reviewed), `checked` (structural checks passed; the default for every passage), `sampled` (a person spot-checked this work), `reviewed`, `revised`. The build stores overrides in the work's data file (`rv`) and counts per status in `meta.json` (`index.KEY.status`) and `data/sources.json`.

### sources.json
```json
{"works": {"ibnkathir": {"title_ar": "…", "title_tr": "…", "author": "…", "died_ah": "774", "died_ce": "1373",
  "print": {"edition": null, "publisher": null, "year": null, "editor": null, "volumes": null},
  "digital": {"name": "altafsir.com …", "url": "https://…", "note": "…"},
  "pageNumbers": false, "pageNote": "…", "permission": "permission recorded by site owner",
  "translation": "AI translation (Claude), structurally checked"}}}
```
Unknown fields stay `null` (shown as "unknown"); never fill them by guessing. Citations add volume/page only when `pageNumbers` is true.

### people.json
```json
{"people": [{"id": "mujahid", "name": "Mujāhid ibn Jabr", "aliases": ["Mujāhid"], "died_ah": "c. 104", "died_ce": "c. 722",
  "role": "Follower; Meccan exegete, student of Ibn ʿAbbās", "gen": "Follower (Tābiʿī)", "note": "optional, only well-established reliability notes"}]}
```
`aliases` must be spelled exactly as in the English (with ʿ, ʾ and macrons). An alias starting `al-` also matches `Al-`.

### Help topics (content/help/NN-topic.md)
`NN` sets the order and `topic` is the address (`/help/topic`). Each file starts with a header, then Markdown:
```
---
title: Planning a lecture
tour: planner                 (optional: welcome, compare, planner, collections, presenter or root; the "Show me" button)
related: collecting, presenting
---
## A heading
Text with **bold**, *italic*, `code`, [[Esc]] for a key, and links: [Collections](/collections), [help](/help/collecting),
[a heading in a topic](/help/commentaries#compare), [outside](https://…).
- lists, 1. numbered lists, | tables |, and > notes
```
The build checks that every `/help/…` link and every `related` topic exists (a heading is addressed by its text in lower case with hyphens) and writes them all into one file, `data/help.json`.

## Built files (site/data, never edit)

| File | Contents |
|---|---|
| `catalog.json` | Site settings, works, external links, surah list (`available`, `tafsirs`, `topics`, `xref`) |
| `NNN/meta.json` | Ayat (Arabic, translations, word-by-word `w`), rukuʿ, topics, `index` (sections per work, pending, `status` counts), surah info, asbāb |
| `NNN/KEY.json` | `{key, surah, secs: [{ayat, paras: [{segs: [[ar, en]], nat}], gloss, pending?}], rv?}` |
| `NNN/meta.json` → `xref` | `{q: {work: {"sec:seg": [[s, a]]}}, cited: {"ayah": [[surah, sec, work, seg]]}}`: stored inside the surah's meta.json (no extra file): Qurʾan quotations found automatically (≥ 3 words, one ayah only) |
| `sources.json` | `content/shared/sources.json` plus `coverage` (surahs) and `status` counts per work, and the status labels |
| `people.json` | Copied from content |
| `roots/index.json`, `roots/s/N.json` | Every Qurʾanic root (QAC): `{shards, roots: {root: [count, display]}}`; shard N holds `{root: {r, lem: [lemmas], occ: [[s, a, word, lemmaIndex]]}}`. Root keys are normalised: hamza forms and alif → ء, ى → ي. Shard = Σ code(c_i)·31^i mod shards |
| `lane/index.json`, `lane/s/N.json` | Lane's Lexicon: `{roots: {root: [shard, entries]}, abbr, credit}`; shard holds `{root: [{n, r, pages, e: [{k, f, h, p}], see?}]}` where `h` is simple HTML (`<i>`, `<q>`, `<ar>` Arabic, `<abbr>` Lane's source abbreviations, `<b class="lf">` verb form) |
| `refs.json` | Arabic and English of ayat named in "Related ayaat" |
| `help.json` | The manual: `{topics: [{slug, n, title, tour?, related: [slug], heads: [[id, text, level]], html, text}]}`. `html` is the topic as HTML (headings have `id="h-<id>"`; site links carry `data-site`), `text` is plain text for the manual's search. Loaded only when Help is opened. |
| `sidx/` | Search index (see `tools/search_index.py`) |

## Lecture items (browser storage `ct-lectures`, synced as `clips`)
Items that come from a source hold a reference, not a copy:
`{id, v: 2, s, a, t, ref: {s, a, t, sec, seg, n?, nat?}, excerpt?: {en|ar: [[start, end]] | false}, edit?: {en?, ar?}, show?, note, srcHash, snapshot: {ar, en}}`.
Ayah items: `{kind: "ayah", ref: {s, a, tr}}`. Phrase items (some words of an ayah): `{kind: "phrase", s, a, ref: {s, a, w1, w2, tr}}`, word positions 1-based in reading order; they show the Arabic words, their word-by-word English and translation `tr`, read from the surah's `meta.json` (nothing copied but the `snapshot` fallback). `text`, `space` and `study` items keep their own text. `snapshot` is only a fallback (offline, or a passage that moved) and the "Source updated" comparison.

### Collections
Research collections live in the same list as lectures (so they sync and export the same way) and are told apart by their id: `collected` (the default inbox) or `col-<random>`. They hold the same reference items as lectures. Copying an item to another collection makes a new item with the same `ref`; nothing is copied from the source text. Pages: `/collections`, `/collections/<slug-of-title>`.

### Notes (browser storage `ct-notes`, `ct-notes-ts`; synced through the `notes` table)
- Ayah notes: key `"18:10"`.
- Passage notes: key `"<surah>:<sec>:<work>:<seg>"`, e.g. `"18:9:tabari:3"` (the passage key with the surah in front). The same key is used for backlinks.
- Notes on part of an ayah (phrase notes): key `"<surah>:<ayah>:<w1>-<w2>:<id>"`, e.g. `"18:10:1-3:m2k9x4ab"`, word positions 1-based in reading order, `id` 4–12 lowercase letters and digits, unique per note. Any number of notes can share a range or overlap; each is its own row, so deleting one never touches another. The value is JSON: `{"t": title, "b": text (Markdown-lite), "c": created ms, "u": updated ms, "o": order within its range (optional)}`. Changing a note's words writes the same id under the new range and deletes the old key.
- Backlinks for phrase items use the range without the id: `"18:10:1-3"`.
All kinds use newest-wins by `ts`, the same per-person limits (a note's body is at most 20,000 characters), export and import. Note text may use `## headings`, `- lists`, `1. lists` and `**bold**`. Databases set up before 29 Dec 2026 need `supabase/upgrade-2026-12.sql` (run it again: it is idempotent) to accept passage and phrase keys.

Lecture and collection items keep their own note in `note` (it becomes the speaker note); notes on the passage, words or ayah an item uses are shown with it and added to its speaker notes, read from `ct-notes`.

Tours: `ct-tours` = `{seen: {<tour>: "done"|"skipped"|"declined"}, off}` (not synced). While a tour runs, `ct-tour-undo` holds a copy of lectures and notes so practice items are removed even if the tab is closed mid-tour.

The default collection has id `collected` (kept for old data) and is shown as **Saved**, at `/collections/saved` (`/collections/collected` and `/lecture/collected` still open it).

### Backlinks
Not stored: the page builds a passage-key → items index from local lectures and collections whenever they change, and shows "Used in …" on rows, "Also in …" on items, and a count in Study › Notes.

## Other browser storage
`tafsir-reader` (settings; also the phone's recent places `recent` and last commentary view `pcomm`), `ct-tours` (`{seen: {welcome: "done"|"skipped", compare: …}, off: true}` when tips are switched off), `ct-banner` (the phone's one-time notice was dismissed), `ct-notice` (the first-visit notice), `ct-templates`, `ct-reports`, `ct-offline`. None of these sync to accounts. The session flag `ct-notour` (set by `?notour=1`) keeps tours from starting in that tab.

## File count
The claude.ai preview limits an artifact to 512 files, so the built site is kept at or under 475 files (467 now): no extra per-surah files (cross-references live inside meta.json), one file for the whole manual, 48 search shards (count in `sidx/files.json`), 16 root shards, 40 Lane shards.
