#!/usr/bin/env bash
set -euo pipefail
base=http://localhost:8080
cookie_file="$(mktemp)"
trap 'rm -f "$cookie_file"' EXIT
for attempt in $(seq 1 60); do
  if curl --fail --silent "$base/api/courses" > /dev/null && curl --fail --silent "$base/" > /dev/null; then
    break
  fi
  sleep 2
done
curl --fail-with-body --silent "$base/api/courses" | python -c 'import json,sys; assert len(json.load(sys.stdin)["courses"]) == 6'
curl --fail-with-body --silent -c "$cookie_file" -H 'Content-Type: application/json' -d '{"username":"ci_learner","password":"unique-ci-throwaway-pass"}' "$base/api/auth/register"
curl --fail-with-body --silent -b "$cookie_file" -H 'Content-Type: application/json' -d '{"courseId":"terraform"}' "$base/api/enrolments"
curl --fail-with-body --silent -b "$cookie_file" -H 'Content-Type: application/json' -d '{"courseId":"terraform","lesson":0}' "$base/api/enrolments/progress" | python -c 'import json,sys; assert json.load(sys.stdin)["enrolment"]["completed"] == [0]'
curl --fail-with-body --silent -b "$cookie_file" "$base/api/enrolments" | python -c 'import json,sys; assert len(json.load(sys.stdin)["enrolments"]) == 1'
echo 'Distributed smoke test passed'
