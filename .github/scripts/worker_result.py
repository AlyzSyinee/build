import json, os, sys, urllib.request
job, url, name = os.environ["JOB_ID"], sys.argv[1], sys.argv[2]
endpoint = os.environ["WORKER_URL"].rstrip("/") + f"/internal/jobs/{job}/events"
payload = {"level":"success","status":"success","message":"Artifact published.","artifactUrl":url,"artifactName":name}
req=urllib.request.Request(endpoint,data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+os.environ["WORKER_INTERNAL_SECRET"],"Content-Type":"application/json"},method="POST")
with urllib.request.urlopen(req,timeout=15) as r:r.read()
