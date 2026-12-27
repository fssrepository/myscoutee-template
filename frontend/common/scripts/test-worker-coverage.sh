#!/bin/sh
set -eu

# Node collects script coverage inside its working directory. Keep each
# workspace's report independent while measuring the shared worker itself.
report="$PWD/coverage/worker.lcov"
mkdir -p coverage
cd "$(dirname "$0")/.."
node --test --experimental-test-coverage --test-coverage-include='**/src/app-sw.js' \
  --test-reporter=lcov --test-reporter-destination="$report" \
  --test-reporter=spec --test-reporter-destination=stdout scripts/app-sw-*.test.mjs
node scripts/sonar-paths.mjs "$report"
