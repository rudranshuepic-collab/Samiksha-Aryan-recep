/*
 * Reception RSVP endpoint (Vercel serverless function).
 * POST /api/rsvp  { name, email, guests, guestNames[], website }
 * Emails every RSVP to RSVP_TO and a confirmation copy to the guest.
 *
 * Environment variables (set in Vercel > Project > Settings > Environment Variables):
 *   GMAIL_USER          Gmail address that sends the emails (e.g. someone@gmail.com)
 *   GMAIL_APP_PASSWORD  16-character Google App Password for that Gmail (not the normal password)
 *   RSVP_TO             Where RSVPs are delivered (comma-separate for several addresses)
 *   GUEST_COPY          optional, "false" to stop sending guests a confirmation
 *   MAIL_TRANSPORT      dev only: "json" prints emails instead of sending
 */
const nodemailer = require('nodemailer');

const EVENT = {
  couple: 'Samiksha & Aryan',
  title: 'Reception',
  date: '29 January 2027',
  venue: 'The NOX, 36th Floor, The Westin Mumbai Powai Lake',
};
const MAX_GUESTS = 4;
const RATE_LIMIT = { windowMs: 10 * 60 * 1000, max: 6 };
const hits = new Map();

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_LIMIT.windowMs);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > RATE_LIMIT.max;
}

function validate(body) {
  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const guests = Number.parseInt(body.guests, 10);
  const rawNames = Array.isArray(body.guestNames) ? body.guestNames : [];
  if (!name) return { error: 'Add your name.' };
  if (!EMAIL_RE.test(email)) return { error: 'Enter a valid email.' };
  if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) return { error: 'Choose between 1 and ' + MAX_GUESTS + ' guests.' };
  const guestNames = rawNames.slice(0, guests - 1).map((n) => clean(n, 80));
  if (guestNames.length !== guests - 1 || guestNames.some((n) => !n)) return { error: 'Add a name for every guest.' };
  return { value: { name, email, guests, guestNames } };
}

function transport() {
  if (process.env.MAIL_TRANSPORT === 'json') return nodemailer.createTransport({ jsonTransport: true });
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '') },
  });
}

function hostEmail(r, when) {
  const all = [r.name].concat(r.guestNames);
  const rows = [
    ['Name', r.name],
    ['Guests attending', String(r.guests)],
    ['All guests', all.join(', ')],
    ['Email', r.email],
    ['Received', when],
  ];
  const html = `<div style="font-family:Georgia,serif;color:#1b2235;max-width:520px">
  <p style="font-size:13px;letter-spacing:2px;color:#9a7b3f;margin:0 0 6px">NEW RSVP · ${esc(EVENT.couple.toUpperCase())} · ${esc(EVENT.title.toUpperCase())}</p>
  <h2 style="font-weight:normal;margin:0 0 16px">${esc(r.name)} is coming${r.guests > 1 ? ' with ' + (r.guests - 1) + (r.guests > 2 ? ' guests' : ' guest') : ''}</h2>
  <table cellpadding="8" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px">
  ${rows.map(([k, v]) => `<tr><td style="border-bottom:1px solid #e6dcc8;color:#7a6a4f;width:38%">${esc(k)}</td><td style="border-bottom:1px solid #e6dcc8">${esc(v)}</td></tr>`).join('')}
  </table>
  <p style="font-family:Arial,sans-serif;font-size:12px;color:#8a8a8a;margin-top:16px">Reply to this email to write to ${esc(r.name)} directly.</p></div>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  return { subject: `Reception RSVP: ${r.name} (${r.guests} ${r.guests > 1 ? 'guests' : 'guest'})`, html, text };
}

function guestEmail(r) {
  const all = [r.name].concat(r.guestNames).join(', ');
  const html = `<div style="font-family:Georgia,serif;color:#1b2235;max-width:520px">
  <p style="font-size:13px;letter-spacing:2px;color:#9a7b3f;margin:0 0 6px">${esc(EVENT.couple.toUpperCase())} · ${esc(EVENT.title.toUpperCase())}</p>
  <h2 style="font-weight:normal;margin:0 0 14px">Thank you, ${esc(r.name)}. Your RSVP is received.</h2>
  <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">We have you down for <b>${r.guests} ${r.guests > 1 ? 'guests' : 'guest'}</b>: ${esc(all)}.</p>
  <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6"><b>${esc(EVENT.date)}</b><br>${esc(EVENT.venue)}</p>
  <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">We can't wait to celebrate with you.</p></div>`;
  const text = `Thank you, ${r.name}. Your RSVP is received.\nGuests (${r.guests}): ${all}\n${EVENT.date}\n${EVENT.venue}\nWe can't wait to celebrate with you.`;
  return { subject: `Your RSVP for ${EVENT.couple}'s reception`, html, text };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false }); }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false, error: 'Something went wrong. Please try again.' });

  if (body.website) return res.status(200).json({ ok: true }); // honeypot: quietly ignore bots

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return res.status(429).json({ ok: false });

  const v = validate(body);
  if (v.error) return res.status(400).json({ ok: false, error: v.error });
  const r = v.value;

  const dev = process.env.MAIL_TRANSPORT === 'json';
  const from = process.env.GMAIL_USER;
  const to = process.env.RSVP_TO;
  if (!dev && (!from || !process.env.GMAIL_APP_PASSWORD || !to)) {
    console.error('RSVP not sent: GMAIL_USER, GMAIL_APP_PASSWORD or RSVP_TO is missing');
    return res.status(500).json({ ok: false });
  }

  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const mailer = transport();
  const sender = `"${EVENT.couple} RSVP" <${from || 'dev@example.com'}>`;
  try {
    const h = hostEmail(r, when);
    const sent = await mailer.sendMail({ from: sender, to: to || 'host@example.com', replyTo: r.email, subject: h.subject, html: h.html, text: h.text });
    if (dev) console.log('HOST_MAIL ' + sent.message);
  } catch (err) {
    console.error('RSVP email failed:', err && err.message);
    return res.status(502).json({ ok: false });
  }

  if (process.env.GUEST_COPY !== 'false') {
    try {
      const g = guestEmail(r);
      const sent = await mailer.sendMail({ from: sender, to: r.email, subject: g.subject, html: g.html, text: g.text });
      if (dev) console.log('GUEST_MAIL ' + sent.message);
    } catch (err) {
      console.error('Guest confirmation failed (RSVP itself was delivered):', err && err.message);
    }
  }

  return res.status(200).json({ ok: true });
};
