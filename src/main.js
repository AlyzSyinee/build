const $=id=>document.getElementById(id);
let file=null, jobId=null, poller=null, count=1;
const WORKER=(import.meta.env.VITE_WORKER_URL||'https://proxy.alyzsaderz.workers.dev').replace(/\/$/,'');
function log(message,type='info',at=new Date()){const row=document.createElement('div');row.className='log';const time=document.createElement('time');time.textContent=at.toLocaleTimeString('en-GB',{hour12:false});const tag=document.createElement('b');tag.className=type;tag.textContent=type.toUpperCase();const text=document.createElement('span');text.textContent=String(message);row.append(time,tag,text);$('logs').append(row);$('logs').scrollTop=$('logs').scrollHeight;count++;$('eventCount').textContent=`${count} EVENTS`;}
function state(text,cls=''){ $('jobState').className=`job-state ${cls}`;$('jobState').textContent=text;}
function step(id,text,cls=''){const e=$(id);e.textContent=text;e.className=cls;}
function setFile(f){if(!f)return;if(!f.name.toLowerCase().endsWith('.zip'))return log('File rejected: ZIP archive required.','error');if(f.size>100*1024*1024)return log('File rejected: maximum size is 100 MB.','error');file=f;$('selected').classList.remove('hide');$('fileName').textContent=f.name;$('fileSize').textContent=(f.size/1048576).toFixed(2)+' MB';$('projectName').textContent=f.name;$('dropTitle').textContent='Archive selected';$('dropSub').textContent='Ready for secure upload';$('start').disabled=false;log(`Selected ${f.name} · ${(f.size/1048576).toFixed(2)} MB`,'success');}
$('zip').addEventListener('change',e=>setFile(e.target.files[0]));
$('drop').addEventListener('dragover',e=>{e.preventDefault();$('drop').classList.add('drag')});
$('drop').addEventListener('dragleave',()=> $('drop').classList.remove('drag'));
$('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('drag');setFile(e.dataTransfer.files[0])});
$('remove').onclick=()=>{file=null;$('zip').value='';$('selected').classList.add('hide');$('projectName').textContent='Not selected';$('dropTitle').textContent='Drop your project ZIP';$('dropSub').innerHTML='or <u>browse files</u> · ZIP archive only';$('start').disabled=true};
$('clear').onclick=()=>{$('logs').innerHTML='';count=0;$('eventCount').textContent='0 EVENTS';log('Console cleared.','sys')};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText([...$('logs').querySelectorAll('.log')].map(x=>x.innerText).join('\n'));log('Console copied.','success')}catch{log('Clipboard permission unavailable.','error')}};
async function jsonFetch(url,opts={}){const r=await fetch(url,opts);const body=await r.text();let data;try{data=JSON.parse(body)}catch{data={raw:body}}if(!r.ok)throw new Error(data.error||data.message||`HTTP ${r.status}: ${body.slice(0,300)}`);return data;}
async function startBuild(){
 if(!file)return;
 $('start').disabled=true;state('CREATING JOB','running');step('s1','REQUESTING','active');step('s2','WAITING');step('s3','WAITING');$('artifactState').textContent='Upload pending';$('result').classList.add('hide');
 try{
  log('Requesting one-time upload ticket from Vercel API.','info');
  const ticket=await jsonFetch('/api/ticket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({filename:file.name,size:file.size})});
  jobId=ticket.jobId;log(`Job created: ${jobId}`,'success');
  log('Uploading archive directly to Cloudflare Worker / R2.','request');
  const form=new FormData();form.append('file',file,file.name);
  const uploaded=await jsonFetch(`${WORKER}/upload`,{method:'POST',headers:{Authorization:`Bearer ${ticket.uploadToken}`},body:form});
  log(`R2 upload accepted: ${uploaded.key||'source archive stored'}`,'success');step('s1','UPLOADED','done');
  log('Dispatching GitHub Actions workflow via protected Vercel API.','request');
  const started=await jsonFetch('/api/build',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId,target:$('target').value,mode:$('mode').value})});
  log(`GitHub workflow dispatched${started.workflowUrl?`: ${started.workflowUrl}`:''}`,'success');step('s2','DISPATCHED','done');state('BUILD RUNNING','running');$('artifactState').textContent='Building...';
  if(poller)clearInterval(poller);await pollStatus();poller=setInterval(pollStatus,3000);
 }catch(e){log(e.message,'error');state('FAILED','error');step('s1','CHECK LOGS','error');$('start').disabled=false;}
}
async function pollStatus(){
 if(!jobId)return;
 try{
  const d=await jsonFetch(`${WORKER}/jobs/${encodeURIComponent(jobId)}`);
  const job=d.job||d;
  const events=job.events||[];
  const seen=window.__seenEvents||(window.__seenEvents={});
  for(const ev of events){const key=ev.id||`${ev.at}-${ev.message}`;if(!seen[key]){seen[key]=true;log(ev.message||ev.text||JSON.stringify(ev),ev.level||'info',ev.at?new Date(ev.at):new Date());}}
  if(job.status==='building'||job.status==='queued'){state(String(job.status).toUpperCase(),'running');step('s2',String(job.status).toUpperCase(),'active');}
  if(job.status==='uploading'){step('s1','UPLOADING','active');}
  if(job.status==='success'||job.status==='completed'){
   clearInterval(poller);poller=null;state('BUILD SUCCESS','success');step('s2','COMPLETED','done');step('s3','READY','done');$('artifactState').textContent='Artifact ready';
   if(job.artifactUrl){$('result').classList.remove('hide');$('resultName').textContent=job.artifactName||'Android build';$('resultMeta').textContent=`Job ${jobId} · ${$('mode').value} · ${$('target').value}`;$('download').href=job.artifactUrl;}
   log('Build completed. Artifact URL received from Worker job record.','success');$('start').disabled=false;
  }
  if(job.status==='failed'||job.status==='error'){clearInterval(poller);poller=null;state('BUILD FAILED','error');step('s2','FAILED','error');step('s3','UNAVAILABLE','error');$('artifactState').textContent='Build failed';$('start').disabled=false;}
 }catch(e){log(`Status polling: ${e.message}`,'warn');}
}
$('start').onclick=startBuild;
log('Frontend ready. Worker endpoint: '+WORKER,'sys');
log('Pipeline: Vercel API → R2 upload → GitHub Actions → APK Release.','info');
