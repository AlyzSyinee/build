import crypto from "node:crypto";

export function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}
export function method(req, res, allowed="POST") {
  if (req.method !== allowed) { res.setHeader("Allow", allowed); json(res,405,{error:"Method not allowed"}); return false; }
  return true;
}
export function requiredEnv(names) {
  const missing=names.filter(n=>!process.env[n]);
  if(missing.length) throw new Error(`Missing Vercel Environment Variables: ${missing.join(", ")}`);
}
export function makeJobId(){return `un-${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}`;}
export function signTicket(payload, secret) {
  const body=Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig=crypto.createHmac("sha256",secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}
export async function workerRequest(path, options={}) {
  const base=process.env.WORKER_URL || "https://proxy.alyzsaderz.workers.dev";
  const headers={Authorization:`Bearer ${process.env.WORKER_INTERNAL_SECRET}`,...(options.headers||{})};
  const r=await fetch(`${base.replace(/\/$/,"")}${path}`,{...options,headers});
  const t=await r.text();let d={};try{d=JSON.parse(t)}catch{d={raw:t}}
  if(!r.ok)throw new Error(d.error||`Worker HTTP ${r.status}: ${t.slice(0,300)}`);
  return d;
}
export async function github(path, options={}) {
  const r=await fetch(`https://api.github.com${path}`,{...options,headers:{
    Accept:"application/vnd.github+json",
    Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,
    "X-GitHub-Api-Version":"2022-11-28",
    "Content-Type":"application/json",
    ...(options.headers||{})
  }});
  const t=await r.text();let d={};try{d=JSON.parse(t)}catch{d={raw:t}}
  if(!r.ok)throw new Error(d.message||`GitHub API HTTP ${r.status}: ${t.slice(0,300)}`);
  return d;
}
