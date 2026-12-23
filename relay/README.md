# Quran Foundation relay (Cloudflare Worker)

The site's **Ahadith**, **Lessons & reflections** and **Quran.com related verses** load live from the
Quran Foundation API. The API needs a secret and can't be called from a browser, and its
Developer Terms don't allow saving its content into the site, so this small relay sits in between.
It keeps answers for at most 7 days.

## Set it up (about 10 minutes, free)

1. Sign up at https://dash.cloudflare.com (the free plan is enough).
2. Go to **Workers & Pages → Create → Create Worker**. Name it `comparative-tafseer` and click **Deploy**.
3. Click **Edit code**, delete what's there, paste the whole of `worker.js`, and click **Deploy**.
4. Open the Worker's **Settings → Variables and Secrets** and add:
   - `QF_CLIENT_ID`: type **Secret**, your production client ID
   - `QF_CLIENT_SECRET`: type **Secret**, your production client secret
   - `ALLOWED_ORIGINS`: type **Text**, the address your site is served from, e.g. `https://yourname.github.io`
     (several can be comma-separated; add `http://localhost:8765` to test locally)
5. Copy the Worker's address (like `https://comparative-tafseer.yourname.workers.dev`), put it in
   `config/site.json` as `"qfRelay"`, and rebuild (`python3 tools/build.py`).

Check it works: open `https://…workers.dev/hadith?key=18:10` in a browser. You should see JSON.

The panels only work on the real site. The claude.ai preview blocks outside requests.
