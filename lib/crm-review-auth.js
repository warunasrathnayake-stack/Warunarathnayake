import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { reviewEmail, reviewMode } from "./crm-review-mode.mjs";

const name = "waruna_crm_preview";
const lifetime = 60 * 60 * 4;

function matches(a,b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left,right);
}

function secret() {
  const value = process.env.WARUNA_CRM_REVIEW_PASSWORD ?? "";
  return reviewMode() && value.length >= 32 ? value : null;
}

async function host() {
  const hostname = (await headers()).get("host")?.toLowerCase() ?? "";
  if (/^warunarathnayake-[a-z0-9-]+\.vercel\.app$/.test(hostname)) return hostname;
  if (process.env.WARUNA_CRM_REVIEW_LOOPBACK === "true" && /^127\.0\.0\.1:\d+$/.test(hostname)) return hostname;
  return null;
}

function mac(password,hostname,value) {
  return createHmac("sha256",password).update("waruna-crm-review\n"+hostname+"\n"+value).digest("hex");
}

export async function signInReview(email,password) {
  const key = secret();
  const hostname = await host();
  if (!key || !hostname || email !== reviewEmail || !matches(key,password)) return false;
  const value = Math.floor(Date.now()/1000+lifetime)+"."+randomBytes(16).toString("hex");
  const store = await cookies();
  store.set(name,value+"."+mac(key,hostname,value),{
    httpOnly:true, sameSite:"strict", secure:!hostname.startsWith("127.0.0.1:"), path:"/", maxAge:lifetime,
  });
  return true;
}

export async function reviewSignedIn() {
  const key = secret();
  if (!key) return false;
  const hostname = await host();
  if (!hostname) return false;
  const value = (await cookies()).get(name)?.value ?? "";
  if (!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)) return false;
  const [expiry,nonce,signature] = value.split(".");
  if (Number(expiry)<=Math.floor(Date.now()/1000)) return false;
  return matches(mac(key,hostname,expiry+"."+nonce),signature);
}

export async function signOutReview() {
  (await cookies()).delete(name);
}
