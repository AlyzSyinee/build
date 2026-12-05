import {send,needEnv,findRun,validId} from './_github.js';
export default async function handler(req,res){
 if(req.method!=='GET'){res.setHeader('Allow','GET');return send(res,405,{error:'Method not allowed'});}
 try{
  needEnv(); const id=String(req.query.buildId||'');
  if(!validId(id)) return send(res,400,{error:'Invalid buildId'});
  const run=await findRun(id);
  if(!run) return send(res,200,{buildId:id,status:'queued',logs:['Waiting for GitHub Actions runner…'],artifactUrl:null});
  const status=run.status==='completed' ? (run.conclusion==='success'?'success':'failed') : (run.status==='queued'?'queued':'building');
  return send(res,200,{buildId:id,status,conclusion:run.conclusion,runId:run.id,runUrl:run.html_url,updatedAt:run.updated_at,artifactUrl:run.html_url,logs:[`GitHub Actions: ${run.status}${run.conclusion?` / ${run.conclusion}`:''}`,`Workflow run #${run.run_number}`]});
 }catch(e){return send(res,500,{error:e.message});}
}
