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

### 2027 online class registration

- Public registration: `/online-registration`. Office: `/admin/online-registrations` via the existing `/admin` login. Export is UTF-8 CSV for Excel.
- Apply `20261209160033_online_class_registrations.sql` in an isolated database after the existing office setup migration. It adds online records, invitation overrides and rate counters. Existing registrations and office accounts stay in place.
- Before the production migration, verify a recent backup or PITR in Supabase Dashboard and rehearse restoration into an isolated instance. Verify which components the recovery point covers, record its timestamp, and have the rollback deployment and access owner available. Roll back a release by disabling `ONLINE_REGISTRATION_ENABLED` and restoring the prior deployment. Keep any captured registrations for reconciliation under office access.
- Configure `ONLINE_REGISTRATION_WRITE_TOKEN` as 96 hexadecimal characters from 48 random bytes. Insert only its SHA-256 digest into `online_registration_private.online_registration_credentials.token_hash` via the privileged SQL connector. Keep the token in the deployment's sensitive server environment. This credential authorizes the enrollment RPC only. Set `ONLINE_REGISTRATION_RATE_SECRET` (at least 32 random characters) and `ONLINE_WHATSAPP_INVITES` (JSON object keyed by grade, values are the owner-supplied invitation URLs). Office staff can override individual grades from the authenticated dashboard. Enable the feature only after the migration, invitations and office login are verified.
- Preview must use an isolated Supabase instance if enabled. Keep public launch invitations out of synthetic tests. Use synthetic invites and accounts for testing. A preview connected to the production Supabase host fails closed for the online module.
- Set `ONLINE_CALENDAR_URL` to the owner-approved HTTPS link when available. Optionally set `ONLINE_CLASS_START_DATES` to a JSON object of confirmed first dates in `YYYY-MM-DD`, with keys formed as grade and group (e.g. `"6-0"` or `"10-2"`). A date must match its scheduled weekday. Downloads add a single confirmed session in Asia/Colombo.
- Keep exports within the authorized office team. The form collects a town or locality instead of a street address. Configure a retention schedule with the office owner before public intake. Status marks office workflow only. WhatsApp membership is confirmed in WhatsApp.
