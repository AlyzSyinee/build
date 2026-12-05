import {json,method,requiredEnv,workerRequest} from "./_lib.js";
export default async function handler(req,res){
 if(!method(req,res,"GET"))return;
 try{requiredEnv(["WORKER_INTERNAL_SECRET"]);const id=String(req.query.jobId||"");if(!/^un-[a-z0-9-]+$/.test(id))return json(res,400,{error:"Invalid jobId"});const data=await workerRequest(`/internal/jobs/${id}`,{method:"GET"});json(res,200,data);}
 catch(e){json(res,500,{error:e.message});}
}