# Classical Arabic lexicons (root pages)

Five classical lexicons shown on the **Meaning & lexicons** tab of root pages, beside Lane's Lexicon. Only the
entries for the 1,651 roots that occur in the Qurʾan (as listed by the Quranic Arabic Corpus) are kept.

| Folder | Work | Printed edition the volume/page numbers follow | OpenITI file used | Qurʾanic roots |
|---|---|---|---|---|
| `maqayis/` | *Maqāyīs al-Lugha*, Ibn Fāris (d. 395/1004) | ed. ʿAbd al-Salām Muḥammad Hārūn, Dār al-Fikr, 1399/1979, 6 vols. | `0395IbnFarisQazwini.MucjamMaqayis.Shamela0021710-ara1` | 1,582 |
| `mufradat/` | *al-Mufradāt fī Gharīb al-Qurʾān*, al-Rāghib al-Iṣfahānī (d. c. 502/1108) | ed. Ṣafwān ʿAdnān al-Dāwūdī, Dār al-Qalam / al-Dār al-Shāmiyya, 1412/1992, 1 vol. | `0502RaghibIsbahani.Mufradat.Masaha003644-ara1` | 1,538 |
| `umda/` | *ʿUmdat al-Ḥuffāẓ*, al-Samīn al-Ḥalabī (d. 756/1355) | ed. Muḥammad Bāsil ʿUyūn al-Sūd, Dār al-Kutub al-ʿIlmiyya, 1417/1996, 4 vols. | `0756IbnYusufSaminHalabi.CumdatHuffaz.Sham19Y0017829-ara1` | 1,589 |
| `lisan/` | *Lisān al-ʿArab*, Ibn Manẓūr (d. 711/1311) | Dār Ṣādir, Beirut, 3rd ed. 1414/1993–4, 15 vols. | `0711IbnManzurIfriqi.LisanCarab.Shamela0001687-ara1.mARkdown` | 1,648 |
| `taj/` | *Tāj al-ʿArūs*, al-Zabīdī (d. 1205/1790) | Kuwait edition (several editors), Dār al-Hidāya, 40 vols. | `1205MurtadaZabidi.TajCarus.Shamela0007030-ara1` | 1,644 |

The full source URLs are in `lexicons.json` (`sources`).

## Licence

The texts come from **OpenITI** (Open Islamicate Texts Initiative, KITAB project), https://github.com/OpenITI,
release DOI 10.5281/zenodo.3082463, published under **CC BY-NC-SA 4.0**
(https://creativecommons.org/licenses/by-nc-sa/4.0/): attribution, no commercial use, and derivatives under the same
licence. **Translations of these texts made for this site are derivatives and are shared under CC BY-NC-SA 4.0 too.**
The works themselves are premodern; the digital texts follow the printed editions above. Editors' footnotes and
introductions are not included.

## Files

- `lexicons.json`: what the cards say (titles, author, tags, tip, description for the Sources page, edition,
  citation template, reasons for known gaps), the "How to use these lexicons" guide, and the licence notice. Edit freely.
- `<key>/entries.json`: the text, one root per line: `{root: [{head, vol, page, vol_end, page_end, text, via?}]}`.
  `text` has one paragraph per line. `via` means the lexicon has no entry of its own for the root and the text is the
  entry of the root named (e.g. رضو → رضي); the site says "This text is printed under …". Do not edit by hand:
  regenerate (below).
- `<key>/parsed-meta.json`: the parser's statistics and the Qurʾanic roots it did not find.
- `<key>/en/<root>.txt` (none yet): English for one root, in the site's segment format, picked up by the next build:

  ```
  #! status: ai
  ### 1
  > الراء والحاء والميم أصل واحد ...
  = Rāʾ, ḥāʾ and mīm form one root, meaning tenderness ...
  ```
  `### N` picks the Nth entry when a root has several; `>` lines are optional and only checked against the paragraph;
  `=` lines are matched to the entry's paragraphs in order (the build warns on a mismatch). A paragraph with no `=`
  line shows "No English for this paragraph yet". `#! status:` takes the site's statuses (ai, checked, sampled,
  reviewed, revised). A sample is in `tests/fixtures/lexicons/maqayis/en/رحم.txt` (test only, not shipped).

## Regenerating

The parsers are in `tools/lexicons/` (`lexlib.py` and `parse_<key>.py`). They read the OpenITI files (not in this
repository; folder `$LEX_RAW`, default `/home/claude/work/lexicons/raw`) and the site's root list
(`site/data/roots/index.json`, so build the site once first), and write `$LEX_OUT`
(default `/home/claude/work/lexicons/parsed-fixed`):

```
for k in maqayis mufradat umda lisan taj; do python3 -I tools/lexicons/parse_$k.py; done
python3 tools/make_lexicons.py          # → content/shared/lexicons/<key>/entries.json
python3 tools/build.py                  # → site/data/lex/
```

`make_lexicons.py` drops empty entries and scraps under 40 characters when the root has a real entry.

## Parsing: what was fixed, what remains

Fixed in this version (see the comments in the parsers):
- ʿUmda: a root header run onto the end of the previous line (شعر); headers ending in ؛ or ، (روح, هلك); the entry
  for عفو headed "ع ف ر" by a misprint. Eleven more Qurʾanic roots now have their own entry, and the entries they were
  buried in (شعب, هلع, عفر …) no longer carry them.
- Tāj: Shamela set some words of the text as headings, cutting them out of their sentence. The original parser dropped
  those lines (losing the letters) or took them for root headers (splitting an entry in the wrong place). They are now
  put back into the sentence (157 places). Spelled-out headers ("ر ك س") are always headers; headers the digital text
  left as plain lines ("أخر", "كون") are recovered; two-letter headers of doubled roots (أم, ك م, من, ه ل) are
  accepted, so أمم, كمم, منن and هلل have their own entries again.
- Leftover markup ("م</span>"), a repeated header line, stray asterisks after quotations, and the lost ﷺ sign
  ("[ ]") are cleaned at build time.

Remaining:
- Tāj has no entry found for بسم, صرخ, ضيز, عضو, كوكب, هاء, هات; Lisān for صلصل, هاء, هات.
- A put-back word can lack a space where the digital text had one ("رضيالله").
- `via` entries are the right entry but are about the twin root; they are labelled, not rewritten.
- Maqāyīs, the Mufradāt and the ʿUmda genuinely leave out some roots (69, 112 and 61); known reasons are given on the card.
- Each lexicon's last entry may contain the book's closing lines.
