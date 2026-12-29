# Western Area Closed 2027 (The Peter Murphy)

Event page, entry form, Stripe payments, thank-you page and organiser admin page.
Set up as its own Netlify site, separate from the schools site.

## 1. Put it on GitHub and Netlify

1. Upload everything in this folder to the `western-area-closed-2027` GitHub repository. Keep the `netlify` and `public` folders as they are.
2. In the new Netlify account, import that repository as a new project. The settings are already in `netlify.toml`, so leave the build command empty.

After that, every change on GitHub updates the site by itself.

Or, from a terminal, as with the Peninsula site:

    npm install -g netlify-cli     (only if you don't have it)
    cd western-area-closed-2027
    npm install
    netlify login
    netlify init                   (choose to create a NEW site)
    netlify deploy --prod

## 2. Add the settings

In Netlify, open this site's environment variables and add the ones you need.
Then deploy again. Never put these values in a file or on GitHub.

| Name | What it is |
|---|---|
| `ADMIN_SECRET` | Required. A long password you make up for `admin.html` |
| `STRIPE_SECRET_KEY` | Required. Starts `sk_test_` for testing, and `sk_live_` for real payments |
| `FREE_PLAYER_CODES` | Optional. A code that takes £25 off each entry, which is one player's single fee, for example `YOURCODE`. It can be used any number of times. Change or remove it here, then deploy, to stop it working |
| `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`, `EMAILJS_SERVICE_ID`, `EMAILJS_ENTRANT_TEMPLATE`, `EMAILJS_ORGANISER_TEMPLATE` | Optional, for confirmation emails. See step 4 |
| `NETLIFY_SITE_ID`, `NETLIFY_API_TOKEN` | Only if entries fail to save and the function log says `MissingBlobsEnvironmentError` |

**The entry form opens by itself once `STRIPE_SECRET_KEY` is in.** Until then it says online entry is not open yet, and nothing is sent or saved.

## 3. Stripe webhook

This marks an entry as paid even if the person closes the page straight after paying.

In Stripe, add a webhook endpoint (also called an event destination):

- Address: `https://YOUR-SITE.netlify.app/.netlify/functions/stripe-webhook`
- Event: `checkout.session.completed`

Do this in test mode, and again in live mode. You don't need the signing secret, because the site checks every payment with Stripe directly.

## 4. Confirmation emails (EmailJS)

1. Create two templates, one for entrants and one for the organiser. Set "To email" to `{{to_email}}` in both.
2. Use any of: `{{event_name}}` `{{entry_id}}` `{{parent_name}}` `{{parent_email}}` `{{parent_phone}}` `{{club}}` `{{county}}` `{{club_coach}}`
   `{{player_count}}` `{{player_lines}}` `{{spectators}}` `{{coach_request}}` `{{total_paid}}` `{{payment_info}}` `{{support_request}}`.
   `parent_name`, `parent_email` and `parent_phone` are the contact on the entry form. They keep the same names as the Peninsula site so its templates can be copied.
3. In EmailJS under Account > Security, allow API requests from non-browser applications.
4. Add the five EmailJS settings above. Organiser emails go to westernareaclosed@gmail.com (change it in `netlify/lib/email.mjs`).

If an email doesn't arrive, open the entry in admin. It shows any error from EmailJS, and "Send emails again" retries both.

Emails go out once an entry is paid, or when you mark it as paid in admin. EmailJS allows one a second, so the site sends them one at a time.

## 5. Test before sharing the link

- With the `sk_test_` key in, make an entry with two players and pay with Stripe's test card `4242 4242 4242 4242`, any future expiry date and any CVC. The total should be £50.
- Try a free player code. The total should drop by £25, which is one single entry.
- Check the entry shows as paid in `admin.html`, the emails arrive and the spreadsheet opens.
- Cancel the test entries in admin. Then switch to the `sk_live_` key, deploy again and add the live webhook.

While the test key is in, anyone with the link can make an entry without really paying. Don't share the link until the live key is in.

## 6. Running the event

- **Entries:** open `/admin.html`, enter the admin key and choose "Show entries". You can edit, mark as paid, cancel, or download the spreadsheet (one row per player for each age band, so a double entry has two rows).
- **Cancelling** an entry here does not refund it. Do refunds in Stripe.
- **Closing:** entries close by themselves at midnight UK time at the end of 12 April 2027. Someone already on the payment page at midnight has up to an hour from when it opened to finish paying.
- **Close early:** in `public/site.js` change `CLOSE_ENTRIES_NOW = false` to `true`, then deploy.
- **Weigh-in times:** if they change, edit `public/index.html` and `public/thankyou.html`, then deploy.
- **Fees, dates and categories:** the rules are in `public/site.js`. The wording on the pages is ordinary text, so change both.
- **After the event:** entries hold children's personal details. When they are no longer needed, delete the `western-area-closed-2027` store under Blobs in Netlify, along with downloaded spreadsheets and emails.
