// Tells the page where Supabase is. The publishable (anon) key is public by
// design: the database's row-level security decides what each signed-in person
// can read. On GitHub Pages this file doesn't exist, so the page runs without accounts.
module.exports = (req, res) => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(404).json({ error: 'sync is not configured' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  // Password sign-in is always offered. Google and email links/resets need extra setup
  // (Google sign-in; an email service for Supabase), so they appear only when switched on here.
  const on = v => /^(1|on|true|yes)$/i.test(v || '');
  res.status(200).json({ supabaseUrl: url, supabaseAnonKey: key, auth: { google: on(process.env.AUTH_GOOGLE), email: on(process.env.AUTH_EMAIL) } });
};
