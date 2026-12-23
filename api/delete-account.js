// Deletes the signed-in person's account. Their notes and lectures go with it
// (the tables reference auth.users with ON DELETE CASCADE). Needs the secret
// key, which stays on the server and is never sent to the page.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const url = process.env.SUPABASE_URL;
  const pub = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !pub || !secret) return res.status(501).json({ error: 'account deletion is not configured' });
  const auth = req.headers.authorization || '';
  if (!/^Bearer [\w.-]+$/.test(auth)) return res.status(401).json({ error: 'not signed in' });
  // who is asking: Supabase checks the person's own session token
  const who = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: pub } });
  if (!who.ok) return res.status(401).json({ error: 'not signed in' });
  const user = await who.json();
  if (!user || !user.id) return res.status(401).json({ error: 'not signed in' });
  // new sb_secret_ keys go on the apikey header only; an older service_role JWT may also be sent as a bearer token
  const h = { apikey: secret };
  if (secret.startsWith('eyJ')) h.Authorization = `Bearer ${secret}`;
  const del = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: h });
  if (!del.ok) return res.status(502).json({ error: 'could not delete the account' });
  res.status(200).json({ ok: true });
};
