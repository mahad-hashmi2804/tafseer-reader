# Accounts and synced notes (the Vercel version)

The same code runs two sites:

| | GitHub Pages | Vercel |
|---|---|---|
| Reading, compare, topics, search, lectures | ✓ | ✓ |
| Notes and lectures kept in the browser, with Export / Import | ✓ | ✓ |
| Sign in, notes and lectures synced across devices | – | ✓ |
| "Delete my account" | – | ✓ |

The page asks `api/config` whether this site has accounts. GitHub Pages has no such address, so it simply runs without them. Nothing in the repository is secret: the secret key lives only in Vercel's settings.

Setting up takes about 20 minutes (sections 1–4, 6 and 7). Section 5, an email service and Google sign-in, can wait.

---

## 1. Supabase: the database and sign-in (10 minutes)

1. Go to **supabase.com** → sign up → **New project**. Pick a name (e.g. `comparative-tafseer`), a strong database password (save it in your password manager) and the region nearest you (e.g. *South Asia (Mumbai)*). Wait a minute for it to start.
2. Left menu → **SQL Editor** → **New query**. Open `supabase/schema.sql` from this repository, paste all of it, click **Run**. It should say *Success. No rows returned*. (Running it again later is safe.)
3. Left menu → **Project Settings → API Keys**. Keep this tab open; you need three things for Vercel:
   - **Project URL**, like `https://abcdefgh.supabase.co` (shown under Project Settings → Data API, or on the project's home page)
   - **Publishable key**, starting `sb_publishable_` (or the older *anon* key)
   - **Secret key**, starting `sb_secret_` (or the older *service_role* key). Treat this like a password: it goes only into Vercel, never into the repository or a chat.

## 2. Vercel: the site (5 minutes)

1. Go to **vercel.com** → sign up with GitHub → **Add New… → Project** → pick this repository → **Import**.
2. **Framework Preset: Other.** Leave the build settings alone; `vercel.json` already says to run `python3 tools/build.py` and publish `site/`.
3. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | the publishable (or anon) key |
   | `SUPABASE_SECRET_KEY` | the secret (or service_role) key |

4. **Deploy.** Note the address it gives you, e.g. `https://comparative-tafseer.vercel.app`. From now on every push to `master` updates both this site and GitHub Pages (Vercel follows the repository's default branch: check Vercel → Settings → Git → Production Branch says `master`).

## 3. Tell Supabase where the site lives (2 minutes)

Supabase → **Authentication → URL Configuration**:

- **Site URL:** your Vercel address, e.g. `https://comparative-tafseer.vercel.app`
- **Redirect URLs → Add URL:** `https://comparative-tafseer.vercel.app/**` (and the same for a custom domain if you add one later)

Without this, sign-in links and Google sign-in send people to the wrong place.

## 4. Email: check whether it already works (2 minutes)

Supabase's documentation says its built-in email only reaches members of your Supabase team, but some projects deliver to any address (for example if the project or organisation already has custom SMTP). Test yours:

1. Leave **Authentication → Sign In / Providers → Email → Confirm email** on.
2. On the Vercel site, create an account with an address that is **not** on your Supabase team.
3. **If the confirmation email arrives**, email works: add the Vercel variable `AUTH_EMAIL` = `on` and redeploy, so the sign-in panel also offers "Email me a sign-in link" and "Forgot password?". Keep an eye on Authentication → Rate Limits if many people sign up at once.
4. **If it doesn't arrive**, either set up an email service (section 5) or turn **Confirm email** off so password accounts work without it.

Without `AUTH_EMAIL`, the site offers **email and password** only, plus **Change password** once signed in.

## 5. Later: email service and Google sign-in (optional)

When you want them, set them up, then add these Vercel environment variables and redeploy:

| Variable | Shows |
|---|---|
| `AUTH_EMAIL` = `on` | "Email me a sign-in link" and "Forgot password?" (needs an email service) |
| `AUTH_GOOGLE` = `on` | "Continue with Google" (needs the Google setup) |

**Email service (Brevo, works without owning a domain):**
1. brevo.com → sign up → **Senders, Domains & Dedicated IPs → Senders → Add a sender**, and verify the address emails should come from.
2. **SMTP & API → SMTP** → note the server, port, login, and **Generate a new SMTP key**.
3. Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP** → fill in sender email and name ("Comparative Tafseer"), host, port (587), username (the Brevo login) and password (the SMTP key) → **Save**.
4. Turn **Confirm email** back on if you turned it off.

If you own a domain, Resend or Postmark give better delivery. Emails from a free address can land in spam.

**Google:**
1. **console.cloud.google.com** → create a project (any name).
2. **APIs & Services → OAuth consent screen** (also called *Google Auth Platform → Branding*): External; app name *Comparative Tafseer*; your email as support and developer contact. Under **Audience**, **Publish app** so anyone can sign in.
3. **Credentials → Create credentials → OAuth client ID** → *Web application*: **Authorized JavaScript origins** = your Vercel address; **Authorized redirect URIs** = `https://<your-project>.supabase.co/auth/v1/callback` (Supabase shows this exact address on its Google provider page).
4. Supabase → **Authentication → Sign In / Providers → Google** → enable → paste the Client ID and Client secret → **Save**.

## 6. The Quran Foundation relay

Ahadith, Reflections and the curated related verses come through your Cloudflare relay, which only answers sites on its allowed list. Cloudflare → Workers → `comparative-tafseer` → **Settings → Variables** → edit `ALLOWED_ORIGINS` and add the Vercel address, separated by a comma from the GitHub Pages one, e.g.

```
https://yourname.github.io,https://comparative-tafseer.vercel.app
```

Save and deploy.

## 6b. Problem reports, shared lectures and passage notes (December 2026 update)

If you set up Supabase before December 2026, run one more file: Supabase → **SQL Editor** → **New query** → paste all of `supabase/upgrade-2026-12.sql` → **Run**. (New setups get it as part of `schema.sql`.) It adds:

- **reports**: readers' "Report a problem" messages (signed in or not, with length and hourly limits). Nobody can read them except people listed in the `admins` table. To read them yourself: Supabase → Authentication → Users, copy your user id, then in the SQL Editor run `insert into public.admins values ('<your user id>');` and look at the `reports` table in the Table Editor.
- **shared_lectures**: read-only links to a lecture (Lecture → Share link). Anyone with the link can open it; the owner can revoke it.
- **notes on single passages**: widens the check on `notes.k` so it also accepts passage keys like `18:9:tabari:3`. Until you run it, ayah notes keep syncing but passage notes stay in the browser (sync shows an error for them).

Collections need nothing new: they sync as lectures (they count towards the 200-lecture limit).

Optional: put an address in `config/site.json` → `"reportEmail"` so readers on sites without accounts (GitHub Pages) get a **Send by email** button for their reports.

## 7. Check it works

1. Open the Vercel site. There's a new **person icon** in the top bar (it doesn't appear on GitHub Pages).
2. **Create account** with email and password (confirm from the email if confirmation is on) → you're signed in. The icon gets a **green dot**.
3. Write a note on an ayah (Study → My notes) and add something to a lecture.
4. Open the site on your phone, sign in with the same account: the note and lecture appear. Edit the note there; on the computer, press **Sync now** in the account panel (or just wait under a minute, or switch tabs and back).
5. Once you've switched them on: try **Continue with Google** and **Forgot password?** once each.

The dot on the person icon: **green** = in sync, **amber** = changes waiting (offline, or about to send), **red** = something failed (the panel says what).

---

## How it behaves

- **The browser keeps working copies.** Reading, notes and lectures work offline; changes go up when you're back online.
- **Newest wins, item by item.** Each note (one per ayah) and each lecture remembers when it was last changed. If two devices change the same note, the later edit is kept. Different notes never overwrite each other.
- **First sign-in on a device** merges what that browser already had into your account; nothing is thrown away.
- **Signing out** leaves your notes in that browser unless you tick *also remove my notes and lectures from this browser* (do that on shared computers).
- **Delete my account** removes the account and every synced note and lecture.
- **Limits per person** (because sign-up is open): 3,000 notes, 200 lectures, about 10 MB of notes and 20 MB of lecture material.
- **Export / Import** (Settings → Your notes and lectures) works on both sites and merges by the same newest-wins rule.

## Costs and upkeep

- Supabase and Vercel free plans cover this comfortably. **Supabase pauses free projects after about a week with no activity**: if nobody uses the site for a while, sign-in stops until you press *Restore* in the Supabase dashboard (your data is kept). Regular use keeps it awake.
- Your users' email addresses and notes are now personal data you hold. Keep the Supabase account protected with a strong password and two-factor sign-in, and don't share the secret key.
- If the secret key ever leaks: Supabase → API Keys → create a new secret key, put it in Vercel, redeploy, delete the old one.

## Files involved

| File | What it does |
|---|---|
| `supabase/schema.sql` | Tables for notes and lectures, read-only-your-own-rows rules, size limits, the `sync_push` function, plus reports and shared lectures |
| `supabase/upgrade-2026-12.sql` | Just the reports and shared-lecture tables, for databases set up earlier |
| `api/config.js` | Tells the page the Supabase address and publishable key (Vercel only) |
| `api/delete-account.js` | Deletes the signed-in person's account using the secret key (Vercel only) |
| `vercel.json` | Build settings and caching for Vercel |
| `web/assets/vendor/supabase.js` | Supabase's browser library (MIT licence), loaded only when `api/config` answers |
| `web/assets/app.js` | `SYNC` (the sync engine), the account panel, Export / Import |
