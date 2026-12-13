# Tafsir Reader

A static website for reading classical tafaseer in Arabic beside English: sentence by sentence or as flowing prose, with glossaries, a side-by-side compare view and a topics view that maps where the commentators agree.

Surat al-Kahf is complete (110 ayat, 9 tafaseer, Tadabbur study notes, 141 topics). The site is built so more surahs and tafaseer can be added one file at a time.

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
web/               the page itself (HTML, CSS, JavaScript)
tools/build.py     checks everything and writes the finished site to site/
tools/new_surah.py starts the folder for a new surah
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

See **EDITING.md** for how to fix a translation, add a tafsir or add a surah.

## Publishing

It is a plain static site: whatever is in `site/` after a build can go on any static host. Three good free options:

### Option 1: GitHub Pages (recommended if you want edits to go live automatically)

1. Create a GitHub repository and upload this folder to it (or `git push` it).
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. That's it. The included workflow (`.github/workflows/deploy.yml`) builds and publishes on every push to `main`. The site appears at `https://<your-name>.github.io/<repo-name>/`.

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

## Copyright

Before publishing publicly, note that two of the Arabic tafaseer are by authors who died within the last 70 years, so they may still be under copyright in many countries: **Fi Zilal al-Qur'an** (Sayyid Qutb, d. 1966) and **al-Tahrir wa'l-Tanwir** (Ibn ʿAshur, d. 1973). To hide one without deleting any work, set `"enabled": false` on it in `config/tafsirs.json` and rebuild. The topics view adjusts its counts automatically.

Tadabbur-i-Qur'an appears only as study notes in our own words; readers can load their own copy of the book, which stays in their browser. Tafheem and Bayan are linked, not copied.
