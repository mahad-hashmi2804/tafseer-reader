# Editing guide

All content is plain text. Edit a file, run `python3 tools/build.py --check` to catch mistakes, then build (or just push to GitHub if you've set up automatic publishing). Save files as UTF-8, which every modern editor does by default.

## Fixing a translation

Each tafsir for each surah is one file: `content/surahs/018/tafsir/ibnkathir.txt`. (`018` is the surah number, padded to three digits.)

On the site, select a sentence and press **Suggest a correction**. The report it prepares names the exact file and section. Or search the file for a few words of the English.

The file is made of sections, one per comment in the source:

```
### 85,86,87,88
> قال ابن عباس { فَأَتْبَعَ سَبَباً } يعني بالسبب المنزل
= Ibn ʿAbbās said: {So he followed a means}: meaning by the means a station.
> وقال قتادة ...
= Qatāda said: ...
~ The natural-English version of the paragraph above, as flowing prose.
@ سبب | sabab | a means, a way, a cord
```

| Line starts with | Meaning |
|---|---|
| `### 85,86` | A new section, covering these ayat |
| `> ` | One Arabic sentence (segment) |
| `= ` | The close English translation of the Arabic line just above it |
| `~ ` | The natural-English version of every segment since the last `~`; it ends the paragraph |
| `@ ` | A glossary word: `Arabic | transliteration | meaning`. These words get underlined in the text |
| `{ … }` | Inside Arabic or English: a quotation from the Qur'an (shown in colour) |

To fix a translation, change the `=` line (Close mode) or the `~` line (Natural mode). Don't add or remove `>` lines in a section that topics refer to without checking topics (see below); the build will tell you if a reference no longer fits.

A section with Arabic but missing `=` or `~` lines still builds. It shows on the site as Arabic with an "English in progress" note, and the build lists it as a warning.

## Fixing an ayah or its word-by-word

- `content/surahs/018/ayat.txt`: `number|Arabic|English`, one ayah per line.
- `content/surahs/018/wbw.txt`: `number|word:meaning|word:meaning|…`, in Arabic word order, with transliterations.

## Study notes (Tadabbur)

`content/surahs/018/notes/tadabbur.txt`:

```
### 85,86 | 53-54
- One note, in our own words.
- Another note.
```

The part after `|` is the page range in the book.

## Topics

`content/surahs/018/topics.txt`:

```
## 86 | "Setting in a ḥamiʾa spring"
? Did the sun really set in a spring, and which reading?
+ It only appeared so to him | Short note | h:ibnkathir@85:5-6 h:qurtubi@83:12 r:razi@83:4
```

- `## ayat | title` starts a topic; `?` is its question; each `+` line is one position.
- References: `h:` means the tafsir **holds** this view, `r:` means it only **reports** it. `ibnkathir@85:5-6` means "Ibn Kathir, the section starting at ayah 85, segments 5 to 6". Segments are the `>` lines, counted from 0 within the section. You can list several ranges: `h:razi@83:4,7-8`.
- The colours count how many Arabic tafaseer hold each view. The build checks that every reference points at real segments.

## Adding a new tafsir

1. Add an entry to `config/tafsirs.json`, for example:

   ```json
   {
     "key": "baghawi",
     "name": "Tafsir al-Baghawi",
     "ar": "معالم التنزيل",
     "author": "al-Baghawi",
     "died": "516 AH",
     "group": "Classical",
     "source": "altafsir.com",
     "url": "https://www.altafsir.com/Tafasir.asp?tMadhNo=0&tTafsirNo=13&tSoraNo={s}&tAyahNo={a}&tDisplay=yes&LanguageId=1",
     "kind": "text",
     "enabled": true,
     "countsInTopics": true
   }
   ```

   - `key` is the file name, lowercase with no spaces.
   - `url` is the "Arabic source" link. `{s}` becomes the surah number and `{a}` the ayah.
   - `group` sets the heading it's listed under (Classical, Modern, Study notes…).
   - Set `countsInTopics` to `false` for something that shouldn't count in the agreement colours.
   - The order of entries is the order on the site.
2. Create `content/surahs/018/tafsir/baghawi.txt` in the format above. It can start with the Arabic only; English can be added later.
3. Build. The tafsir appears for every surah that has a file for it.

To **hide** a tafsir without deleting anything, set `"enabled": false`. Topic references to it are skipped automatically.

To add an **outside link** (like Tafheem), add it to `config/external.json`.

## Adding a new surah

```
python3 tools/new_surah.py 19
```

This creates `content/surahs/019/` with:

- `ayat.txt`: one numbered line per ayah to fill in (`1|Arabic|English`);
- `surah.json`: add the rukuʿ end-ayat to `"ruku"` (e.g. `[15, 40, 50, 65, 82, 98]`). This groups the ayah dropdown and makes the Tafheem links work. If you leave it empty, the dropdown groups by tens and Tafheem links are hidden;
- empty `tafsir/`, `notes/` and `topics.txt`.

The surah goes live once `ayat.txt` is filled in. It shows as "In progress" on the home page until every tafsir section has English, then as "Complete". Word-by-word (`wbw.txt`) and topics are optional.

To make your own copy of Tadabbur loadable for the new surah, add `"ownCopy": {"tadabbur": {"volume": "Vol. 4"}}` to its `surah.json`.

## Site settings

`config/site.json` holds the title, tagline, footer paragraphs and the "Suggest a correction" setting (see README). Keys starting with `_` are notes for you and are ignored by the build.

## The page itself

The layout and behaviour live in `web/`: `index.html`, `assets/style.css` (colours and fonts are at the top as variables) and `assets/app.js`. You won't need to touch these for content changes.
