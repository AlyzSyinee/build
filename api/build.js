import {send,needEnv,gh,repo,validId} from './_github.js';
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{error:'Method not allowed'});}
 try{
  needEnv();
  const {buildId,target='apk',mode='release'}=req.body||{};
  if(!validId(buildId)) return send(res,400,{error:'Invalid buildId'});
  if(!['apk','aab'].includes(target)) return send(res,400,{error:'Target must be apk or aab'});
  if(!['debug','release'].includes(mode)) return send(res,400,{error:'Mode must be debug or release'});
  const wf=process.env.GITHUB_WORKFLOW_FILE||'uchiha-night-build.yml';
  const ref=process.env.GITHUB_REF||'main';
  await gh(`${repo()}/actions/workflows/${encodeURIComponent(wf)}/dispatches`,{
   method:'POST',body:JSON.stringify({ref,inputs:{build_id:buildId,target,mode}})
  });
  return send(res,202,{ok:true,buildId,workflowUrl:`https://github.com/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/actions`});
 }catch(e){return send(res,500,{error:e.message});}
}
