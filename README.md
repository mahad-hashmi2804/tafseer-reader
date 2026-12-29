# Comparative Tafseer

An academic aid for the comparative study of Qurʾanic exegesis. Selected tafaseer are shown in their original Arabic beside AI-assisted English reading aids, ayah by ayah, with glossaries, a side-by-side compare view, a topics view that maps where the commentators agree, and an information panel on each work's author, school, method and source.

Current contents:
- Surat al-Kahf (18): 9 tafaseer plus Tadabbur study notes, 141 topics.
- Al-Fātiḥa (1), al-Ḍuḥā (93), al-ʿAṣr (103) and al-Fīl to al-Nās (105–114): Arabic for all 9 tafaseer; English for 8 of them. Razi's English is still in progress, so those passages show the Arabic with an "English in progress" note. Razi has no comment on 1:1 at the source.

## Before you make it public

- **Notices.** The homepage introduction, the first-visit notice and the footer notice are all in `config/site.json` (`intro`, `firstVisit`, `notice`). If you change the first-visit text, raise `firstVisit.version` so returning readers see it once more.
- **Scholar panels.** Each tafsir's "About this tafsir" panel is the `about` block in `config/tafsirs.json`. These were written from general knowledge; check them before publishing.
- **Translation status.** Every English text is labelled "AI-assisted translation · Unverified". When a qualified reviewer has checked a work, set `"translationStatus": "reviewed"` and `"reviewedBy": "Name"` on it in `config/tafsirs.json`.
- **Permissions.** The Arabic texts come from altafsir.com (Royal Aal al-Bayt Institute) and, for Fī Ẓilāl, quran-tafsir.net. Neither site states reuse terms. Fī Ẓilāl (Sayyid Quṭb, d. 1966) and al-Taḥrīr wa-l-Tanwīr (Ibn ʿĀshūr, d. 1973) are likely still in copyright in many countries. Check with the rights holders before a public launch. Setting `"enabled": false` on a tafsir in `config/tafsirs.json` hides it from the built site without deleting anything.

## How it is put together

```
config/            site-wide settings (edit these by hand)
  site.json          title, tagline, footer, corrections link
  tafsirs.json       the list of tafaseer: names, authors, source links, on/off
  external.json      outside links (Tafheem, Bayan…) shown under every ayah
  surahs.json        names and ayah counts of all 114 surahs
content/surahs/018/ everything for one surah, in plain text
  surah.json         rukuʿ boundaries, notes
  ayat.txt           ayah text and translation, one line each
  wbw.txt            word-by-word glosses
  topics.txt         topics and positions for the Topics view
  tafsir/KEY.txt     one file per tafsir: Arabic, English, glossary
  notes/KEY.txt      study notes (e.g. Tadabbur)
  review.json        optional: reviewer status per passage
content/help/       the user manual, one Markdown file per topic
content/shared/     data used by every surah
  sources.json       provenance of each work (edition, digital text, permission)
  people.json        who's-who notes for names in the English
  lane/              Lane's Lexicon by root (made by tools/make_lane.py)
  lexicons/          five classical Arabic lexicons (Maqāyīs, Mufradāt, ʿUmda, Lisān, Tāj), Qurʾanic roots only,
                     from OpenITI (CC BY-NC-SA 4.0); see its README. English goes in lexicons/<key>/en/<root>.txt
web/               the page itself (HTML, CSS, JavaScript, service worker, manifest)
tests/ui_test.py   browser tests of the built site
tools/build.py     checks everything and writes the finished site to site/
tools/new_surah.py starts the folder for a new surah
tools/lexicons/    parsers for the OpenITI lexicon files; tools/make_lexicons.py copies their output into content/
tools/lexicon_build.py  the lexicon step of the build (per-root files, Qurʾan quotations, jump lists, size check)
```

You never edit `site/`: it is rebuilt from the files above every time.

## Building and previewing

You need Python 3 (no other installs).

```
python3 tools/build.py --check     # check for mistakes, write nothing
python3 tools/build.py             # build into site/
python3 -m http.server -d site 8000
```

Then open http://localhost:8000. (Opening `site/index.html` directly from disk won't work, because the browser blocks loading the data files that way.)

The build prints the file and line of any problem. Passages that have Arabic but no English yet are warnings, not errors: they appear on the site with their Arabic and an "English in progress" note.

See **EDITING.md** for how to fix a translation, add a tafsir or add a surah, and **docs/CONTENT-SCHEMA.md** for the format of every data file.

### Testing

```
pip install playwright && python3 -m playwright install chromium   # once
python3 tools/build.py && python3 -m http.server -d site 8000 &
python3 tests/ui_test.py http://localhost:8000/
```

It opens every kind of address, goes back and forward, checks that the removed overview feature is gone, creates, fills, moves, copies and renames a collection, adds a passage note and checks it survives a reload, checks the "Used in" backlink, checks the six lexicon cards on root pages (tags, tips, citations, the sticky switcher, Show the whole entry, jump lists, saving a lexicon passage as a reference, missing-root and "printed under" labels, the English slot with a test file from `tests/fixtures/`, the phone layout and the 300 KB limit per root file), tries the four layouts in light and dark, collects a passage into a lecture and presents it, exports a PowerPoint file and saves a surah for offline use. On phones (360, 390 and 430 px wide, touch) it checks for sideways scrolling on every main page, the bottom tabs, the location picker, swiping to the next ayah, the action sheet, the Study sheet, reordering lecture items by touch, and swiping in the presenter. It loads every help topic by its address, searches the manual, follows every link inside it, runs the welcome tour in each layout and at phone width, checks Skip, Replay, every area tour, "Don't show tips" and `?notour=1`. It prints PASS/FAIL per check and exits non-zero on any failure. Most tests open pages with `?notour=1` so the onboarding tours stay out of the way. For a site with real paths (Vercel), add `--path`: `python3 tests/ui_test.py https://your-site.vercel.app/ --path`. It also runs the tours by doing what they ask (clicks reach the spotlit element, try-it steps advance, the tour follows a sheet that opens, wandering off pauses it, no practice items are left), and checks notes on parts of an ayah: highlighting by real selection ranges and mouse drags in every word mode and on a phone, several and overlapping notes, marks with counts, the outline order, export/import, phrase items, backlinks, speaker notes, and a two-device sync round-trip through the mock server (`phrase_sync`, skipped elsewhere).

### Help and tours

The user manual lives in `content/help/NN-topic.md`, one Markdown file per topic (the number sets the order). The build turns them into a single file, `site/data/help.json`, which the site loads only when someone opens Help, and it stops with an error if a link inside the manual points to a topic or heading that doesn't exist. The format is described at the top of `tools/help_md.py` and in docs/CONTENT-SCHEMA.md. Readers find the manual at `/help`, behind the **?** button in the top bar, in Settings › Help, in the footer, and behind the small **?** buttons in the lecture planner, collections, Compare, the Study drawer and the slide settings.

The guided tours (the welcome tour and the Compare, planner, collections, presenter and root tours) are defined in `web/assets/app.js` (search for `const TOURS`). Each step points at a real element, and steps that only make sense on a phone or on a wide screen are marked. They run once per browser (stored as `ct-tours` in the browser) and never start with `?notour=1` in the address. `/tour/<name>` starts one directly. When you change a screen, check that its tour still finds its elements: a step whose element is missing is shown in the middle of the screen with a note, so a tour never breaks, but it is less helpful.

Tours are hands-on and opt-in: the spotlit element stays usable (the dimming is four panels around it), "try it" steps move on when the real thing happens, and a tour pauses with **Resume tour** if you wander off. Nothing starts by itself: a welcome card is offered once, and each area shows a **Show me how** chip the first time. Anything added during a tour is removed when it ends (`ct-tour-undo`).

### Notes

One notes system: a note is on the ayah, on some words of the ayah (highlight them; any number of notes per range, overlapping allowed), on a tafsir's passage, or on a lecture item. Keys and values are in `docs/CONTENT-SCHEMA.md`. Phrase notes need the widened `notes_k_check` in `supabase/upgrade-2026-12.sql`.

### Phones

At 700 px wide or less (and on phones held sideways), the site switches to a phone layout: a one-row top bar with a location picker, tabs at the bottom (Read, Commentary, Study, Lecture, More) and sheets that slide up from the bottom. The four layouts then change only colours and type. The phone rules are the `html.ph` rules at the end of `web/assets/style.css`, and the phone section in `app.js` (search for `phone shell`).

### Addresses

Pages have readable addresses: `/al-kahf/10`, `/al-kahf/10-16`, `/al-kahf/10/ibn-kathir`, `/al-kahf/10/compare/tabari,qurtubi`, `/al-kahf/10/topics`, `/al-kahf/10/words`, `/root/k-h-f`, `/topics`, `/search/<words>`, `/lecture/<title>`, `/present/<title>`, `/collections`, `/collections/<name>`, `/sources`, `/settings`, `/help`, `/help/<topic>`, `/tour/<name>`. On Vercel these are real paths (the build switches this on by itself; `vercel.json` sends every path to the page). Elsewhere (GitHub Pages, Netlify, opening a preview) the same addresses work after `#/`, e.g. `…/#/al-kahf/10`; `site/404.html` forwards plain paths there on GitHub Pages. Old links like `#/18/10` still work. To use real paths on another host that can rewrite every path to `index.html`, set `"routing": "path"` in `config/site.json`.

## Publishing

It is a plain static site: whatever is in `site/` after a build can go on any static host. Three good free options:

### Option 1: GitHub Pages (recommended if you want edits to go live automatically)

1. Create a GitHub repository and upload this folder to it (or `git push` it).
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. That's it. The included workflow (`.github/workflows/deploy.yml`) builds and publishes on every push to `master` (or `main`). The site appears at `https://<your-name>.github.io/<repo-name>/`.

Edits made in GitHub's web editor go live a minute or two after you commit them, with no software on your computer at all. If the build finds an error, the old version stays up and the Actions tab shows the file and line to fix.

### Option 2: Netlify or Cloudflare Pages

Connect the GitHub repository in Netlify or Cloudflare Pages. The settings are already in `netlify.toml`; for Cloudflare enter them by hand:

- Build command: `python3 tools/build.py`
- Output / publish directory: `site`

Both also give you free HTTPS and an easy custom domain.

### Option 3: Drag and drop, no GitHub

Run `python3 tools/build.py`, then drag the `site/` folder onto https://app.netlify.com/drop (or Cloudflare Pages' "Upload assets"). You'll need to do this again after each change.

### Custom domain

Each host has a "custom domain" page; you add a DNS record at your domain registrar. If you set `baseUrl` in `config/site.json` to the full address (e.g. `https://tafsir.example.org`), it's used in the link-preview tags.

### Letting readers report mistakes

In `config/site.json`, set `corrections.type` to:

- `"github"` with `githubRepo: "your-name/repo-name"`: a "Suggest a correction" button opens a GitHub issue already filled in with the surah, ayah, tafsir, file, section, and the selected sentence's Arabic and English. Readers need a GitHub account.
- `"email"` with your address: the same details in a prefilled email.
- `"none"`: no button.

### Option 4: Vercel, with accounts and synced notes

The same repository can also run on Vercel with sign-in (Google, email link, or email and password) so notes and lectures follow you across devices. The GitHub Pages site keeps working without accounts. Step-by-step setup: **[SETUP-BACKEND.md](SETUP-BACKEND.md)**.

## Search

`tools/build.py` also writes a word index (`site/data/sidx/`, about 7 MB in ~1,000 small files, built by `tools/search_index.py`). A search fetches only the few files for its words, then loads the passages it shows. Arabic matching ignores vowel marks, hamza forms and the prefixes و ف ال; a word also matches longer words that begin with it. Extremely common words (the, of, من, في …) are not indexed and are left out of searches.

## Copyright

Before publishing publicly, note that two of the Arabic tafaseer are by authors who died within the last 70 years, so they may still be under copyright in many countries: **Fi Zilal al-Qur'an** (Sayyid Qutb, d. 1966) and **al-Tahrir wa'l-Tanwir** (Ibn ʿAshur, d. 1973). To hide one without deleting any work, set `"enabled": false` on it in `config/tafsirs.json` and rebuild. The topics view adjusts its counts automatically.

Tadabbur-i-Qur'an appears only as study notes in our own words; readers can load their own copy of the book, which stays in their browser. Tafheem and Bayan are linked, not copied.

## Classical lexicons on root pages

The **Meaning & lexicons** tab of a root page shows Lane's Lexicon (English) and five classical Arabic lexicons: *Maqāyīs al-Lugha* (Ibn Fāris), *al-Mufradāt* (al-Rāghib), *ʿUmdat al-Ḥuffāẓ* (al-Samīn), *Lisān al-ʿArab* (Ibn Manẓūr) and *Tāj al-ʿArūs* (al-Zabīdī). The Arabic texts come from the OpenITI corpus (CC BY-NC-SA 4.0: attribution, non-commercial, share-alike; translations of them must use the same licence) and are kept, Qurʾanic roots only, in `content/shared/lexicons/<key>/entries.json`. Card titles, tags, tips, citations and known gaps are in `content/shared/lexicons/lexicons.json`.

The build writes one file per lexicon and root (`site/data/lex/<key>/<hex>.json`, about 8,000 files, 49 MB, the largest about 105 KB; the build stops if one passes 300 KB) and an index (`site/data/lex/index.json`, 60 KB). To add English for a root, put `content/shared/lexicons/<key>/en/<root>.txt` in the site's `> Arabic` / `= English` format (see the top of `tools/lexicon_build.py`) and rebuild: no code changes.

To re-parse from the OpenITI files (kept outside the repository; set `LEX_RAW` to their folder): `python3 -I tools/lexicons/parse_<key>.py` for each lexicon, then `python3 tools/make_lexicons.py`.
