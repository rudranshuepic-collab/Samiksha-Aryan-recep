# Samiksha & Aryan · Reception site

Invitation page plus our own RSVP handler. No Netlify Forms or outside form services.
Every RSVP is emailed to `RSVP_TO`, and the guest gets a confirmation email.

## Files
- `index.html`: the invitation and RSVP page
- `api/rsvp.js`: the RSVP handler (a Vercel serverless function). It checks every field, blocks bots and spam bursts, then sends the emails.
- `package.json`: one dependency (nodemailer)
- `vercel.json`: security headers

## One-time setup

### 1. Gmail App Password (for the Gmail account that sends the emails)
1. The account needs 2-Step Verification on: myaccount.google.com → Security.
2. Go to myaccount.google.com/apppasswords, create one named "RSVP", and copy the 16-character code.

### 2. Vercel environment variables
Go to Project → Settings → Environment Variables and add:

| Name | Value |
|---|---|
| `GMAIL_USER` | the Gmail address that sends, e.g. `someone@gmail.com` |
| `GMAIL_APP_PASSWORD` | the 16-character app password |
| `RSVP_TO` | the email that receives RSVPs (comma-separate for more than one) |
| `GUEST_COPY` | optional: `false` turns off the guest confirmation email |

After adding or changing these, redeploy (Deployments → ⋯ → Redeploy).

### 3. Test
Send one RSVP from the live site. You should see the thank-you, `RSVP_TO` gets the RSVP email, and the guest email gets the confirmation.
If it shows "didn't go through", check Vercel → the project → Logs for `/api/rsvp`. The log names the setting that's missing.

## Changing details
- Date and countdown time: `WEDDING_DATE` and `MUHURAT_IST` near the bottom of `index.html` (the time is in India time).
- Max guests: `MAX_GUESTS` in both `index.html` and `api/rsvp.js`.
