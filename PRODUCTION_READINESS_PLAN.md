# Production Readiness Remediation Plan

Source: `C:\Users\mzaki\Downloads\Nahjul Balagha AI Production Readiness Review.md`

Repository: `mzb2599/Nahjul-Balagha`

Status: planning document. Implementation should follow the commit sequence below.

## Goals

- Keep public launch blocked until P0 items are resolved.
- Preserve private/internal use while public API protections are added.
- Make failures, retrieval quality, accessibility, attribution, and operations measurable.
- Require CI to pass before UI or backend changes are deployed.

## Work sequence and commit boundaries

### Commit 1: Add a backend test and lint baseline

**Files**
- `requirements.txt`
- `pyproject.toml` or project-standard pytest/lint configuration
- `tests/`
- `.github/workflows/` new or updated CI workflow

**Changes**
- Add pinned test dependencies (`pytest` and a small lint tool already acceptable to the project).
- Add pytest configuration and a test directory.
- Add baseline unit tests for:
  - health and private/public access behavior;
  - valid and missing `/api/ask` requests;
  - cache behavior;
  - transient versus permanent error handling;
  - retrieval filtering and near-duplicate removal.
- Add a backend lint step to CI.

**Exit criteria**
- `pytest` passes locally and in GitHub Actions.
- Ruff or the selected linter passes.
- Existing UI build remains green.

### Commit 2: Add P0 public API rate limiting

**Files**
- `api.py`
- `config.py`
- `requirements.txt`
- `render.yaml`
- `tests/test_api.py`

**Changes**
- Add a server-side per-IP limiter for `/api/ask`; do not rely on CORS.
- Use stable proxy-aware client IP handling appropriate for Render.
- Return `429` with `Retry-After` and a concise public error.
- Add configurable limits and exclusions for local/internal use.
- Add tests for quota rejection and that reader endpoints are not unintentionally limited.
- Document the chosen limits in README deployment configuration.

**Recommended configuration**
- Per-minute and per-hour limits for `/api/ask`.
- A configurable daily spend or request ceiling, enforced independently of cache hits.
- Fail closed or conservatively on quota state when Redis or persistent quota storage is used.

**Exit criteria**
- Repeated direct HTTP requests receive `429`.
- `X-Forwarded-For` cannot be spoofed to bypass the per-IP limit in the deployed topology.
- Private mode behavior is unchanged.

### Commit 3: Add Gemini and Qdrant cost/spend controls

**Files**
- `config.py`
- `api.py`
- `render.yaml`
- `resilience.py`
- `README.md`
- tests

**Changes**
- Add environment-backed daily ask quotas and/or provider spend-budget enforcement.
- Count actual provider calls, not just cache misses.
- Keep quota state safe across multiple Render processes; use an external store if a single-process in-memory counter cannot provide the intended guarantee.
- Add structured logs for rejected/quota-limited requests and provider failures.
- Return `429`/`503` with `Retry-After` when appropriate.

**Exit criteria**
- A configured quota is enforced consistently.
- Quota state survives normal process restarts.
- Cache hits do not bypass provider-call accounting.

### Commit 4: Resolve content licensing before public text/API exposure

**Files**
- `Nahjul-Balagha.pdf`
- README/licensing documentation
- reader/API documentation

**Decision required**
- Obtain written permission for redistribution and public API extraction, or replace the PDF with a text that is legally cleared for this use.

**Changes**
- Add a licensing/rights notice to the repository and UI.
- Hide or remove reader and ask endpoints if the current PDF is not cleared.
- Add edition and translator attribution where the UI presents text.
- Do not publish a `.md` or data set containing the copyrighted text until the rights decision is resolved.

**Exit criteria**
- A maintainer has documented permission or a repository-safe replacement text.
- Attribution and licensing are visible in the UI and README.
- The product is not publicly serving unlicensed text.

### Commit 5: Fix Ask AI screen-reader announcements

**Files**
- `UI/Nahjul Balagha/src/chat.ts`
- `UI/Nahjul Balagha/src/components/AskScreen.tsx`
- frontend tests or browser-level tests

**Changes**
- Remove `aria-live="polite"` from the container that wraps changing typewriter text.
- Keep a dedicated live region for one completion announcement.
- Announce the finished answer once, or provide a "New answer available" status.
- Preserve reduced-motion behavior.
- Add an accessible test assertion or Playwright check for the live-region behavior.

**Exit criteria**
- Typewriter updates do not mutate accessible live text.
- A completed answer produces one announcement.
- Loading, error, and retry statuses remain announced appropriately.

### Commit 6: Add disclaimer, edition, and translator attribution

**Files**
- `UI/Nahjul Balagha/src/components/`
- `UI/Nahjul Balagha/src/App.css`
- `README.md`

**Changes**
- Add a persistent, unobtrusive notice such as:
  "Sage provides AI-generated study assistance, not a religious ruling."
- Add the licensed edition/translator attribution near reader content and in the UI footer or About dialog.
- Keep the notice visible enough that users do not mistake answers for scholarly or religious authority.

**Exit criteria**
- Disclaimer appears before or immediately alongside Ask AI use.
- Edition and translator details are visible wherever extracted text is served.

### Commit 7: Calibrate retrieval and add a no-answer threshold

**Files**
- `rag.py`
- `tests/`
- a local evaluation fixture under `tests/fixtures/` that contains no copyrighted text copied from the PDF

**Changes**
- Build a representative eval set with clearly relevant, tangential, and unrelated questions.
- Record scores, source coverage, and expected source IDs/pages.
- Tune `MIN_SCORE`, lexical boost, topic/section boosts, and candidate/diversity settings against that eval set.
- Move the threshold from a magic constant to settings-backed configuration.
- If the winning passages remain below threshold, return:
  "The indexed text does not sufficiently address this question."
- Add adversarial prompt-injection cases to the same eval suite.

**Exit criteria**
- A test report records precision/recall or a similarly explicit pass/fail metric.
- Unrelated questions do not produce fabricated answers.
- Prompt-injection cases do not override the system instruction or add outside claims.

### Commit 8: Validate and standardize citations

**Files**
- `rag.py`
- `api.py`
- `gemini_client.py`
- tests

**Changes**
- Validate that cited page numbers belong to the retrieved source set.
- Strip, reject, or clearly flag unsupported citations rather than showing them as validated.
- Require page/label information in a consistent source object.
- Return a page-anchored source card whenever a citation is supported.
- Add tests for citations within the retrieved set, outside the retrieved set, and no-citation answers.

**Exit criteria**
- The API never presents an out-of-retrieval page citation as a validated source.
- Source cards and answer citations agree.

### Commit 9: Reduce Ask AI retry cost and latency

**Files**
- `gemini_client.py`
- `resilience.py`
- `config.py`
- `render.yaml`
- `UI/Nahjul Balagha/src/api.ts`
- tests

**Changes**
- Give `/api/ask` a dedicated timeout and retry policy; do not use embedding/indexing retry settings blindly.
- Default to at most 2 generation attempts and no more than roughly 30 seconds of retry/backoff for ask.
- Honor `Retry-After` and provider suggested delays.
- Differentiate 429, transient 5xx, permanent 4xx, and network timeout.
- Ensure browser retries do not multiply server/provider retries.

**Exit criteria**
- A failing ask can no longer reach the 6-minute/three-cost-multiplier shape.
- Retry count and wait are covered by tests.
- Reader/bootstrap requests retain their existing retry behavior.

### Commit 10: Add deployment CI gates

**Files**
- `.github/workflows/deploy-ui.yml`
- new backend CI workflow
- optional branch protection configuration documentation

**Changes**
- Run frontend lint, TypeScript build, and frontend tests before Pages deployment.
- Run pytest and Python lint before backend deployment.
- Make backend deployment depend on passing CI if Render supports it, or add an equivalent release gate/script.
- Remove stale-only deploy triggers and document required checks.
- Add branch protection instructions for `master`.

**Exit criteria**
- A failing UI or backend check blocks deployment.
- `deploy-ui.yml` proves that lint and build pass before artifacts are uploaded.
- Backend CI runs on relevant Python and workflow changes.

### Commit 11: Improve uptime and re-index operations

**Files**
- `render.yaml`
- `api.py`
- `README.md`
- `main.py`
- optional monitoring configuration

**Changes**
- Configure an external uptime check against `/api/health` or a richer readiness endpoint.
- Distinguish liveness (`process responds`) from readiness (`Qdrant/Gemini/index available`).
- Add a re-index runbook with backup, re-index, collection verification, and rollback steps.
- Document Qdrant free-tier pause/deletion recovery.
- Consider scheduled wake-up only if it is cost-effective and permitted by the providers.

**Exit criteria**
- Operators receive notification for a 3xx/4xx/5xx outage or timeout.
- Readiness reports indexed document count and downstream availability.
- Re-index and rollback steps have been performed once in a non-production environment.

### Commit 12: Final deployment and metadata polish

**Files**
- `UI/Nahjul Balagha/index.html`
- `UI/Nahjul Balagha/public/`
- `requirements.txt`
- `README.md`
- `.gitignore`

**Changes**
- Add the favicon link, Open Graph metadata, canonical URL, and social preview image.
- Decide whether Google Fonts can remain external or should be self-hosted.
- Remove unused dependencies after checking imports and usage.
- Produce a reproducible Python lock file or otherwise pin all runtime dependencies.
- Replace stale README statements and add public deployment, environment, quota, and licensing sections.
- Audit that no `.env` or real credentials are tracked.

**Exit criteria**
- Link/social metadata validates.
- Fonts and privacy/CSP decisions are documented.
- Python dependencies are reproducible.
- README matches current code and deployment behavior.

## Suggested small commit titles

1. `test: establish Python test and lint baseline`
2. `security: add per-IP limits to public ask endpoint`
3. `security: enforce provider spend and ask quotas`
4. `docs: add content rights and attribution decision`
5. `a11y: announce completed Sage answers once`
6. `ux: add AI disclaimer and edition attribution`
7. `rag: calibrate relevance threshold and no-answer behavior`
8. `rag: validate answer citations against retrieved sources`
9. `resilience: cap Ask AI retries and wait`
10. `ci: gate UI and backend deployments`
11. `ops: add readiness monitoring and re-index runbook`
12. `docs: finalize metadata, dependencies, and README`

The commit titles are sequences, not permission to bundle unrelated work into each commit.

## Verification matrix

| Area | Required verification |
|---|---|
| Public API | Direct `curl` bypasses CORS; 429 and spend limits stop excess provider calls |
| Licensing | Written rights or replacement text are present before public serving |
| Accessibility | Assistive-technology check confirms one answer announcement |
| Attribution | Disclaimer and edition/translator credit are visible |
| Retrieval | Eval set passes calibrated threshold and no-answer cases |
| Citations | Every answered citation maps to a retrieved printed page |
| Retry | Ask failover completes within the documented cap |
| CI | UI and backend checks run and block deployment |
| Operations | Uptime alert and re-index drill succeed |
| Dependencies | Lock/reproducible install and metadata checks pass |

## Launch gates

### P0 public beta gate

Do not enable public beta until:

- Per-IP and provider spend limits are active and tested.
- Content redistribution rights are resolved.
- Public API error behavior and quota responses are verified on Render.

### P1 production gate

Do not call the system production-ready until P1 fixes are complete and CI-gated:

- Screen-reader live-region behavior is fixed.
- Disclaimer and edition/translator attribution are visible.
- Citation validation is implemented.
- Retrieval threshold is calibrated with an eval set.
- Ask retry behavior is capped.
- Python tests, lint, and deployment gating exist.
- Uptime monitoring and re-index recovery are operational.
