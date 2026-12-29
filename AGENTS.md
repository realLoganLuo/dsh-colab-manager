# AGENTS.md — DSH Colab Manager Multi-Agent Workflow

This repository uses a strict separation of duties between the **Development Agent (Google Antigravity)** and the **Independent Desktop Acceptance Agent (OpenAI Codex Computer Use)**.

## 1. Role Boundaries

### Google Antigravity (Primary Developer)
- Owns research, architecture, source code (`src/`, `scripts/`, `tests/`), builds (`lib/`, `dist/`), local installation, bug fixes, and documentation.
- Maintains `TASKS.md` and `docs/acceptance/FIX_LOG.md`.
- Never fakes desktop Computer Use results or substitutes unit/mock tests for real desktop acceptance.

### OpenAI Codex Computer Use (Independent QA / Acceptance Agent)
- Operates the real macOS desktop and installed **DeepSeek Harness** application (`v0.4.0-rc.1`).
- Verifies UI layout, responsiveness, Dark/Light themes, plugin entry placement, real auth/quota/GPU flows, error states, host regression, and restart persistence.
- **MUST NOT modify business source code (`src/`, `scripts/`).**
- Writes evidence strictly under:
  - `docs/acceptance/screenshots/*.png` (redacted — zero full emails, tokens, API keys, or unrelated personal chat logs)
  - `docs/acceptance/ACCEPTANCE_REPORT.md`
  - `docs/acceptance/acceptance-result.json`

## 2. Hard Safety & Billing Rules for All Agents
- Never create paid GPU runtimes, purchase Compute Units, change subscription plans, terminate pre-existing user runtimes, or modify `~/.dsh/local-models/*` without explicit user confirmation.
- Never modify `/Applications/DeepSeek Harness.app` or its code signature.
- Never expose or print OAuth tokens, refresh tokens, API keys, or browser cookies.
- Never claim `REAL_DESKTOP` / `REAL_ACCOUNT` verification for automated or mock tests.

## 3. Handoff Files
- `docs/FEASIBILITY.md` — Verified technical capability matrix and official limits.
- `docs/TEST_ENVIRONMENT.md` — Exact local paths, versions, and safe test commands.
- `docs/KNOWN_LIMITATIONS.md` — Documented official Google Colab & DSH limitations.
- `docs/ACCEPTANCE_CHECKLIST.md` — Complete QA verification checklist.
- `docs/ACCEPTANCE_REPORT_TEMPLATE.md` — Report & JSON schema template.
- `docs/CODEX_ACCEPTANCE_PROMPT.md` — Standalone prompt ready to paste into Codex App.
