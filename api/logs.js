import {send,needEnv,findRun,validId,gh,repo} from './_github.js';
export default async function handler(req,res){
 if(req.method!=='GET'){res.setHeader('Allow','GET');return send(res,405,{error:'Method not allowed'});}
 try{
  needEnv(); const id=String(req.query.buildId||''); if(!validId(id)) return send(res,400,{error:'Invalid buildId'});
  const run=await findRun(id); if(!run) return send(res,200,{lines:['Waiting for workflow run…']});
  const data=await gh(`${repo()}/actions/runs/${run.id}/jobs?per_page=100`);
  const lines=[];
  for(const job of data.jobs||[]){
   lines.push(`[${job.status}${job.conclusion?` / ${job.conclusion}`:''}] ${job.name}`);
   for(const step of job.steps||[]) lines.push(`  ${step.number}. ${step.name}: ${step.status}${step.conclusion?` / ${step.conclusion}`:''}`);
   if(job.status==='completed' || job.status==='in_progress') {
    try {
     const response=await fetch(`https://api.github.com${repo()}/actions/jobs/${job.id}/logs`,{headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,'X-GitHub-Api-Version':'2022-11-28'}});
     if(response.ok){const raw=await response.text(); if(raw && !raw.startsWith('PK')) lines.push(...raw.split(/\r?\n/).slice(-1200));}
    } catch {}
   }
  }
  return send(res,200,{lines,runUrl:run.html_url});
 }catch(e){return send(res,500,{error:e.message});}
}
