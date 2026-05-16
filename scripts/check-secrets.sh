#!/usr/bin/env bash
# Scan staged files (or args) for secrets. Exit 1 if any found.
# Install as git hook: ln -sf ../../scripts/check-secrets.sh .git/hooks/pre-commit

set -euo pipefail

if [ "$#" -gt 0 ]; then
  files=("$@")
else
  mapfile -t files < <(git diff --cached --name-only --diff-filter=ACMR)
fi

if [ "${#files[@]}" -eq 0 ]; then
  exit 0
fi

# Patterns: name|regex. Keep regexes anchored enough to avoid false positives.
patterns=(
  'AWS Access Key|AKIA[0-9A-Z]{16}'
  'AWS Secret|aws_secret_access_key[[:space:]]*=[[:space:]]*[A-Za-z0-9/+=]{40}'
  'Stripe Live Key|sk_live_[0-9a-zA-Z]{20,}'
  'Stripe Restricted Key|rk_live_[0-9a-zA-Z]{20,}'
  'Stripe Test Key|sk_test_[0-9a-zA-Z]{20,}'
  'OpenAI Key|sk-[A-Za-z0-9]{20}[A-Za-z0-9]{20,}'
  'OpenAI Project Key|sk-proj-[A-Za-z0-9_-]{20,}'
  'Anthropic Key|sk-ant-[A-Za-z0-9_-]{20,}'
  'Google API Key|AIza[0-9A-Za-z_-]{35}'
  'GitHub PAT (classic)|ghp_[A-Za-z0-9]{36}'
  'GitHub PAT (fine-grained)|github_pat_[A-Za-z0-9_]{82}'
  'GitHub OAuth|gho_[A-Za-z0-9]{36}'
  'Slack Token|xox[abprs]-[A-Za-z0-9-]{10,}'
  'JWT (likely Supabase service_role)|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
  'Generic Private Key|-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'Generic password assignment|(password|passwd|pwd)[[:space:]]*[:=][[:space:]]*["'\''][^"'\'' ]{6,}["'\'']'
)

hits=0
flagged_env=0

for f in "${files[@]}"; do
  [ -f "$f" ] || continue

  # Flag any .env / .env.* file that isn't .env.example
  case "$(basename "$f")" in
    .env|.env.*)
      if [ "$(basename "$f")" != ".env.example" ]; then
        echo "BLOCKED: $f — env files must not be committed. Add to .gitignore."
        flagged_env=1
        hits=$((hits + 1))
      fi
      ;;
  esac

  for entry in "${patterns[@]}"; do
    name="${entry%%|*}"
    regex="${entry#*|}"
    if grep -nIE "$regex" "$f" >/dev/null 2>&1; then
      echo "BLOCKED: $f — looks like $name"
      grep -nIE "$regex" "$f" | head -3 | sed 's/^/    /'
      hits=$((hits + 1))
    fi
  done
done

if [ "$hits" -gt 0 ]; then
  echo
  echo "Secret scan found $hits issue(s). Refusing to commit."
  echo "If this is a false positive, prefix the file or line with a clear placeholder"
  echo "(e.g. YOUR_KEY_HERE) or commit with: git commit --no-verify (NOT recommended)."
  exit 1
fi

exit 0
