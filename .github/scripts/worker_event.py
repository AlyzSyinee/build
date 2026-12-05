import json, os, sys, urllib.request
job, level, message = os.environ["JOB_ID"], sys.argv[1], " ".join(sys.argv[2:])
url = os.environ["WORKER_URL"].rstrip("/") + f"/internal/jobs/{job}/events"
data = json.dumps({"level": level, "message": message, "status": "building" if level == "building" else ("failed" if level == "failed" else None)}).encode()
req = urllib.request.Request(url, data=data, headers={"Authorization":"Bearer "+os.environ["WORKER_INTERNAL_SECRET"],"Content-Type":"application/json"}, method="POST")
with urllib.request.urlopen(req, timeout=15) as response: response.read()
