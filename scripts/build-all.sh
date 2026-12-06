#!/usr/bin/env bash
# Reproduces every real Bucket Bench Ambient artifact from the physical plate stock.
# Run from the repository root:  bash scripts/build-all.sh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p records
echo '[1/5] real Cedar b=2 prefix archive'
node scripts/build-prefix.mjs
echo '[2/5] exact adaptive work orders (3 ticks, 4 ticks)'
node scripts/build-workorders.mjs
echo '[3/5] limit feasibility report (3 vs 4 ticks, cap 130 and 400)'
node scripts/build-limits.mjs
echo '[4/5] real 3-tick and 4-tick adaptive walks plus phone resume archive'
node scripts/build-strategies.mjs
echo '[5/5] original-bench seal and independent ruler checks'
node scripts/build-rulers.mjs
echo
echo 'Artifacts:'
ls -1 records
