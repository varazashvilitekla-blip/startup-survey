// Vercel serverless function: validates a survey response and forwards it to Google Apps Script.
// Required environment variables (Vercel → Project → Settings → Environment Variables):
//   APPS_SCRIPT_URL – the Apps Script web app URL (ends with /exec)
//   SHARED_SECRET   – the same random string saved in Apps Script → Script properties

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY = 60000;

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  const url = process.env.APPS_SCRIPT_URL;
  const secret = process.env.SHARED_SECRET;
  if (!url || !secret) {
    return res.status(500).json({ ok: false, error: 'server_not_configured' });
  }

  let body = req.body;
  try {
    if (typeof body === 'string') body = JSON.parse(body);
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid_json' });
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'invalid_body' });
  }
  if (JSON.stringify(body).length > MAX_BODY) {
    return res.status(413).json({ ok: false, error: 'too_large' });
  }

  // Honeypot: real people never fill this hidden field.
  if (body.website) return res.status(200).json({ ok: true });

  const c = body.contact || {};
  const contact = {
    name: String(c.name || '').trim().slice(0, 100),
    surname: String(c.surname || '').trim().slice(0, 100),
    email: String(c.email || '').trim().slice(0, 200),
    consent: c.consent === true
  };
  // Email is optional: empty is fine, but if given it must look like an email.
  if (!contact.name || !contact.surname || (contact.email && !EMAIL_RE.test(contact.email)) || !contact.consent) {
    return res.status(400).json({ ok: false, error: 'invalid_contact' });
  }

  const a = body.answers;
  if (!a || typeof a !== 'object' || Array.isArray(a)) {
    return res.status(400).json({ ok: false, error: 'invalid_answers' });
  }
  const keys = Object.keys(a);
  if (keys.length === 0 || keys.length > 150) {
    return res.status(400).json({ ok: false, error: 'invalid_answers' });
  }
  const answers = {};
  for (const k of keys) {
    answers[String(k).slice(0, 300)] = String(a[k] ?? '').slice(0, 5000);
  }

  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret,
        submittedAt: new Date().toISOString(),
        contact,
        answers
      }),
      redirect: 'follow'
    });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!data || !data.ok) {
      console.error('Apps Script error', r.status, text.slice(0, 500));
      return res.status(502).json({ ok: false, error: 'storage_failed' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Forwarding failed', err);
    return res.status(502).json({ ok: false, error: 'storage_unreachable' });
  }
};
