# Waruna Academy WhatsApp CRM

## Release scope

This branch adds inbound WhatsApp enquiry capture to the existing office dashboard. The deployment baseline was Waruna Academy production on GitHub main at `2624a6241c4af1a084a2bc66debc8b1a2fc02fcb`, Vercel project `warunarathnayake` and Supabase project `ftuuejtwsnuqfhanhxpu`. The existing registrations and office login remain in place. The WhatsApp CRM menu is hidden until `WHATSAPP_CRM_ENABLED=true`. Preview refuses to enable CRM with the standard production Supabase URL.

The release candidate handles signed inbound events, text and message-type history, basic unread tracking, lead classifications, follow-up dates, XLSX and CSV imports, contact-level consent events and basic reports. It displays registration candidates based on the lead's grade, class type and guardian phone. Staff must verify student identity before changing a lead status. A number can have separate grade and class leads. A contact import or inbound enquiry does not opt anyone into marketing.

Outbound replies, attachments, template synchronization, campaign approval and delivery, durable sending queue, realtime notifications, automatic registration linking, and authorized contact exports are still pending. No code in this branch sends messages or launches campaigns. Reports label office-entered registration statuses explicitly.

## Office use

1. Sign in to the existing Office dashboard and open **WhatsApp CRM**.
2. Filter by grade, class type, status or the last four phone digits. Open a lead for inbound history, classification and follow-ups. The last four digits can distinguish several contacts without placing full phone numbers in URLs.
3. If a guardian asks about another class, use **Add another class for this contact**. Confirm a registration match against the relevant existing office class view. One matching guardian number is not proof of student identity.
4. Use **Import contacts** with a CSV or XLSX file. Map the columns and check the detected class type for each worksheet. Preview and remove test rows from the source before confirming. Existing contact names, notes, statuses, registrations and consent survive repeat imports. The file is read in the browser and only validated rows are sent.
5. Record opt-in only after the guardian explicitly agrees to receive WhatsApp marketing. Record an opt-out in the same panel. These events apply to the phone across all associated classes.
6. Use **Reports** to count leads by grade, unique phone numbers and follow-ups. Date filters apply to lead creation in Asia/Colombo.

## Owner setup and verification

1. In [Meta for Developers](https://developers.facebook.com/apps/), open the Meta app owned by the Waruna Business Portfolio and select its WhatsApp use case. In [WhatsApp Manager](https://business.facebook.com/wa/manage/), confirm the Waruna WABA and the Phone Number ID for **+94 75 092 0250**. Use Meta's test number first. If the real number is already in the WhatsApp Business app, check whether Meta offers Coexistence for this account. Keep the existing app registered. If Meta requires disconnecting it, stop and ask the owner to decide. Complete verification or OTP entry in Meta only. [Meta WhatsApp platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)
2. After an isolated database has been set up through existing, authorized resources, configure Preview credentials there. Store the WABA ID, Phone Number ID, app secret and a generated webhook verify token under the matching server-only variable names in `.env.example`. Use the existing Supabase connection conventions. To enable the optional profile access check, enter a Meta access token with the documented WhatsApp management permission in Vercel. The version is configurable and defaults to Graph API v27.0. [Profile endpoint](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account-to-number-current-status/whatsapp_business_profile/) Keep secret values out of GitHub, chat and issue reports.
3. For a callback that Meta can reach, set the WhatsApp app's webhook callback to `https://<approved-test-host>/api/whatsapp/webhook` and enter the same verify token. Subscribe to the `messages` field and verify the app's subscription to the correct WABA. An authenticated or disabled Vercel Preview cannot accept callbacks directly. Do not remove preview protection or use live student data for a test.
4. Receive a message using a controlled Meta test account. Verify the office shows the message, correct number and grade entry, and that re-delivery creates neither a second message nor lead. The dashboard displays when a message was last captured. Real-number Coexistence, Meta credentials and business verification are unverified until confirmed in Meta.
5. Once provider testing, recovery readiness and owner approval are recorded, apply the reviewed CRM migration through Supabase. Then deploy the approved branch and configure the production callback at `https://waruna.ceyteq.online/api/whatsapp/webhook`. Verify both registration URLs, the staff login, and an owner-approved inbound test.

## Migration and recovery

The transaction creates CRM tables, indexes, RLS policies and RPC functions. It does not alter or backfill existing registrations or auth tables. Captured webhook data uses a service-role-only RPC. CRM records are readable only by the existing configured password office account under RLS. Office writes use authorized RPCs, and consent/import metadata records the authenticated actor. Signed webhook bytes are bounded and validated before parsing, and request bodies are excluded from application logging.

Prior to production, take and verify a private recoverable backup under the owner's release requirement. The local synthetic SQL tests are not a production backup. Stop activation if backup readiness cannot be verified or if the Meta number cannot be onboarded without disrupting mobile access.

For rollback, disable `WHATSAPP_CRM_ENABLED`, disconnect the CRM callback from the Meta test/production app as appropriate, and roll back the Vercel deployment to the prior approved release if required. Keep CRM tables intact to preserve already captured records. The existing registration routes do not depend on CRM tables. Before activation, agree on message retention and access review with staff.
