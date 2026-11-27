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
