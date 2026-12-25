/*
 * Export every saved RSVP to rsvps.csv (opens in Excel / Google Sheets).
 * Run from the project folder:  vercel env pull .env.local && node --env-file=.env.local scripts/export-rsvps.js
 */
const fs = require('fs');
const { list, get } = require('@vercel/blob');

(async () => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('BLOB_READ_WRITE_TOKEN missing: run `vercel env pull .env.local` first');
  const rows = [];
  let cursor;
  do {
    const page = await list({ prefix: 'rsvps/', cursor });
    for (const b of page.blobs) {
      const res = await get(b.url, { access: 'private' });
      const text = await new Response(res.stream).text();
      rows.push(JSON.parse(text));
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  rows.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = ['Received (IST),Name,Guests,Other guests,Email']
    .concat(rows.map((r) => [r.receivedIST, r.name, r.guests, (r.guestNames || []).join(', '), r.email].map(q).join(',')))
    .join('\n');
  fs.writeFileSync('rsvps.csv', csv);
  const total = rows.reduce((n, r) => n + Number(r.guests || 0), 0);
  console.log(`Exported ${rows.length} RSVPs (${total} guests) to rsvps.csv`);
})().catch((e) => { console.error('Export failed:', e.message); process.exit(1); });
