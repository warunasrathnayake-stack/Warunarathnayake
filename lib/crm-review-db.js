import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { reviewEmail, reviewMode, reviewUser } from "./crm-review-mode.mjs";

const migrations = [
  "202611270003_create_waruna_registrations.sql",
  "202611270004_create_waruna_office_setup.sql",
  "20261209160033_online_class_registrations.sql",
  "20261210033000_online_registration_codes.sql",
  "20261210044500_online_payment_status.sql",
  "20261210160000_whatsapp_crm_inbox.sql",
  "20261210180000_whatsapp_crm_messaging.sql",
  "20261210200000_waruna_crm_meta_lead_ads.sql",
  "20261210210000_waruna_crm_conversation_assignments.sql",
];
const tables = new Set([
  "waruna_crm_contacts","waruna_crm_leads","waruna_crm_messages","waruna_crm_imports",
  "waruna_crm_consents","waruna_crm_outbox","waruna_crm_campaigns","waruna_crm_connection_checks",
  "waruna_crm_meta_lead_events","waruna_crm_review_signals","waruna_crm_conversation_assignments",
]);
const procedures = new Set([
  "waruna_crm_edit_lead","waruna_crm_mark_read","waruna_crm_add_class_lead","waruna_crm_record_consent",
  "waruna_crm_import_contacts","waruna_crm_ack_review","waruna_crm_report","waruna_crm_delivery_report",
  "waruna_crm_registration_candidates","waruna_crm_link_online","waruna_crm_flag_test","waruna_crm_campaign_count",
]);
const identifier = /^[a-z_][a-z_0-9]*$/;
const currentReview = Symbol.for("waruna.crm.synthetic.preview");

async function loadSeed() {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      grant usage on schema auth to anon,authenticated,service_role;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
      $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    `);
    for (const file of migrations) {
      await db.exec(await readFile(join(process.cwd(),"supabase","migrations",file),"utf8"));
    }
    await db.query("insert into private.waruna_office_setup(email,token_hash,expires_at,completed_at) values($1,''::bytea,now(),now())",[reviewEmail]);
    await db.exec(await readFile(join(process.cwd(),"supabase","preview","crm-seed.sql"),"utf8"));
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

async function readAsOffice(callback) {
  if (!reviewMode()) throw new Error("Preview database disabled");
  globalThis[currentReview] ??= loadSeed().catch((error) => {
    delete globalThis[currentReview];
    throw error;
  });
  const db = await globalThis[currentReview];
  return db.transaction(async (transaction) => {
    await transaction.exec("set local role authenticated");
    await transaction.query("select set_config('request.jwt.claims',$1,true)",[
      JSON.stringify({ email:reviewEmail,sub:reviewUser,is_anonymous:false }),
    ]);
    return callback(transaction);
  });
}

function field(name) {
  if (!identifier.test(name)) throw new Error("Unsupported field");
  return '"' + name + '"';
}

function column(name) {
  if (name.startsWith("contact.")) return "c." + field(name.slice(8));
  const match = /^waruna_crm_contacts\(([a-z_0-9]+)\)$/.exec(name);
  return match ? "c." + field(match[1]) : "t." + field(name);
}

function projection(text) {
  const nested = /,?contact:waruna_crm_contacts(?:!inner)?\(([a-z_,0-9]+)\)/.exec(text);
  const columns = text.replace(nested?.[0] ?? /$^/,"").split(",").map((name) => column(name));
  if (nested) {
    const entries = nested[1].split(",").flatMap((name) => [`'${field(name).slice(1,-1)}'`,"c."+field(name)]);
    columns.push("jsonb_build_object("+entries.join(",")+") as contact");
  }
  return { columns:columns.join(","),joinContact:!!nested };
}

class ReviewQuery {
  constructor(table) {
    if (!tables.has(table)) throw new Error("Unsupported preview table");
    this.table = table;
    this.filters = [];
    this.sorts = [];
    this.offset = 0;
    this.maximum = 1000;
  }

  select(columns,options = {}) { this.selected = projection(columns); this.options = options; return this; }
  eq(name,value) { this.filters.push([name,"=",value]); return this; }
  like(name,value) { this.filters.push([name,"like",value]); return this; }
  is(name,value) { if (value !== null) throw new Error("Unsupported is filter"); this.filters.push([name,"is null"]); return this; }
  not(name,operator,value) {
    if (operator !== "is" || value !== null) throw new Error("Unsupported not filter");
    this.filters.push([name,"is not null"]);
    return this;
  }
  order(name,{ ascending = true,nullsFirst } = {}) {
    this.sorts.push(column(name)+(ascending?" asc":" desc")
      +(nullsFirst === undefined ? "" : nullsFirst ? " nulls first" : " nulls last"));
    return this;
  }
  limit(maximum) { this.maximum = maximum; return this; }
  range(first,last) { this.offset = first; this.maximum = last-first+1; return this; }
  maybeSingle() { this.single = true; return this; }
  then(resolve,reject) { return this.run().then(resolve,reject); }

  async run() {
    try {
      const { columns,joinContact } = this.selected;
      const params = [];
      const conditions = this.filters.map(([name,op,value]) => value === undefined
        ? column(name)+" "+op
        : column(name)+" "+op+" $"+params.push(value));
      const source = " from public."+field(this.table)+" t"
        +(joinContact ? " join public.waruna_crm_contacts c on c.id=t.contact_id" : "")
        +(conditions.length ? " where "+conditions.join(" and ") : "");
      return await readAsOffice(async (transaction) => {
        let count = null;
        if (this.options.count === "exact") {
          const result = await transaction.query("select count(*)::int as count"+source,params);
          count = result.rows[0].count;
        }
        if (this.options.head) return { data:null,count,error:null };
        const sort = this.sorts.length ? " order by "+this.sorts.join(",") : "";
        const result = await transaction.query("select "+columns+source+sort+
          " limit $"+(params.length+1)+" offset $"+(params.length+2),[...params,this.maximum,this.offset]);
        const rows = result.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key,value]) => [
          key,value instanceof Date ? (key === "follow_up_on" ? value.toISOString().slice(0,10) : value.toISOString()) : value,
        ])));
        return { data:this.single ? rows[0] ?? null : rows,count,error:null };
      });
    } catch (error) {
      console.error("Synthetic CRM preview read failed",{ table:this.table,code:error.code });
      return { data:null,count:null,error:{ code:error.code ?? "review-read" } };
    }
  }
}

export const reviewOfficeClient = {
  from(table) { return new ReviewQuery(table); },
  async rpc(procedure,args) {
    if (!procedures.has(procedure)) return { data:null,error:{ code:"review-disabled" } };
    try {
      const keys = Object.keys(args);
      const parameters = keys.map((key,index) => field(key)+" => $"+(index+1));
      const params = Object.values(args).map((value) => value !== null && typeof value === "object" ? JSON.stringify(value) : value);
      const result = await readAsOffice((transaction) => transaction.query(
        "select public."+field(procedure)+"("+parameters.join(",")+") as result",params,
      ));
      return { data:result.rows[0].result,error:null };
    } catch (error) {
      console.error("Synthetic CRM preview action failed",{ procedure,code:error.code });
      return { data:null,error:{ code:error.code ?? "review-action" } };
    }
  },
};
