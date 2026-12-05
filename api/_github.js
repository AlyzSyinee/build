const API = 'https://api.github.com';
export function send(res, status, body) {
  res.status(status).setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.end(JSON.stringify(body));
}
export function needEnv() {
  const missing = ['GITHUB_TOKEN','GITHUB_OWNER','GITHUB_REPO'].filter(k=>!process.env[k]);
  if (missing.length) throw new Error(`Missing Vercel env: ${missing.join(', ')}`);
}
export async function gh(path, options={}) {
  const r = await fetch(`${API}${path}`, { ...options, headers: {
    Accept:'application/vnd.github+json',
    Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,
    'X-GitHub-Api-Version':'2022-11-28',
    'Content-Type':'application/json',
    ...(options.headers||{})
  }});
  if (r.status === 204) return null;
  const txt = await r.text(); let data; try { data=JSON.parse(txt); } catch { data={message:txt}; }
  if (!r.ok) throw new Error(data.message || `GitHub API ${r.status}`);
  return data;
}
export const repo = () => `/repos/${encodeURIComponent(process.env.GITHUB_OWNER)}/${encodeURIComponent(process.env.GITHUB_REPO)}`;
export function validId(v){ return typeof v==='string' && /^[a-zA-Z0-9-]{8,64}$/.test(v); }
export async function findRun(buildId) {
  const wf = process.env.GITHUB_WORKFLOW_FILE || 'uchiha-night-build.yml';
  const data = await gh(`${repo()}/actions/workflows/${encodeURIComponent(wf)}/runs?event=workflow_dispatch&per_page=50`);
  return (data.workflow_runs||[]).find(r=>r.display_title===`UCHIHA NIGHT Build ${buildId}`) || null;
}
