insert into public.waruna_crm_contacts(id,phone,display_name,last_inbound_at,last_read_at) values
  ('00000000-0000-4000-8000-000000000101','+94770000101','Preview Guardian A',now()-interval '20 minutes',null),
  ('00000000-0000-4000-8000-000000000102','+94770000102','Preview Guardian B',null,null),
  ('00000000-0000-4000-8000-000000000103','+94770000103','Preview Guardian C',now()-interval '1 hour',now()-interval '30 minutes'),
  ('00000000-0000-4000-8000-000000000104','+94770000104','Preview Guardian D',null,null);

insert into public.waruna_crm_leads(id,contact_id,grade,class_type,source,status,follow_up_on,remarks) values
  ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000101',6,'online','whatsapp','follow_up',current_date,'Synthetic enquiry for inbox review.'),
  ('00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000102',8,'online','meta_lead_ads','interested',current_date+1,null),
  ('00000000-0000-4000-8000-000000000203','00000000-0000-4000-8000-000000000103',9,'physical','whatsapp','contacted',null,null),
  ('00000000-0000-4000-8000-000000000204','00000000-0000-4000-8000-000000000104',6,'online','office_import','pending',null,null);

insert into public.waruna_crm_messages(provider_id,contact_id,sent_at,kind,body,referral_id,referral_type) values
  ('wamid.review_inbox_a','00000000-0000-4000-8000-000000000101',now()-interval '20 minutes','text','Synthetic enquiry: Is the Grade 6 online class open for registration?','923450001','ad'),
  ('wamid.review_inbox_b','00000000-0000-4000-8000-000000000103',now()-interval '1 hour','text','Synthetic enquiry about Grade 9 physical classes.',null,null);

insert into public.waruna_crm_meta_lead_events(provider_id,page_id,form_id,status,contact_id,platform,ad_id,submitted_at,attempts) values
  ('923460001','923460002','923460003','captured','00000000-0000-4000-8000-000000000102','ig','923460004',now(),1),
  ('923460005','923460002','923460003','review',null,'fb',null,now(),1);
insert into public.waruna_crm_review_signals(batch_key,unresolved) values(repeat('a',64),1);
insert into public.waruna_crm_imports(performed_by,rows_submitted,leads_added) values('4bbc5536-5fc2-4443-8acb-ba3d59dfd06d',2,1);
insert into public.waruna_crm_consents(contact_id,recorded_by,decision,evidence) values
  ('00000000-0000-4000-8000-000000000104','4bbc5536-5fc2-4443-8acb-ba3d59dfd06d','opted_in','Synthetic consent solely for reviewing candidate counts.');

insert into public.waruna_crm_campaigns(id,grade,template_name,language,created_by) values
  ('00000000-0000-4000-8000-000000000301',6,'synthetic_registration_preview','en_US','4bbc5536-5fc2-4443-8acb-ba3d59dfd06d');
insert into public.waruna_crm_outbox(id,contact_id,kind,payload,status,created_by) values
  ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000101','text','{"body":"Synthetic preview reply. No WhatsApp message was sent."}','read','4bbc5536-5fc2-4443-8acb-ba3d59dfd06d');
