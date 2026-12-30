#!/bin/bash
# Runs every e2e suite, each against its own fresh server (empty data dir, so suites don't affect each other).
# Official count is 69: 14 shared-port suites in SUITES, then 55 self-contained suites in the second loop.
# test/shots.js is a screenshot helper, not a suite, and is not in this runner.
# usage: NODE_PATH=/path/to/node_modules(with playwright) bash test/run-all.sh [port]   -> prints PASS/FAIL per suite
cd "$(dirname "$0")/.."
PORT=${1:-8961}; B="http://localhost:$PORT"; export ADMIN_TOKEN="${ADMIN_TOKEN:-$(node -e 'process.stdout.write(require("crypto").randomBytes(18).toString("hex"))')}"
# Standard suites expect local test-mode codes. Provider keys are set only inside v20-e2e.
unset RESEND_API_KEY SENDGRID_API_KEY EMAIL_FROM MAIL_FROM TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM TWILIO_MESSAGING_SERVICE_SID RESEND_API_URL
LOG=${LOG_DIR:-/tmp/sawyer-tests}; mkdir -p "$LOG"; rc=0
# Full output of every suite stays in $LOG/<suite>.log. A suite stopped by `timeout` is labeled as such: on SIGTERM Playwright
# closes its browser, so the suite's own log then ends in a misleading "Target page, context or browser has been closed" crash.
# `timeout` counts wall-clock time, so a box that is paused or starved mid-run can fire it early; self-contained suites get
# 600 s (they normally take 10-60 s; SUITE_TIMEOUT overrides).
ST=${SUITE_TIMEOUT:-600}
note(){ [ "$1" -eq 124 ] && echo ", KILLED by the ${2}s timeout; the log's last lines are the cut-off, not an app error"; [ "$1" -ne 0 ] && [ "$1" -ne 124 ] && echo ", exit $1"; }
SUITES=${SUITES:-"e2e v7-e2e v8-e2e v9-e2e v10-e2e v11-e2e v12-e2e v13-e2e hotfix-e2e v14-e2e v16-e2e v17-e2e v18-e2e v19-e2e"}
for s in $SUITES; do
  [ -f "test/$s.js" ] || continue
  if curl -s -o /dev/null --max-time 1 "$B/healthz"; then echo "FAIL $s (port $PORT is already serving something; pick another: bash test/run-all.sh <port>)"; rc=1; continue; fi
  D=$(mktemp -d); HOST=127.0.0.1 PORT=$PORT DATA_DIR=$D RATE_X=${RATE_X:-50} node server.js >"$LOG/$s.server.log" 2>&1 & SP=$!
  for i in $(seq 1 50); do curl -sf "$B/healthz" >/dev/null && break; sleep 0.2; done
  if ! kill -0 $SP 2>/dev/null; then echo "FAIL $s (server did not start on port $PORT; is the port taken?)"; rc=1; rm -rf "$D"; continue; fi
  SH="$LOG/shots-$s"; mkdir -p "$SH"
  t0=$SECONDS; timeout 900 node "test/$s.js" "$B" "$SH" >"$LOG/$s.log" 2>&1; ec=$?
  if [ $ec -eq 0 ] && ! grep -q "^FAIL" "$LOG/$s.log"; then st=PASS; else st=FAIL; rc=1; fi
  echo "$st $s ($(grep -c '^PASS\|"ok":true\|✓' "$LOG/$s.log") pass lines, $(grep -c '^FAIL' "$LOG/$s.log") FAIL lines, $((SECONDS-t0))s$(note $ec 900))"
  kill $SP 2>/dev/null; wait $SP 2>/dev/null; rm -rf "$D"
done

# Self-contained suites start their own servers (seo, exposure). bundle-sync (v31) rebuilds from source in a temp dir and diffs the committed bundles. They must not use the shared e2e port.
SELF=${SELF:-"bundle-sync seo exposure v20-e2e v21-e2e v22-e2e v23-e2e v24-e2e v25-e2e v26-e2e v27-e2e v28-e2e v29-e2e v30-e2e v31-e2e v32-e2e v33-e2e v34-e2e v35-e2e v36-e2e v37-e2e v38-e2e v39-e2e v40-e2e v41-e2e v42-e2e v43-e2e v44-e2e v45-e2e v46-e2e v47-e2e v48-e2e v49-e2e v50-e2e v51-e2e v52-e2e v53-e2e v54-e2e v55-e2e v56-e2e v57-e2e v58-e2e v59-e2e v60-e2e v61-e2e v62-e2e v63-e2e v64-e2e v65-e2e v66-e2e v67-e2e v68-e2e v69-e2e v70-e2e v71-e2e"}
for s in $SELF; do
  [ -f "test/$s.js" ] || continue
  t0=$SECONDS; timeout $ST node "test/$s.js" >"$LOG/$s.log" 2>&1; ec=$?
  if [ $ec -eq 0 ] && ! grep -q "^FAIL" "$LOG/$s.log"; then st=PASS; else st=FAIL; rc=1; fi
  echo "$st $s ($(grep -c -E '^ok |^PASS' "$LOG/$s.log") pass lines, $(grep -c '^FAIL' "$LOG/$s.log") FAIL lines, $((SECONDS-t0))s$(note $ec $ST))"
done
exit $rc
