# Samiksha & Aryan · Reception site

Invitation page plus our own RSVP handler. No Netlify Forms or outside form services.
Every RSVP is saved to the project's private Vercel Blob store (a backup that is never lost), emailed to `RSVP_TO`, and the guest gets a confirmation email.
If email isn't set up yet, or Gmail fails, the RSVP is still saved and the guest still sees the thank-you.

## Files
- `index.html`: the invitation and RSVP page
- `api/rsvp.js`: the RSVP handler (a Vercel serverless function). It checks every field, blocks bots and spam bursts, then sends the emails.
- `scripts/export-rsvps.js`: downloads every saved RSVP into `rsvps.csv`
- `package.json`: dependencies (nodemailer, @vercel/blob)
- `vercel.json`: security headers

## One-time setup

### 1. Email sender: pick ONE

**Option A: Brevo (easiest, no app password).** Sign up free at brevo.com, verify your sender email (one click), then go to SMTP & API → API Keys → Generate. Set `BREVO_API_KEY` and `SENDER_EMAIL`.

**Option B: Gmail App Password**
1. The account needs 2-Step Verification on: myaccount.google.com → Security.
2. Go to myaccount.google.com/apppasswords, create one named "RSVP", and copy the 16-character code.

### 2. Vercel environment variables
Go to Project → Settings → Environment Variables and add:

| Name | Value |
|---|---|
| `BREVO_API_KEY` | (option A) Brevo API key |
| `SENDER_EMAIL` | (option A) the sender email you verified in Brevo |
| `GMAIL_USER` | the Gmail address that sends, e.g. `someone@gmail.com` |
| `GMAIL_APP_PASSWORD` | the 16-character app password |
| `RSVP_TO` | the email that receives RSVPs (comma-separate for more than one) |
| `BLOB_READ_WRITE_TOKEN` | added automatically by the connected Blob store `reception-rsvps` |
| `GUEST_COPY` | optional: `false` turns off the guest confirmation email |

After adding or changing these, redeploy (Deployments → ⋯ → Redeploy).

### 3. Test
Send one RSVP from the live site. You should see the thank-you, `RSVP_TO` gets the RSVP email, and the guest email gets the confirmation.
If it shows "didn't go through", check Vercel → the project → Logs for `/api/rsvp`. The log names the setting that's missing.

## Changing details
- Date and countdown time: `WEDDING_DATE` and `MUHURAT_IST` near the bottom of `index.html` (the time is in India time).
- Max guests: `MAX_GUESTS` in both `index.html` and `api/rsvp.js`.

## Seeing all RSVPs
- In the browser: Vercel → draxion → samiksha-aryan-recep → **Storage** → `reception-rsvps` → folder `rsvps/` (one file per RSVP, private, only visible to the account).
- As a spreadsheet: `vercel env pull .env.local && node --env-file=.env.local scripts/export-rsvps.js` writes `rsvps.csv`.
