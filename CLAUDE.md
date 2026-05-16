# Project guidelines for Claude

These rules apply to every session in this repo and any project I derive from it. They exist because the four issues below keep showing up in AI-built apps; treat them as non-negotiable, not aspirational.

## Security rules — never ship without these

### 1. No secrets in the repo
- `.env`, `.env.*`, `*.pem`, `*.key`, `serviceAccount*.json`, `credentials.json` must be gitignored before the first commit that could contain them.
- Never paste a real API key, DB URL, JWT, or OAuth secret into source, tests, fixtures, READMEs, or commit messages. Use placeholders like `YOUR_SUPABASE_ANON_KEY` and load from env at runtime.
- If a secret is ever committed (even briefly), say so explicitly and treat it as leaked: rotate it and purge from history. Do not "just delete the file in a follow-up commit."
- Before any `git add`/`git commit`, run `scripts/check-secrets.sh` (the pre-commit hook does this automatically). If it flags something, stop and ask.

### 2. RLS on by default (Supabase / any Postgres with a public API)
- Every table that the client can reach must have Row Level Security **enabled** and at least one policy. No "we'll add policies later."
- Default policy stance: **deny**. Add narrow `select`/`insert`/`update`/`delete` policies scoped by `auth.uid()` (or equivalent). Never use `using (true)` on a user-data table.
- The `service_role` key never touches the client — server-only.
- For each new table I create, write the policy in the same migration. PRs that add a table without a policy must be flagged.

### 3. Rate limiting on every endpoint
- Every public/authenticated API route, edge function, or server action gets a rate limit before merge. No exceptions for "internal" routes — internal becomes external eventually.
- Default: per-IP for unauthenticated, per-user for authenticated. Sensible starting numbers: 60 req/min for reads, 10 req/min for writes, 5 req/min for expensive ops (LLM calls, emails, exports).
- LLM/3rd-party-cost endpoints additionally need a per-user daily/monthly cap, not just a per-minute limit — that's what runs up the $3k bill.
- Surface rate-limit hits to the client with `429` + `Retry-After`, not a 500.

### 4. Error handling past the happy path
- Every `await` to a 3rd-party API, DB write, file I/O, or LLM call gets a `try/catch` (or equivalent) that does one of: retry with backoff, surface a user-visible error, or log and fail closed. Never silently swallow.
- Timeouts: every outbound request has an explicit timeout. No naked `fetch`.
- User-visible errors say what failed and what to do next; they don't dump stack traces.
- Add a top-level error boundary (React) / global error handler (Express/Edge) so an unhandled rejection is logged, not invisible.

## Related rules I also enforce

- **XSS**: never interpolate user input into `innerHTML`, `outerHTML`, `document.write`, or `dangerouslySetInnerHTML`. Use `textContent` / `createElement` / framework-escaped bindings. If HTML rendering is genuinely required, sanitize with DOMPurify and document why.
- **CSV/JSON injection on export**: quote fields containing `,`, `"`, `\n`, or leading `=`/`+`/`-`/`@` per RFC 4180.
- **SQL**: parameterized queries only. No string concatenation into SQL, ever.
- **CORS**: allow-list specific origins; never `Access-Control-Allow-Origin: *` on an authenticated endpoint.
- **Auth**: never roll your own crypto / session tokens. Use the platform's auth (Supabase Auth, Clerk, Auth.js, etc.).
- **Dependencies**: don't add a package just because it sounds right; check it exists, is maintained, and isn't a typo-squat.

## Before I say "done"

A change isn't done until I've confirmed, in this order:
1. No new secrets in the diff (`git diff --staged | scripts/check-secrets.sh` clean).
2. Any new table has RLS + a policy in the same change.
3. Any new endpoint has a rate limit.
4. Any new `await` to an external system has error handling and a timeout.
5. Any new user-input → DOM path uses safe insertion.

If any of those is "not applicable," I'll say so explicitly rather than skipping silently.
