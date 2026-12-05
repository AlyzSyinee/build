import {json,method,requiredEnv,makeJobId,signTicket,workerRequest} from "./_lib.js";
export default async function handler(req,res){
 if(!method(req,res))return;
 try{
  requiredEnv(["UPLOAD_SIGNING_SECRET","WORKER_INTERNAL_SECRET"]);
  const {filename,size}=req.body||{};
  if(typeof filename!=="string"||!filename.toLowerCase().endsWith(".zip"))return json(res,400,{error:"A .zip file is required"});
  if(!Number.isFinite(size)||size<1||size>100*1024*1024)return json(res,400,{error:"ZIP size must be between 1 byte and 100 MB"});
  const jobId=makeJobId(),exp=Math.floor(Date.now()/1000)+600;
  const token=signTicket({jobId,filename:filename.slice(0,180),size,exp},process.env.UPLOAD_SIGNING_SECRET);
  await workerRequest(`/internal/jobs/${jobId}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"uploading",filename,createdAt:new Date().toISOString(),events:[{id:"created",at:new Date().toISOString(),level:"system",message:"Job created. Waiting for ZIP upload."}]})});
  json(res,200,{jobId,uploadToken:token,expiresAt:exp});
 }catch(e){json(res,500,{error:e.message});}
}