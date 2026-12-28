#!/usr/bin/env bash
# Single entry point for local and CI checks. Needs Node only, no npm install.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

npm run check
echo "check.sh: OK"
