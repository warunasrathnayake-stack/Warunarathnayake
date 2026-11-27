# Waruna Science

A small Next.js site for Sinhala-medium science classes in Kandy and Pilimathalawa. Home, About, Classes, Gallery and Contact are separate routes.

## Run locally

```sh
npm ci
npm run dev
```

## Lead storage

Apply the SQL migrations in `supabase/migrations` to the intended Supabase project. Set `SUPABASE_URL` and the server-only `SUPABASE_SECRET_KEY` in `.env.local`. Keep the secret out of GitHub and public variables. The enquiry form records a parent or guardian's consent and contact details. Repeated submissions for the same phone, grade and venue retain the original enquiry. With no configuration, the form displays the public enquiry phone number when submission fails.

The separate class-updates form records consenting email subscribers in `class_update_subscribers`. It does not send email. Both tables deny direct access to the public API roles.

For a Facebook post or ad, use the deployed site's `/contact?utm_source=facebook#enquiry` URL. The form marks those enquiries as Facebook referrals. Existing Facebook Instant Forms are managed separately.

## Cloudflare Workers

Authenticate Wrangler in the intended Cloudflare account before deploying the configured `waruna-science` Worker. Configure `SUPABASE_URL` in the Worker's runtime variables and add `SUPABASE_SECRET_KEY` as a Worker secret. Build with `npm run worker:build` and deploy with `npm run worker:deploy`. The local Worker preview command is `npm run worker:preview`.

## Registration campaigns and office dashboard

Share `/register?utm_source=whatsapp` on WhatsApp or use `utm_source=facebook` for Facebook. The registration flow saves to Supabase before showing the WhatsApp handoff. WhatsApp receives only the grade and reference number.

Apply the registration SQL migration and provision the SHA-256 digest of a random server-only token in `private.waruna_registration_credentials`. Set `REGISTRATION_WRITE_TOKEN`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_URL` in the runtime. Only the write RPC accepts the token. Keep it out of the repository and client bundle.

For the office dashboard at `/admin`, set `OFFICE_SITE_URL` to the production site origin. In Supabase Auth URL Configuration, add the exact HTTPS URL `https://waruna.ceyteq.online/admin/callback` as an allowed redirect. Email sign-in requires working Supabase email delivery. The dashboard and database access policy allow only the verified Waruna office email.

### Office password setup

For password-based office access, deploy the `waruna-office-setup` Supabase function and apply the office setup migration. Store the exact office username in the server-only `OFFICE_LOGIN_EMAIL` variable. An operator inserts a SHA-256 hash of a random, expiring one-time token and the same username into the private setup table. Share the original setup token only with the authorized operator, as a link fragment on `/admin/setup`. The operator generates or chooses a password there. The Edge Function consumes the setup token and provisions the account in Supabase Auth.
