const cors=(req,env)=>({
 "Access-Control-Allow-Origin":env.ALLOWED_ORIGIN||"*",
 "Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS",
 "Access-Control-Allow-Headers":"Authorization,Content-Type",
 "Access-Control-Max-Age":"86400",
 "Vary":"Origin"
});
function response(req,env,data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors(req,env)}});}
function b64url(bytes){let s="";for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function fromB64url(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function verifyTicket(token,secret){
 const parts=(token||"").split(".");if(parts.length!==2)return null;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify("HMAC",key,fromB64url(parts[1]),new TextEncoder().encode(parts[0]));
 if(!ok)return null;let payload;try{payload=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])))}catch{return null;}
 if(!payload.exp||payload.exp<Math.floor(Date.now()/1000))return null;return payload;
}
function authorized(req,env){return !!env.WORKER_INTERNAL_SECRET&&req.headers.get("Authorization")==`Bearer ${env.WORKER_INTERNAL_SECRET}`;}
async function getJob(env,id){return await env.JOBS.get(`job:${id}`,"json")||null;}
async function saveJob(env,id,job){await env.JOBS.put(`job:${id}`,JSON.stringify(job),{expirationTtl:60*60*24*7});}
async function appendEvent(env,id,event){const job=await getJob(env,id)||{status:"queued",events:[]};job.events=job.events||[];job.events.push({id:crypto.randomUUID(),at:new Date().toISOString(),...event});if(job.events.length>500)job.events=job.events.slice(-500);if(event.status)job.status=event.status;if(event.artifactUrl)job.artifactUrl=event.artifactUrl;if(event.artifactName)job.artifactName=event.artifactName;job.updatedAt=new Date().toISOString();await saveJob(env,id,job);return job;}
export default {
 async fetch(req,env){
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(req,env)});
  const url=new URL(req.url),path=url.pathname.replace(/\/+$/,"")||"/";
  try{
   if(path==="/health"&&req.method==="GET")return response(req,env,{ok:true,service:"UCHIHA NIGHT Build Worker",storage:"R2",status:"online"});
   if(path==="/upload"&&req.method==="POST"){
    const ticket=await verifyTicket(req.headers.get("Authorization")?.replace(/^Bearer\s+/,""),env.UPLOAD_SIGNING_SECRET||"");
    if(!ticket)return response(req,env,{error:"Invalid or expired upload ticket"},401);
    const form=await req.formData(),file=form.get("file");
    if(!file||typeof file==="string")return response(req,env,{error:"multipart field 'file' is required"},400);
    if(file.name!==ticket.filename||file.size!==ticket.size)return response(req,env,{error:"Uploaded file metadata does not match ticket"},400);
    const max=Number(env.MAX_UPLOAD_BYTES||104857600);if(file.size>max)return response(req,env,{error:"Upload exceeds configured size limit"},413);
    const key=`jobs/${ticket.jobId}/source.zip`;
    await env.BUILDS.put(key,file.stream(),{httpMetadata:{contentType:"application/zip"},customMetadata:{jobId:ticket.jobId,filename:file.name}});
    const job=await getJob(env,ticket.jobId)||{events:[]};job.status="uploaded";job.sourceKey=key;job.filename=file.name;job.size=file.size;job.updatedAt=new Date().toISOString();job.events=job.events||[];job.events.push({id:crypto.randomUUID(),at:new Date().toISOString(),level:"success",message:`ZIP stored in R2: ${key} (${file.size} bytes).`});await saveJob(env,ticket.jobId,job);
    return response(req,env,{ok:true,jobId:ticket.jobId,key,size:file.size});
   }
   if(path.startsWith("/jobs/")&&req.method==="GET"){
    const id=path.split("/")[2];if(!/^un-[a-z0-9-]+$/.test(id||""))return response(req,env,{error:"Invalid job id"},400);
    const job=await getJob(env,id);if(!job)return response(req,env,{error:"Job not found"},404);
    return response(req,env,{job});
   }
   if(path.startsWith("/internal/")){
    if(!authorized(req,env))return response(req,env,{error:"Unauthorized"},401);
    const bits=path.split("/").filter(Boolean);
    if(bits[1]==="jobs"&&bits.length===3&&req.method==="PUT"){
      const id=bits[2],data=await req.json();if(!/^un-[a-z0-9-]+$/.test(id))return response(req,env,{error:"Invalid job id"},400);
      const old=await getJob(env,id);await saveJob(env,id,{...(old||{}),...data,events:data.events||old?.events||[],updatedAt:new Date().toISOString()});return response(req,env,{ok:true});
    }
    if(bits[1]==="jobs"&&bits.length===4&&bits[3]==="events"&&req.method==="POST"){
      const id=bits[2],data=await req.json();const job=await appendEvent(env,id,data);return response(req,env,{ok:true,status:job.status});
    }
    if(bits[1]==="jobs"&&bits.length===3&&req.method==="GET"){
      const job=await getJob(env,bits[2]);if(!job)return response(req,env,{error:"Job not found"},404);return response(req,env,{job});
    }
    if(bits[1]==="download"&&bits.length===3&&req.method==="GET"){
      const job=await getJob(env,bits[2]);if(!job?.sourceKey)return response(req,env,{error:"Source archive not found"},404);
      const obj=await env.BUILDS.get(job.sourceKey);if(!obj)return response(req,env,{error:"R2 object missing"},404);
      return new Response(obj.body,{headers:{"Content-Type":"application/zip","Content-Length":String(obj.size),"Content-Disposition":`attachment; filename="${(job.filename||"source.zip").replace(/[^a-zA-Z0-9._-]/g,"_")}"`}});
    }
   }
   return response(req,env,{error:"Not found",routes:["GET /health","POST /upload","GET /jobs/:id","PUT /internal/jobs/:id","POST /internal/jobs/:id/events","GET /internal/download/:id"]},404);
  }catch(e){return response(req,env,{error:e.message||"Internal error"},500);}
 }
};