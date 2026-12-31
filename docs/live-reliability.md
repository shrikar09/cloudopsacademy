# Live reliability evidence — CloudOps Academy

The public site is a Vercel Hobby browser-local demonstration. This is a low-rate synthetic HTTP check of the real deployed public frontend, not a production AWS/EKS backend load test.

## Observed 31 December 2026 (UTC)

The [measurement record](live-probe-2026-12-31.json) contains nine real HTTP GET requests from a single probe environment, covering the homepage, stylesheet and JavaScript asset over three rounds. Each check required a 200 response and an expected content marker.

| Measure | Observed |
| --- | ---: |
| Passing checks | 9 / 9 |
| Sample success rate | 100% |
| Median elapsed time | 3,044.1 ms |
| Sample p95 elapsed time | 4,196.4 ms |

Elapsed time includes the probe's network and proxy overhead. It is not server processing latency. The sample is small, not a long-term uptime measurement, traffic capacity assessment or SLA. Asset SHA-256 hashes are recorded for comparison. The live browser demo does not run the Node.js/MongoDB backend or AWS infrastructure.

## Repeat and monitor

```bash
python ci/probe_live.py --out live-probe.json
```

The [scheduled synthetic reliability workflow](https://github.com/shrikar09/cloudopsacademy/actions) runs daily and retains the JSON result. A failed HTTP status or content check makes the workflow fail. The stylesheet marker tracks the current orange release; update it deliberately if the theme changes. Review Actions run history for repeated failures before considering an availability objective. Use the separate container integration checks for local backend behaviour.
