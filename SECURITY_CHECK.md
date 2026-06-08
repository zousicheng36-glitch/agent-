# Security Check Guide

This project is a Next.js + React + TypeScript AI resume optimization MVP. The checks below are intended to catch common risks in AI-assisted code: leaked secrets, vulnerable dependencies, dangerous rendering, unsafe logging, server error leakage, and missing prompt-injection guardrails.

## Commands

Run all checks:

```bash
npm run security:all
```

Run checks individually:

```bash
npm run security:lint
npm run security:audit
npm run security:secrets
npm run security:sast
```

## Tool Installation

### gitleaks

Used by `npm run security:secrets` to detect committed or local secrets.

macOS:

```bash
brew install gitleaks
```

Windows:

```powershell
winget install Gitleaks.Gitleaks
```

Manual install:

```bash
https://github.com/gitleaks/gitleaks/releases
```

### semgrep

Used by `npm run security:sast` for static application security testing.

Python / pipx:

```bash
pipx install semgrep
```

Python / pip:

```bash
python -m pip install semgrep
```

Docker:

```bash
docker run --rm -v "${PWD}:/src" semgrep/semgrep semgrep scan --config auto /src
```

## What Each Check Finds

- `security:lint`: Runs ESLint. Finds unsafe or inconsistent code patterns, unused variables, and some framework-specific issues.
- `security:audit`: Runs `npm audit`. Finds known vulnerabilities in installed npm dependencies.
- `security:secrets`: Runs `gitleaks detect --source . --no-git`. Finds API keys, tokens, private keys, and other secrets in the working tree.
- `security:sast`: Runs `semgrep scan --config auto`. Finds risky code patterns such as injection risks, unsafe rendering, weak validation, and framework-specific security issues.

## Environment Files

Do not commit real secrets.

The `.gitignore` file ignores:

- `.env`
- `.env.*`
- `.env.local`
- `.env.development.local`
- `.env.test.local`
- `.env.production.local`

If an example file is needed, use `.env.example` and include placeholder values only:

```bash
OPENAI_API_KEY=
LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=
```

## Current Manual Review Notes

Review performed for common high-risk patterns:

- No `dangerouslySetInnerHTML` usage was found in `app`, `components`, or `lib`.
- No direct rendering of model-returned HTML was found.
- Server code reads private keys through `process.env` in `lib/llm-analyzer.ts`; this is expected. Do not expose these as `NEXT_PUBLIC_*`.
- The browser UI allows a user-entered API key in the model config. This is an MVP convenience, but it means the key is sent to the local API route and may be stored in browser local storage. For production, prefer server-side environment variables.
- `app/api/analyze/route.ts` currently returns generic 500 errors and does not return stack traces.
- `app/api/analyze/route.ts` includes a basic request body size check and in-memory rate limit. For production, replace the in-memory rate limiter with a shared store such as Redis or Upstash.
- Prompt-injection protection is mostly prompt and validation based. The model output is schema-validated and risky resume claims are downgraded or rejected, but this should still be reviewed with adversarial JD/resume inputs.

## How To Handle Findings

1. Treat leaked secrets as urgent. Revoke and rotate the secret before removing it from code.
2. For `npm audit` findings, prefer upgrading direct dependencies. Avoid force upgrades unless you review breaking changes.
3. For Semgrep findings, inspect whether the data is user-controlled and whether it reaches a dangerous sink.
4. For prompt-injection findings, check whether the system prompt, schema validation, and final safety review prevent the model from following user-provided malicious instructions.
5. Re-run `npm run security:all` after fixes.

## Items That Still Need Human Review

- Whether user-provided API keys should remain in browser local storage.
- Whether request size limits are appropriate for real resume/JD uploads.
- Whether image inputs need OCR/model-provider restrictions before production.
- Whether prompt-injection test cases should be added as automated tests.
- Whether `x-analyze-fallback-reason` should be hidden in production responses.
