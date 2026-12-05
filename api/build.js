import {json,method,requiredEnv,github,workerRequest} from "./_lib.js";
export default async function handler(req,res){
 if(!method(req,res))return;
 try{
  requiredEnv(["GITHUB_TOKEN","GITHUB_OWNER","GITHUB_REPO","GITHUB_WORKFLOW_FILE","GITHUB_REF","WORKER_INTERNAL_SECRET"]);
  const {jobId,target,mode}=req.body||{};
  if(!/^un-[a-z0-9-]+$/.test(jobId||""))return json(res,400,{error:"Invalid jobId"});
  if(!["apk","aab"].includes(target))return json(res,400,{error:"Invalid target"});
  if(!["release","debug"].includes(mode))return json(res,400,{error:"Invalid build mode"});
  await workerRequest(`/internal/jobs/${jobId}/events`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({level:"request",message:`Vercel dispatching GitHub Actions (${target}, ${mode}).`})});
  const owner=process.env.GITHUB_OWNER,repo=process.env.GITHUB_REPO;
  await github(`/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(process.env.GITHUB_WORKFLOW_FILE)}/dispatches`,{
   method:"POST",body:JSON.stringify({ref:process.env.GITHUB_REF,inputs:{job_id:jobId,target,mode}})
  });
  await workerRequest(`/internal/jobs/${jobId}/events`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({level:"success",message:"GitHub Actions workflow_dispatch accepted."})});
  json(res,202,{ok:true,jobId,workflowUrl:`https://github.com/${owner}/${repo}/actions`});
 }catch(e){json(res,500,{error:e.message});}
}