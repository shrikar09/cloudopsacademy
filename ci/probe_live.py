"""Low-rate synthetic HTTP checks of the public CloudOps Academy demo."""
import datetime as dt, hashlib, json, math, statistics, time, urllib.request
from pathlib import Path
import argparse
URL="https://cloudopsacademy.vercel.app"
PATHS={"/":"CloudOps Academy","/styles.css":"#b84710","/app.js":"demo-api.js"}
def probe(rounds=3):
    rows=[]
    for _ in range(rounds):
        for path,marker in PATHS.items():
            start=time.perf_counter()
            row={"path":path}
            try:
                req=urllib.request.Request(URL+path,headers={"User-Agent":"CloudOpsAcademy synthetic portfolio probe/1.0"})
                with urllib.request.urlopen(req,timeout=15) as r:
                    data=r.read(2_000_000)
                    row.update(status=r.status,bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),expected_content=marker.encode() in data)
            except Exception as e: row.update(status=None,expected_content=False,error=type(e).__name__)
            row["elapsed_ms"]=round((time.perf_counter()-start)*1000,1)
            rows.append(row)
    times=sorted(x["elapsed_ms"] for x in rows if x["status"]==200 and x["expected_content"])
    result={"target":URL,"observed_at_utc":dt.datetime.now(dt.timezone.utc).isoformat(),"rounds":rounds,"requests":len(rows),"passing":len(times),"success_rate":len(times)/len(rows),"median_ms":round(statistics.median(times),1) if times else None,"p95_ms":times[math.ceil(.95*len(times))-1] if times else None,"scope":"one probe location; elapsed time includes network and proxy overhead; no stress test, long-term SLA, or AWS backend claim","checks":rows}
    return result
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--out",default="live-probe.json");args=parser.parse_args()
    result=probe();Path(args.out).write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps({k:v for k,v in result.items() if k!="checks"},indent=2))
    raise SystemExit(0 if result["passing"]==result["requests"] else 1)
