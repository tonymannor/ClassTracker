#!/usr/bin/env bash
# One-shot installer: links the secret scanner as a git pre-commit hook.
set -euo pipefail
repo_root="$(git rev-parse --show-toplevel)"
mkdir -p "$repo_root/.git/hooks"
ln -sf "../../scripts/check-secrets.sh" "$repo_root/.git/hooks/pre-commit"
chmod +x "$repo_root/scripts/check-secrets.sh"
echo "Installed: .git/hooks/pre-commit -> scripts/check-secrets.sh"
