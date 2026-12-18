# SoftInZa Website Health Checker — Phase 1 Upgrade Plan

## Status

Phase 1 architecture and upgrade planning. This document is a proposal for the
next implementation phases; it does not claim that the planned features already
exist.

## 1. Current baseline

The project currently uses:

- Next.js 14 + React 18 in `frontend/`.
- Node.js 20 + Express in `backend/`.
- Cheerio/Axios for static crawling and optional Playwright for browser checks.
- Optional MongoDB, PageSpeed, OpenAI, mail, Telegram and Slack integrations.
- Rule-based audit modules under `backend/modules/`.
- Scan orchestration under `backend/engine/scanRunner.js`.
- File/MongoDB persistence under `backend/engine/store.js` and `backend/engine/history.js`.
- PDF/HTML/Markdown reporting under `backend/engine/reports.js`.

Working features will be preserved and upgraded incrementally.

## 2. Target architecture

```mermaid
flowchart LR
  UI[Next.js UI] --> API[Express API]
  API --> Jobs[Scan job coordinator]
  Jobs --> Crawl[Static crawler]
  Jobs --> Browser[Optional browser worker]
  Jobs --> Rules[Audit rule modules]
  Rules --> Evidence[Unified findings + coverage]
  Evidence --> Score[Versioned scoring]
  Score --> Reports[HTML/PDF/MD/JSON reports]
  Jobs --> Store[Storage adapter]
  Store --> File[File storage]
  Store --> Mongo[MongoDB]
  Monitor[Monitor scheduler] --> Jobs
```

### Architectural decisions

1. Keep the backend in Node.js; a Python worker is not justified by the current
   codebase and would increase installation and deployment complexity.
2. Keep audit rules pure where possible: input snapshot in, findings out.
3. Add a coordinator/job abstraction without requiring Redis initially.
4. Keep storage behind an adapter so file storage remains usable for local/self-
   hosted installs and MongoDB remains available for persistent deployments.
5. Use one finding model for every audit module; the UI, scoring engine and
   reports consume the same model.
6. Preserve current API routes and add versioned/optional fields first. Existing
   clients must continue to work during migration.

## 3. File-level implementation map

### Backend foundations

- `backend/engine/findingSchema.js` — unified finding statuses, confidence,
  evidence and source metadata.
- `backend/engine/coverage.js` — completed, skipped, inconclusive and errored
  test/page coverage calculations.
- `backend/engine/scanJob.js` — real scan lifecycle states and timestamps.
- `backend/engine/scanRunner.js` — adapt current orchestration to emit job events,
  coverage and finding metadata.
- `backend/engine/scoringEngine.js` — versioned scoring rules, coverage-aware
  normalization and score explanations.
- `backend/engine/history.js` — comparison that does not mark untested issues as
  fixed.
- `backend/engine/store.js` — storage adapter methods for jobs, findings and
  reports while retaining current JSON fallback.
- `backend/engine/reports.js` — add JSON output, coverage, environment, scoring
  version and explicit limitations.
- `backend/engine/recommendations.js` and `backend/engine/fixFiles.js` — expose
  beginner/developer guidance and clearly label generated files as drafts.
- `backend/engine/safety.js` and `backend/engine/http.js` — strengthen redirect,
  DNS-resolution and browser-network protections.

### Audit modules

Existing modules under `backend/modules/` will be upgraded in place. Each module
will return normalized findings and machine-readable test metadata instead of
creating a second audit engine. Priority order:

1. browser, performance and accessibility reliability;
2. SEO and technical evidence completeness;
3. security wording and passive-check coverage;
4. content, business, social and technology confidence metadata.

### API

- `backend/server.js` — preserve current endpoints and add job/config/report
  capabilities.
- `backend/engine/http.js` — shared safe fetch policy for crawler and browser.
- `backend/engine/monitor.js` — use the job coordinator and expose scheduler
  health without implying that a sleeping process is monitoring.

### Frontend

- `frontend/pages/index.js` — guided scanner and overview empty state.
- `frontend/components/SoftinzaLayout.js` — navigation, theme variables and
  responsive shell.
- `frontend/components/Panels.js` — split into task-oriented panels for summary,
  coverage, findings, evidence, fix center, reports and history.
- `frontend/components/ScannerWizard.js` — new URL, mode, options, review and
  start flow.
- `frontend/components/ScanProgress.js` — render actual job states only.
- `frontend/components/FindingsTable.js` — beginner/advanced evidence views.
- `frontend/components/ScoreCards.js` — display only measured categories and
  explain score changes.
- `frontend/components/FixCenter.js` — prioritized fixes and verification steps.
- `frontend/lib/api.js` — one API client with consistent error handling.
- `frontend/lib/i18n.js` and `frontend/lib/bn.js` — extend translations without
  duplicating audit logic.
- `frontend/styles/globals.css` — centralized responsive design tokens and
  accessible focus/contrast states.

## 4. Proposed API additions

Existing routes remain compatible.

| Route | Purpose |
|---|---|
| `GET /api/config` | Return supported scan modes/options and enabled integrations |
| `POST /api/scan` | Accept beginner/advanced options and return `scanId` + job state |
| `GET /api/scans/:id/status` | Return real lifecycle state, stage timestamps and errors |
| `GET /api/scans/:id` | Return normalized result, findings and coverage |
| `GET /api/report/:id.json` | Download machine-readable report |
| `GET /api/scans/:id/findings` | Filter findings by category, severity and status |
| `GET /api/health/details` | Report API, storage, browser and scheduler readiness |
| `POST /api/monitors` | Continue current monitor creation with explicit capability status |
| `DELETE /api/monitors/:id` | Add authenticated/verified monitor removal path |

The current report, history, compare, bulk, share and lead routes remain in
place. New fields are additive and old fields are retained during migration.

## 5. Data model changes

### Finding

```json
{
  "id": "stable-rule-page-key",
  "ruleId": "seo.missing-title",
  "category": "SEO",
  "title": "Missing page title",
  "status": "fail",
  "severity": "high",
  "confidence": "high",
  "affectedUrl": "https://example.test/",
  "affectedElement": "head > title",
  "detectionMethod": "static_html",
  "evidence": {"actual": null, "expected": "one title"},
  "source": {"provider": "crawler", "collectedAt": "ISO-8601"},
  "recommendation": "Add a unique title.",
  "verification": ["Inspect the generated HTML"],
  "scanId": "uuid"
}
```

### Scan metadata

- `scanVersion`
- `scoringVersion`
- `scanMode`
- `configuration`
- `environment` (browser, provider, location when available)
- `coverage`
- `jobState`
- `startedAt`, `completedAt`

### Migration strategy

- No destructive migration.
- Existing scan JSON remains readable.
- Normalize legacy issues at read time first.
- Write new scans in the new format.
- Add MongoDB indexes only after checking existing collections.
- Keep a backup/export command before any MongoDB index or schema change.

## 6. Scoring policy

- Add `SCORING_V1` as the first explicit version; retain current historical
  scores as legacy results.
- Categories with no applicable tests are `not_tested`, not 100.
- Inconclusive/error/skipped tests are excluded from the denominator and shown in
  coverage.
- Overall score is normalized only over applicable categories.
- Every score card links to its rule breakdown and coverage.
- Technology detection remains informational and never affects health scores.

## 7. Dependencies

No dependency is required for the first phase. Before implementation, verify:

- Playwright Chromium installation and version compatibility.
- Existing optional `axe-core` and `nodemailer` behavior.
- A test runner suitable for current Node code, preferably Node's built-in test
  runner or the existing script before adding Jest/Vitest.
- Docker availability before adding Compose-specific tooling.

Avoid adding Redis, BullMQ, Lighthouse or Python until a measured requirement
justifies the operational cost. PageSpeed remains optional.

## 8. Security plan

- Re-check DNS after every redirect.
- Resolve and validate IPv4/IPv6 destinations before HTTP and browser access.
- Block loopback, private, link-local, multicast and cloud metadata ranges.
- Apply request, response-size, timeout, page, concurrency and browser limits.
- Use a browser context with blocked local-file and internal-network access.
- Keep API keys server-side.
- Add authenticated admin operations and avoid token exposure in URLs where
  practical.
- Redact secrets, cookies and authorization headers from evidence and reports.
- Preserve consent, retention and deletion behavior for leads/analytics.

## 9. Testing plan

### Unit

- URL normalization and safety
- Finding normalization
- Coverage calculation
- Score versioning
- Report serialization
- Comparison status transitions

### Integration

- Scan job lifecycle
- File and MongoDB storage adapters
- API compatibility
- Browser failure/degraded mode
- Report downloads
- Monitoring and notifications

### End-to-end

- New scan wizard to report
- Beginner/advanced views
- Finding evidence and Fix Center
- Report download
- Fix controlled fixture, rescan and compare
- Bulk scan and CSV

### Required controlled fixtures

- Healthy site
- Missing metadata
- Broken links/assets
- JavaScript SPA
- Redirect loop
- Private-IP/SSRF target
- Accessibility violations
- Slow resources
- Security-header variations

Every validation will be reported as Passed, Failed, Blocked or Not Run.

## 10. Implementation phases after approval

1. **Phase 2A — Reliability foundation:** install Chromium, fix failing tests,
   add finding/coverage/job primitives.
2. **Phase 2B — API/report compatibility:** expose status, JSON report and
   versioned metadata without breaking current routes.
3. **Phase 2C — UI foundation:** guided scanner, real progress, overview and
   responsive design system.
4. **Phase 3 — Evidence and audit accuracy:** upgrade modules and browser/
   performance behavior.
5. **Phase 4 — Fix Center and reporting:** evidence-first report redesign and
   verification workflow.
6. **Phase 5 — Monitoring/queue:** safe job limits, retries and scheduler health.
7. **Phase 6 — Open-source packaging:** Docker, docs, contribution/security
   files and installation diagnostics.
8. **Phase 7 — QA/security/release:** execute the complete test matrix and
   publish a truthful release checklist.

## 11. Rollback strategy

- Work in small, reviewable commits.
- Keep current endpoints and legacy result readers until the new format is
  proven.
- Feature-flag the new scanner UI and job coordinator.
- Export/backup MongoDB before index or data changes.
- Keep generated reports immutable by scan ID.
- Disable new capabilities through environment flags if a deployment issue is
  found.
- Never delete existing scans, leads or monitoring records during rollout.

## 12. Approval gate

This plan is ready for implementation review. No Phase 2 code changes should be
started until the project owner approves this architecture or specifies changes
to its scope.
