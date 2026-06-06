# Implementation Plan: SentinelAI — AI-Powered Incident Intelligence & Response System

## Overview

Implement SentinelAI as a single Next.js 14 full-stack application (TypeScript + Tailwind + ShadCN). All backend logic lives in `app/api/` Route Handlers and `lib/services/` TypeScript modules — there is no separate Python/FastAPI process. The pipeline flows: upload → detect → classify → RCA → impact → fix → alert → chat, with all runtime state held in a Node.js in-memory store singleton (`lib/store.ts`). Every AI-driven analysis calls Google Gemini via the `@google/generative-ai` npm package with structured JSON enforcement and rule-based fallback.

Tasks are ordered by dependency: project scaffolding first, then data/store layer, then service layer, then API route handlers, then frontend components, then tests.

---

## Tasks

- [x] 1. Project scaffolding
  - [x] 1.1 Initialise Next.js 14 project with TypeScript, Tailwind, and App Router
    - Run `npx create-next-app@14 sentinel-ai --typescript --tailwind --app --src-dir=false --import-alias "@/*"` in `d:\hackathon_gdg\` to create the single `sentinel-ai/` project directory
    - Confirm `app/`, `lib/`, `public/`, `next.config.mjs`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.js` are generated
    - Delete the placeholder `app/page.tsx` content (keep the file) and empty `app/globals.css` beyond the Tailwind directives
    - Create the full directory skeleton: `app/api/`, `components/dashboard/`, `components/ui/`, `lib/services/`, `hooks/`
    - _Requirements: Architecture > Project Structure_

  - [x] 1.2 Install runtime dependencies and initialise ShadCN UI
    - From `sentinel-ai/`, install pinned runtime deps:
      `npm install @google/generative-ai@^0.12.0 recharts@^2.12.4 lucide-react@^0.378.0 clsx@^2.1.1 tailwind-merge@^2.3.0`
    - Initialise ShadCN UI: `npx shadcn-ui@latest init` — choose `Default` style, `slate` base colour, CSS variables enabled
    - Install required ShadCN components: `npx shadcn-ui@latest add card badge button tabs progress skeleton toast`
    - Confirm `components/ui/` contains the installed ShadCN primitives
    - _Requirements: Architecture > Dependencies_

  - [x] 1.3 Create environment configuration files
    - Create `sentinel-ai/.env.local` (gitignored) with:
      ```
      GEMINI_API_KEY=your_api_key_here
      REVENUE_PER_MINUTE_PKR=50000
      Z_SCORE_THRESHOLD=2.0
      ```
    - Create `sentinel-ai/.env.example` (committed) listing the same keys with placeholder values and a comment explaining each
    - Add `.env.local` to `.gitignore` if not already present
    - _Requirements: Environment Configuration_

- [x] 2. TypeScript types (`lib/types.ts`)
  - [x] 2.1 Define all application-wide TypeScript interfaces and enums
    - Create `sentinel-ai/lib/types.ts` with the following exports:
      - `type SpikeClassification = "POSITIVE_SPIKE" | "NEGATIVE_SPIKE" | "SUSPICIOUS_SPIKE"`
      - `type SeverityLevel = "SEV-3" | "SEV-2" | "SEV-1" | "CRITICAL"`
      - `type SpikeMetric = "request_count" | "error_rate" | "latency_ms"`
      - `type AlertChannel = "email" | "whatsapp" | "browser"`
      - `type AlertStatus = "sent" | "failed"`
      - `interface LogEntry` — `id: string`, `timestamp: string` (ISO 8601), `service_name: string`, `request_count: number`, `error_rate: number` (0–1), `latency_ms: number`, `status_codes: Record<string, number>`
      - `interface Spike` — `spike_id: string`, `service_name: string`, `spike_metric: SpikeMetric`, `spike_value: number`, `baseline_mean: number`, `baseline_stddev: number`, `z_score: number`, `timestamp: string`
      - `interface ClassifiedSpike extends Spike` — adds `classification`, `confidence_score: number` (0–100), `classification_reason: string`, `severity: SeverityLevel | null`, `request_count_z: number`, `error_rate_z: number`, `latency_ms_z: number`, `spike_request_count: number`, `spike_error_rate: number`, `spike_latency_ms: number`, `total_request_count: number`
      - `interface RCAReport` — `rca_id: string`, `spike_id: string`, `root_cause_summary: string`, `correlated_anomalies: string[]`, `confidence_score: number`
      - `interface BusinessImpactReport` — `impact_id: string`, `spike_id: string`, `users_affected_pct: number`, `estimated_downtime_minutes: number`, `revenue_loss_pkr: number`, `notes: string`
      - `interface RemediationPlan` — `plan_id: string`, `spike_id: string`, `immediate_actions: string[]`, `short_term_actions: string[]`, `long_term_actions: string[]`
      - `interface Alert` — `alert_id: string`, `incident_id: string`, `channel: AlertChannel`, `severity: SeverityLevel`, `dispatched_at: string`, `status: AlertStatus`
      - `interface ChatRequest` — `message: string`, `incident_id?: string | null`
      - `interface ChatResponse` — `reply: string`, `incident_id: string | null`, `request_id: string`
      - `interface UploadResponse` — `parsed_count: number`, `skipped_count: number`, `request_id: string`
      - `interface AnalyzeResponse` — `incidents: ClassifiedSpike[]`, `warnings: string[]`, `request_id: string`
      - `interface HealthResponse` — `status: string`, `version: string`, `request_id: string`
    - _Requirements: Data Models; TypeScript Types_

- [x] 3. In-memory store singleton (`lib/store.ts`)
  - [x] 3.1 Implement the Node.js module-singleton in-memory store
    - Create `sentinel-ai/lib/store.ts`
    - Define an `InMemoryStore` interface/class with these fields (all initialised to empty on first import):
      - `logEntries: LogEntry[]`
      - `logsByService: Record<string, LogEntry[]>`
      - `spikes: Record<string, ClassifiedSpike>` — keyed by `spike_id`
      - `rcaReports: Record<string, RCAReport>` — keyed by `spike_id`
      - `impactReports: Record<string, BusinessImpactReport>` — keyed by `spike_id`
      - `remediationPlans: Record<string, RemediationPlan>` — keyed by `spike_id`
      - `alerts: Alert[]`
    - Implement a `reset()` method that reassigns all fields to their empty-collection defaults
    - Implement lookup helpers: `getSpike(spikeId: string): ClassifiedSpike | null`, `getRca(spikeId: string): RCAReport | null`, `getImpact(spikeId: string): BusinessImpactReport | null`, `getPlan(spikeId: string): RemediationPlan | null`
    - Export a single `store` constant: `export const store = new InMemoryStore()` — this module-level singleton persists across Next.js route handler invocations within the same Node.js process (dev and production)
    - _Requirements: In-Memory Store; Architecture_

- [x] 4. Utility modules
  - [x] 4.1 Implement `lib/utils.ts`
    - Create `sentinel-ai/lib/utils.ts` with:
      - `cn(...inputs: ClassValue[]): string` — combine `clsx` and `tailwind-merge` for conditional class merging (same pattern as ShadCN default)
      - `formatPKR(n: number): string` — format number as Pakistani Rupee, e.g. `"PKR 1,250,000"`; use `Intl.NumberFormat` with `'ur-PK'` locale or manual comma insertion
      - `formatDuration(minutes: number): string` — returns human-readable string, e.g. `"5 min"`, `"1 hr 10 min"`
      - `newId(): string` — returns a UUID v4 string using `crypto.randomUUID()` (available in Node 18+ and modern browsers)
      - `parseTimestamp(raw: string | number): Date` — parse ISO 8601 strings (with or without `Z`), Unix epoch numbers; throw `Error` on unparseable input
    - _Requirements: Utilities; Data Models_

  - [x] 4.2 Implement `lib/services/ingestion.ts` — log file parsers
    - Create `sentinel-ai/lib/services/ingestion.ts`
    - Implement `parseCSV(content: string): { records: Record<string, string>[]; skipped: number }` — split by newline, parse header row, handle quoted fields; skip rows with unparseable timestamps (increment `skipped`)
    - Implement `parseJSON(content: string): { records: Record<string, unknown>[]; skipped: number }` — accept JSON array `[...]` and newline-delimited JSON (one object per line); skip invalid lines
    - Implement `parsePlaintext(content: string): { records: Record<string, string>[]; skipped: number }` — regex-extract `timestamp`, `service_name`, `request_count`, `error_rate`, `latency_ms` from common HTTP log line formats
    - Implement `coerceLogRecord(raw: Record<string, unknown>): LogEntry | null` — apply defaults for missing optional fields (`request_count: 0`, `error_rate: 0`, `latency_ms: 0`, `status_codes: {}`); clamp `error_rate` to [0, 1]; clamp `request_count` and `latency_ms` to ≥ 0; return `null` on missing or invalid timestamp; assign a new UUID as `id`
    - Implement `parseUpload(file: File | { name: string; content: string }): { entries: LogEntry[]; parsedCount: number; skippedCount: number }` — detect file type by extension (`.csv`, `.json`, `.txt`, `.log`), call appropriate parser, coerce all records, return summary
    - _Requirements: Ingestion; Properties 1, 2, 3_

- [x] 5. Spike detection engine (`lib/services/spike-detector.ts`)
  - [x] 5.1 Implement Z-score spike detection in TypeScript
    - Create `sentinel-ai/lib/services/spike-detector.ts`
    - Implement `computeStats(values: number[]): { mean: number; stddev: number }` — population standard deviation: `sqrt(sum((v - mean)^2) / n)`; return `{ mean: 0, stddev: 0 }` for empty array
    - Implement `zScore(value: number, mean: number, stddev: number): number` — return `0` when `stddev === 0`
    - Implement `detect(entries: LogEntry[], zThreshold = 2.0): { spikes: Spike[]; warnings: string[] }` — group entries by `service_name`; skip services with < 3 entries (add warning); compute per-metric Z-scores for `request_count`, `error_rate`, `latency_ms`; flag entries exceeding threshold; merge multi-metric spikes within 5-minute windows into a single `Spike` (the metric with highest Z-score becomes `spike_metric`); store per-metric Z-scores on the spike for classifier use; assign a UUID as `spike_id`
    - Edge case: all values identical (stddev = 0) → `z_score = 0`, no spike flagged
    - _Requirements: Spike Detection Algorithm; Properties 4, 5_

- [x] 6. Spike classification engine (`lib/services/spike-classifier.ts`)
  - [x] 6.1 Implement priority-rule spike classifier in TypeScript
    - Create `sentinel-ai/lib/services/spike-classifier.ts`
    - Implement `detectBotPattern(entries: LogEntry[], spike: Spike): boolean` — compare consecutive 5-minute bucket request counts; return `true` if any consecutive pair has ratio > 2.0 (rapid doubling heuristic); also check 40% identical-request condition when raw log lines with path data are available
    - Implement `computeConfidence(spike: ClassifiedSpike): number` — weighted formula: `request_count_z × 0.3 + error_rate_z × 0.5 + latency_ms_z × 0.2`; scale: `Math.min(100, Math.round((raw / 6.0) * 100))`; clamp to [0, 100]
    - Implement `classify(spike: Spike, allEntries: LogEntry[], allSpikes: Spike[]): ClassifiedSpike` — apply three-tier priority rules in strict order:
      1. `NEGATIVE_SPIKE` if `error_rate_z > 2.0 || latency_ms_z > 2.0`
      2. `SUSPICIOUS_SPIKE` if `request_count_z > 2.0 && detectBotPattern(...)`
      3. `POSITIVE_SPIKE` if `request_count_z > 2.0 && error_rate_z <= 1.0 && latency_ms_z <= 1.0`
    - Set `classification_reason` as a descriptive human-readable string explaining which conditions triggered
    - Compute and set `confidence_score` using `computeConfidence`
    - Write result into `store.spikes`
    - _Requirements: Spike Classification Logic; Properties 6, 7_

- [x] 7. Gemini client wrapper (`lib/services/gemini-client.ts`)
  - [x] 7.1 Implement `@google/generative-ai` wrapper
    - Create `sentinel-ai/lib/services/gemini-client.ts`
    - Import `GoogleGenerativeAI` from `@google/generative-ai`; initialise with `process.env.GEMINI_API_KEY`; use model `gemini-1.5-flash`
    - Implement `isAvailable(): boolean` — return `false` when `GEMINI_API_KEY` is unset or empty
    - Implement `generateJSON<T>(systemPrompt: string, userPrompt: string): Promise<T | null>` —
      - Send request with `responseMimeType: "application/json"` generation config
      - On success, `JSON.parse` the response text and return the typed object
      - On parse failure, attempt regex extraction `/{[\s\S]*}/` to pull JSON from prose-wrapped response
      - On second failure (or API error), log the error to `console.error` and return `null`
    - _Requirements: Gemini Integration; Properties 8, 9, 12, 16_

- [x] 8. RCA engine (`lib/services/rca-engine.ts`)
  - [x] 8.1 Implement root cause analysis engine
    - Create `sentinel-ai/lib/services/rca-engine.ts`
    - Implement `buildPrompt(spike: ClassifiedSpike, contextEntries: LogEntry[]): { system: string; user: string }` — use the exact RCA prompt templates from the design document; include service name, classification, spike metric, observed value, baseline mean/stddev, Z-score, all three per-metric Z-scores, and up to 20 context log lines sorted by timestamp descending
    - Implement `fallbackReport(spikeId: string): RCAReport` — return `{ rca_id: newId(), spike_id: spikeId, root_cause_summary: "AI analysis unavailable — manual review required", correlated_anomalies: [], confidence_score: 0 }`
    - Implement `analyze(spikeId: string): Promise<RCAReport>` —
      - Fetch spike from `store.getSpike(spikeId)`; return 404-equivalent error if not found
      - Retrieve context log entries for the spike's service from `store.logsByService`
      - If Gemini not available, return fallback
      - Call `geminiClient.generateJSON<RCAReport>(system, user)`; validate response has required fields
      - Clamp `confidence_score` to [0, 100]; truncate `root_cause_summary` to 500 chars
      - On any failure, use `fallbackReport`
      - Write result to `store.rcaReports[spikeId]`; return report
    - _Requirements: RCA Engine; Properties 8, 9_

- [x] 9. Business impact calculator (`lib/services/impact-calculator.ts`)
  - [x] 9.1 Implement business impact calculation
    - Create `sentinel-ai/lib/services/impact-calculator.ts`
    - Implement `computeUsersAffected(spike: ClassifiedSpike): number` — `NEGATIVE_SPIKE`: `Math.round(spike.spike_error_rate * 100 * 100) / 100` (rounded to 2 dp); `POSITIVE_SPIKE` / `SUSPICIOUS_SPIKE`: `0`
    - Implement `computeDowntime(entries: LogEntry[], spike: ClassifiedSpike): number` — filter spike-window entries where `error_rate > 0.1`; compute `(lastTimestamp - firstTimestamp) / 60000` in minutes; enforce minimum 1 for `NEGATIVE_SPIKE`; return `0` for others
    - Implement `computeRevenueLoss(downtimeMinutes: number): number` — `downtimeMinutes * Number(process.env.REVENUE_PER_MINUTE_PKR ?? 50000)`; return `0` for zero downtime
    - Implement `calculate(spikeId: string): BusinessImpactReport` — fetch spike and entries from store; call the three helpers; write to `store.impactReports[spikeId]`; return report
    - _Requirements: Business Impact Formula; Properties 10, 11_

- [x] 10. Remediation advisor (`lib/services/remediation-advisor.ts`)
  - [x] 10.1 Implement AI-powered remediation advisor
    - Create `sentinel-ai/lib/services/remediation-advisor.ts`
    - Implement `buildPrompt(spike: ClassifiedSpike, rca: RCAReport, impact: BusinessImpactReport): { system: string; user: string }` — use exact remediation prompt template from design document
    - Implement `fallbackPlan(spike: ClassifiedSpike): RemediationPlan` — classification-specific fallbacks:
      - `NEGATIVE_SPIKE`: `immediate_actions: ["Rollback latest deployment", "Restart affected service pods", "Block suspicious source IPs"]`, scale-out suggestions in `short_term_actions`, architecture hardening in `long_term_actions`
      - `SUSPICIOUS_SPIKE`: `immediate_actions: ["Enable rate limiting on affected endpoints", "Block offending IP ranges"]`
      - `POSITIVE_SPIKE`: `immediate_actions: []` (always empty), `short_term_actions: ["Scale out service horizontally", "Review autoscaling thresholds"]`
    - Implement `advise(spikeId: string): Promise<RemediationPlan>` — fetch spike/rca/impact from store (auto-run missing prerequisites); call Gemini; enforce `POSITIVE_SPIKE` always has empty `immediate_actions` regardless of Gemini output; write to `store.remediationPlans[spikeId]`; return plan
    - _Requirements: Remediation Advisor; Property 12_

- [x] 11. Alert dispatcher (`lib/services/alert-dispatcher.ts`)
  - [x] 11.1 Implement alert dispatcher with mock channels and SSE event emitter
    - Create `sentinel-ai/lib/services/alert-dispatcher.ts`
    - Implement `assignSeverity(spike: ClassifiedSpike): SeverityLevel` — follow exact lookup table: `POSITIVE_SPIKE` → `"SEV-3"`, `SUSPICIOUS_SPIKE` → `"SEV-2"`, `NEGATIVE_SPIKE` with `confidence_score < 70` → `"SEV-1"`, `NEGATIVE_SPIKE` with `confidence_score >= 70` → `"CRITICAL"`
    - Create a module-level `EventEmitter` instance (Node.js `events` module) named `alertEmitter` and export it — this allows the SSE route handler to subscribe to alert events
    - Implement `sendEmail(alert: Alert, spike: ClassifiedSpike): AlertStatus` — mock: `console.log` a formatted email body with subject, incident ID, severity, service, classification, reason, and timestamp; always return `"sent"` in mock mode
    - Implement `sendWhatsApp(alert: Alert, spike: ClassifiedSpike): AlertStatus` — attempt `fetch(process.env.WHATSAPP_WEBHOOK_URL, { method: "POST", body: JSON.stringify({...}) })` with the five required fields; return `"failed"` on any error (including unset URL); return `"sent"` on success
    - Implement `sendBrowser(alert: Alert): AlertStatus` — emit `alertEmitter.emit("alert", alert)`; return `"sent"`
    - Implement `dispatch(incident: ClassifiedSpike): Alert[]` — only dispatch for `SEV-1` and `CRITICAL`; attempt all three channels independently (catch per-channel errors for failure isolation); write all `Alert` objects to `store.alerts`; return the list of alerts created
    - _Requirements: Alert Dispatching; Properties 13, 14, 15_

- [ ] 12. Chat copilot (`lib/services/chat-copilot.ts`)
  - [x] 12.1 Implement Gemini-backed chat with incident context
    - Create `sentinel-ai/lib/services/chat-copilot.ts`
    - Implement `buildContext(incidentId: string | null | undefined): string` — when `incidentId` provided, serialise the spike + RCA report + impact report + remediation plan for that incident as a JSON string; when absent, summarise all incidents in the store (service name, classification, confidence score)
    - Implement `buildPrompt(message: string, context: string): { system: string; user: string }` — use exact chat copilot prompt template from design document
    - Implement `chat(message: string, incidentId?: string | null): Promise<ChatResponse>` — call `geminiClient.generateJSON` with a loose return type (the chat response is free-form text, not structured JSON); on failure return `{ reply: "AI assistant is temporarily unavailable. Please try again shortly.", incident_id: incidentId ?? null, request_id: newId() }`; echo `incident_id` unchanged in all cases
    - _Requirements: Chat Copilot; Property 16_

- [x] 13. API Route Handlers (`app/api/`)
  - [x] 13.1 Implement `POST /api/upload-logs` route handler
    - Create `sentinel-ai/app/api/upload-logs/route.ts`
    - Export an `async function POST(request: Request): Promise<Response>` handler
    - Parse the request body with `request.formData()`; extract the `file` field (a `File` / `Blob`)
    - Validate: empty file → `Response.json({ detail: "File is empty", request_id }, { status: 400 })`; file > 10 MB → `Response.json({ detail: "File size exceeds 10 MB limit", request_id }, { status: 413 })`
    - Read file content with `file.text()`, call `parseUpload()` from `ingestion.ts`, call `store.reset()`, write entries to store, return `UploadResponse`
    - Generate `request_id` via `newId()` and include in all responses (success and error)
    - _Requirements: Upload endpoint; Property 17_

  - [x] 13.2 Implement `POST /api/analyze` route handler
    - Create `sentinel-ai/app/api/analyze/route.ts`
    - Export `async function POST(request: Request): Promise<Response>`
    - Call `detect(store.logEntries)` from `spike-detector.ts`; for each spike call `classify(...)` from `spike-classifier.ts`; auto-dispatch alerts for SEV-1/CRITICAL via `dispatch()` from `alert-dispatcher.ts`
    - Return `AnalyzeResponse` with `incidents`, `warnings`, and `request_id`
    - Return empty `{ incidents: [], warnings: [...], request_id }` (not 4xx) when no logs or no spikes found
    - _Requirements: Analyze endpoint; Property 17_

  - [x] 13.3 Implement `POST /api/rca` route handler
    - Create `sentinel-ai/app/api/rca/route.ts`
    - Export `async function POST(request: Request): Promise<Response>`
    - Parse JSON body for `{ spike_id: string }`; return 400 on missing field
    - Return 404 `{ detail: "Spike not found: {spike_id}", request_id }` if spike not in store
    - Call `analyze(spikeId)` from `rca-engine.ts`; return the `RCAReport`
    - _Requirements: RCA endpoint; Property 17_

  - [x] 13.4 Implement `POST /api/impact` route handler
    - Create `sentinel-ai/app/api/impact/route.ts`
    - Export `async function POST(request: Request): Promise<Response>`
    - Parse `{ spike_id }` from body; validate and 404 on missing spike
    - Call `calculate(spikeId)` from `impact-calculator.ts`; return `BusinessImpactReport`
    - _Requirements: Impact endpoint; Property 17_

  - [x] 13.5 Implement `POST /api/fix` route handler
    - Create `sentinel-ai/app/api/fix/route.ts`
    - Export `async function POST(request: Request): Promise<Response>`
    - Parse `{ spike_id }` from body; validate and 404 on missing spike
    - Call `advise(spikeId)` from `remediation-advisor.ts` (which auto-fetches/computes prerequisites); return `RemediationPlan`
    - _Requirements: Fix endpoint; Property 17_

  - [x] 13.6 Implement `POST /api/chat` route handler
    - Create `sentinel-ai/app/api/chat/route.ts`
    - Export `async function POST(request: Request): Promise<Response>`
    - Parse `ChatRequest` from body (`message: string`, optional `incident_id`)
    - Call `chat(message, incidentId)` from `chat-copilot.ts`; return `ChatResponse`
    - _Requirements: Chat endpoint; Property 17_

  - [x] 13.7 Implement `GET /api/health` route handler
    - Create `sentinel-ai/app/api/health/route.ts`
    - Export `async function GET(): Promise<Response>`
    - Return `{ status: "ok", version: "1.0.0", request_id: newId() }`
    - _Requirements: Health endpoint; Property 17_

  - [x] 13.8 Implement `GET /api/alerts/stream` SSE route handler
    - Create `sentinel-ai/app/api/alerts/stream/route.ts`
    - Export `async function GET(): Promise<Response>`
    - Use a `ReadableStream` with a `start(controller)` function that registers a listener on `alertEmitter` (imported from `alert-dispatcher.ts`); on each `"alert"` event, enqueue `encoder.encode("data: " + JSON.stringify(alert) + "\n\n")`
    - Clean up the emitter listener using the `cancel` callback of the `ReadableStream`
    - Return `new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" } })`
    - _Requirements: Browser SSE channel; Property 14_

- [x] 14. Client-side API client (`lib/api.ts`)
  - [x] 14.1 Implement typed client-side fetch wrappers
    - Create `sentinel-ai/lib/api.ts`
    - Define an `ApiError` class extending `Error` with `status: number` and `detail: string` fields
    - Implement a typed `api` object with the following async methods (all use relative URLs — same origin, no CORS):
      - `uploadLogs(file: File): Promise<UploadResponse>` — POST to `/api/upload-logs` with `FormData`
      - `analyze(): Promise<AnalyzeResponse>` — POST to `/api/analyze` with empty body
      - `rca(spikeId: string): Promise<RCAReport>` — POST to `/api/rca` with `{ spike_id: spikeId }`
      - `impact(spikeId: string): Promise<BusinessImpactReport>` — POST to `/api/impact` with `{ spike_id: spikeId }`
      - `fix(spikeId: string): Promise<RemediationPlan>` — POST to `/api/fix` with `{ spike_id: spikeId }`
      - `chat(req: ChatRequest): Promise<ChatResponse>` — POST to `/api/chat`
    - Each method throws `ApiError` with the response `status` and `detail` field on non-2xx responses
    - _Requirements: API client_

- [x] 15. Sample data (`public/sample_logs.csv`)
  - [x] 15.1 Generate sample CSV with guaranteed spike coverage
    - Create `sentinel-ai/public/sample_logs.csv` with ≥ 50 rows
    - Columns: `timestamp,service_name,request_count,error_rate,latency_ms,status_200,status_500,status_503`
    - Three services: `auth-service`, `payment-service`, `api-gateway`; timestamps in ISO 8601 starting `2024-01-15T09:00:00Z`, 5-minute intervals
    - Baseline (~17 rows each service): `auth-service` ~120 req/5min, ~1% error, ~85ms; `payment-service` ~200 req/5min, ~0.5% error, ~95ms; `api-gateway` ~300 req/5min, ~1% error, ~100ms
    - **NEGATIVE_SPIKE window** in `auth-service` at T+30min (≥ 3 rows): `request_count ≥ 850`, `error_rate ≥ 0.42`, `latency_ms ≥ 1200` — this must yield `error_rate_z > 2.0`
    - **POSITIVE_SPIKE window** in `payment-service` at T+60min (≥ 3 rows): `request_count ≥ 1800` (≥ 3× baseline mean), `error_rate ≤ 0.01`, `latency_ms` within 10ms of baseline — this must yield `request_count_z > 2.0`, `error_rate_z ≤ 1.0`
    - **SUSPICIOUS_SPIKE window** in `api-gateway` at T+90min: consecutive 5-min bucket doubles (`300 → 650 → 1400`), `error_rate` stays ≤ 0.04 throughout
    - _Requirements: Sample Data; Integration test baseline_

- [x] 16. Checkpoint — verify project compiles and API routes are reachable
  - Run `cd sentinel-ai && npx tsc --noEmit` and confirm zero TypeScript errors
  - Run `npm run dev` and verify `GET /api/health` returns `200 OK` with `{ status: "ok", ... }`
  - Test `POST /api/upload-logs` with the sample CSV file using curl or the browser form
  - Ask the user if any questions arise before proceeding to UI components

- [x] 17. Dashboard layout and root page (`app/layout.tsx`, `app/page.tsx`)
  - [x] 17.1 Implement root layout
    - Update `sentinel-ai/app/layout.tsx` — set `<html lang="en">`, import Inter font from `next/font/google`, import `globals.css`, add ShadCN `<Toaster />` from `components/ui/toaster`
    - Set metadata: `title: "SentinelAI"`, `description: "AI-Powered Incident Intelligence & Response"`
    - _Requirements: Dashboard Layout_

  - [x] 17.2 Implement single-page dashboard shell
    - Create `sentinel-ai/app/page.tsx` as a client component (`"use client"`)
    - Implement the four-region layout wireframe from the design document using CSS Grid and Tailwind:
      - Header row: SentinelAI logo/name + `UploadControl` component
      - Two-column content area: `IncidentList` (left, scrollable) + selected incident detail panel (right: `RCACard`, `BusinessImpactCard`, `RemediationPanel`, `TimelineChart` stacked)
      - Full-width `AlertHistoryPanel` below content area
      - `ChatPanel` fixed to bottom-right as a drawer/overlay
    - Manage `selectedIncident: ClassifiedSpike | null` and `incidents: ClassifiedSpike[]` state
    - Pass data down as props; lift state up via callbacks
    - _Requirements: Dashboard Layout; Frontend Component Breakdown_

- [x] 18. `UploadControl` component
  - [x] 18.1 Implement file upload and pipeline trigger component
    - Create `sentinel-ai/components/dashboard/UploadControl.tsx` (client component)
    - File input accepting `.csv,.json,.txt,.log`, drag-and-drop zone with dashed border, "Analyse" button (disabled until file selected)
    - On submit: call `api.uploadLogs(file)`, then `api.analyze()`; for each returned incident trigger `api.rca()`, `api.impact()`, `api.fix()` in parallel via `Promise.all`
    - Show loading spinner (Lucide `Loader2` with `animate-spin`) during processing
    - Show ShadCN `useToast` error message on 400/413/422 responses with the API `detail` field
    - Accept `onComplete(incidents: ClassifiedSpike[]): void` prop; call it when full pipeline finishes
    - _Requirements: Upload, Auto-trigger pipeline; Requirement 9.8_

- [x] 19. `IncidentBadge` and `IncidentList` components
  - [x] 19.1 Implement `IncidentBadge` component
    - Create `sentinel-ai/components/dashboard/IncidentBadge.tsx`
    - Accept `classification: SpikeClassification` and `severity: SeverityLevel | null` props
    - Apply exact Tailwind colour classes from design:
      - `POSITIVE_SPIKE` → `bg-green-100 text-green-800`
      - `NEGATIVE_SPIKE` → `bg-red-100 text-red-800`
      - `SUSPICIOUS_SPIKE` → `bg-yellow-100 text-yellow-800`
      - `CRITICAL` → `bg-red-600 text-white animate-pulse`
      - `SEV-1` → `bg-orange-100 text-orange-700`
      - `SEV-2` → `bg-yellow-100 text-yellow-700`
      - `SEV-3` → `bg-gray-100 text-gray-600`
    - `CRITICAL` badge MUST include `animate-pulse` class
    - _Requirements: Colour coding; Frontend_

  - [x] 19.2 Implement `IncidentList` component
    - Create `sentinel-ai/components/dashboard/IncidentList.tsx`
    - Accept `incidents: ClassifiedSpike[]`, `selectedId: string | null`, `onSelect: (spike: ClassifiedSpike) => void` props
    - Render a scrollable list sorted by `z_score` descending
    - Each row: `IncidentBadge` (classification + severity), service name, timestamp formatted as local time, confidence score `%`
    - Highlight selected row with a distinct background
    - Show empty state ("No incidents detected — upload a log file to begin") when list is empty
    - _Requirements: Incident List_

- [x] 20. `RCACard` and `BusinessImpactCard` components
  - [x] 20.1 Implement `RCACard` component
    - Create `sentinel-ai/components/dashboard/RCACard.tsx`
    - Accept `spikeId: string | null` prop; fetch `RCAReport` via `api.rca(spikeId)` when prop changes (use `useEffect` + local state)
    - Display `root_cause_summary`, `correlated_anomalies` as a bullet list, `confidence_score` as a ShadCN `Progress` bar (0–100)
    - Show ShadCN `Skeleton` (three lines) while loading; show inline error + "Retry" button on failure
    - _Requirements: RCA display_

  - [x] 20.2 Implement `BusinessImpactCard` component
    - Create `sentinel-ai/components/dashboard/BusinessImpactCard.tsx`
    - Accept `spikeId: string | null`; fetch `BusinessImpactReport` via `api.impact(spikeId)` on prop change
    - Display `users_affected_pct` as `"XX.XX%"`, `estimated_downtime_minutes` via `formatDuration()`, `revenue_loss_pkr` via `formatPKR()`
    - Show `notes` field when non-empty in a muted paragraph
    - Show `Skeleton` while loading
    - _Requirements: Business Impact display_

- [x] 21. `RemediationPanel` component
  - [x] 21.1 Implement three-tab remediation display
    - Create `sentinel-ai/components/dashboard/RemediationPanel.tsx`
    - Accept `spikeId: string | null`; fetch `RemediationPlan` via `api.fix(spikeId)` on prop change
    - Three-tab layout using ShadCN `Tabs`: "Immediate", "Short-term", "Long-term"
    - Each tab renders its action list as a numbered `<ol>` with `<li>` items
    - `POSITIVE_SPIKE` immediate actions tab shows "No immediate actions required — this is a positive traffic event" when `immediate_actions` is empty
    - Show `Skeleton` while loading
    - _Requirements: Remediation display_

- [x] 22. `TimelineChart` component
  - [x] 22.1 Implement Recharts timeline with spike window highlight
    - Create `sentinel-ai/components/dashboard/TimelineChart.tsx`
    - Accept `serviceName: string | null` and `spike: ClassifiedSpike | null` props
    - Derive chart data from `store.logEntries` (passed as `entries: LogEntry[]` prop) filtered to `serviceName`; map to `{ time, request_count, error_rate_scaled, latency_ms }` where `error_rate_scaled = error_rate * 1000` for visual scaling
    - Use Recharts `ResponsiveContainer > LineChart` with three `Line` series: `request_count` (blue `#3b82f6`), `error_rate_scaled` (red `#ef4444`), `latency_ms` (amber `#f59e0b`)
    - Highlight the spike window (±5 min around `spike.timestamp`) via Recharts `ReferenceArea` with fill colour based on classification (`NEGATIVE` → `rgba(239,68,68,0.1)`, `POSITIVE` → `rgba(34,197,94,0.1)`, `SUSPICIOUS` → `rgba(234,179,8,0.1)`)
    - X-axis: formatted timestamp (HH:mm); Y-axis: auto-scaled; Recharts `Tooltip` and `Legend`
    - _Requirements: Timeline visualisation_

- [x] 23. `AlertHistoryPanel` component and SSE subscription
  - [x] 23.1 Implement alert history with live SSE subscription
    - Create `sentinel-ai/components/dashboard/AlertHistoryPanel.tsx` (client component)
    - Use `useEffect` on mount to open `new EventSource("/api/alerts/stream")`; on each `message` event, parse JSON and append to local `alerts: Alert[]` state; close `EventSource` on unmount
    - Render a horizontally scrollable flex row of alert cards
    - Each card: Lucide icon (`Mail` for email, `MessageSquare` for WhatsApp, `Bell` for browser), severity `IncidentBadge`, service name, `dispatched_at` formatted time, status chip (`"sent"` → green `bg-green-100`, `"failed"` → red `bg-red-100`)
    - Show empty state ("No alerts dispatched yet") when list is empty
    - _Requirements: Alert history display; Real-time browser alert; Property 14_

- [x] 24. `ChatPanel` component and `useChat` hook
  - [x] 24.1 Implement chat copilot with conversation history
    - Create `sentinel-ai/hooks/useChat.ts` managing:
      - `messages: { role: "user" | "assistant"; content: string }[]` state
      - `loading: boolean` state
      - `sendMessage(text: string, incidentId?: string | null): Promise<void>` — append user message, set loading, call `api.chat({ message: text, incident_id: incidentId })`, append assistant reply, unset loading; on error append a fallback error message
    - Create `sentinel-ai/components/dashboard/ChatPanel.tsx` (client component)
      - Scrollable message history (auto-scroll to bottom on new message via `useRef` + `useEffect`)
      - Text input + "Send" button (disabled while loading); submit on Enter key
      - Show ShadCN `Skeleton` (one line) as a pending reply placeholder while loading
      - Attach `selectedIncident?.spike_id` to all chat requests when an incident is selected (passed as `selectedIncidentId?: string | null` prop)
    - _Requirements: Chat Copilot_

- [x] 25. `useIncidents` hook
  - [x] 25.1 Implement incidents state management hook
    - Create `sentinel-ai/hooks/useIncidents.ts`
    - Manages `incidents: ClassifiedSpike[]` state and `logEntries: LogEntry[]` state (for `TimelineChart`)
    - Exposes `setIncidents(incidents: ClassifiedSpike[]): void` callback (called by `UploadControl.onComplete`)
    - Exposes `setLogEntries(entries: LogEntry[]): void` callback (called after successful upload)
    - Optionally: stores the full `UploadResponse` for display (parsed/skipped counts)
    - _Requirements: Frontend state management_

- [x] 26. Checkpoint — full frontend integration
  - Run `npx tsc --noEmit` and confirm zero TypeScript errors
  - Run `next build` and confirm zero build errors
  - Manually verify upload → analyse → detail pipeline renders on screen with `sample_logs.csv`
  - Verify `IncidentBadge` colours and `animate-pulse` on CRITICAL are correct
  - Verify SSE alerts appear in `AlertHistoryPanel` when a CRITICAL/SEV-1 incident is processed
  - Ask the user if any questions arise before proceeding to tests

- [x] 27. Unit tests for TypeScript service modules (Jest / Vitest)
  - [x] 27.1 Set up testing framework
    - Install Vitest (preferred for Next.js/Vite-adjacent projects) or configure Jest:
      `npm install --save-dev vitest @vitest/coverage-v8 @testing-library/react @testing-library/jest-dom jsdom`
    - Add `vitest.config.ts` at project root with `environment: "jsdom"` and path aliases matching `tsconfig.json`
    - Add `"test": "vitest run"` and `"test:watch": "vitest"` scripts to `package.json`
    - _Requirements: Testing framework_

  - [x] 27.2 Write unit tests for ingestion service
    - Create `sentinel-ai/__tests__/ingestion.test.ts`
    - Test CSV parsing: valid file → correct `parsedCount`; rows with invalid timestamps → correct `skippedCount`; `parsedCount + skippedCount == totalRows`
    - Test JSON parsing: JSON array and newline-delimited JSON both produce correct `LogEntry[]`
    - Test `coerceLogRecord`: missing optional fields get defaults (`0`, `0.0`, `0`, `{}`); negative `request_count` clamped to `0`; `error_rate > 1` clamped to `1`; missing timestamp returns `null`
    - Test upload rejection: empty content → error; > 10 MB → size-limit error
    - _Requirements: Properties 1, 2, 3_

  - [x] 27.3 Write unit tests for spike detector
    - Create `sentinel-ai/__tests__/spike-detector.test.ts`
    - Test `computeStats`: known series → assert correct mean and population stddev
    - Test `zScore`: known values → assert formula output; `stddev = 0` → returns `0`
    - Test threshold boundary: value at exactly threshold is NOT flagged; value at `threshold + 0.001` IS flagged
    - Test edge cases: < 3 entries → no spikes, warning in `warnings[]`; all-identical values → no spike
    - Test multi-metric merge: two metrics spiking in same 5-min window → single `Spike` with highest-Z metric
    - _Requirements: Properties 4, 5_

  - [x] 27.4 Write unit tests for spike classifier
    - Create `sentinel-ai/__tests__/spike-classifier.test.ts`
    - Test all three classification branches with controlled per-metric Z-score inputs
    - Test priority: `NEGATIVE` wins when `error_rate_z > 2.0` alongside high `request_count_z`; `SUSPICIOUS` wins over `POSITIVE`
    - Test `computeConfidence`: verify output matches manual weighted formula for known inputs; output always in [0, 100]
    - Test `detectBotPattern`: consecutive-bucket ratio > 2.0 → returns `true`; ratio < 2.0 → returns `false`
    - _Requirements: Properties 6, 7_

  - [x] 27.5 Write unit tests for impact calculator and alert dispatcher
    - Create `sentinel-ai/__tests__/impact-calculator.test.ts`
      - `NEGATIVE_SPIKE`: verify `users_affected_pct` formula, minimum downtime = 1, revenue formula
      - `POSITIVE_SPIKE` and `SUSPICIOUS_SPIKE`: all three impact fields are `0`
    - Create `sentinel-ai/__tests__/alert-dispatcher.test.ts`
      - Test `assignSeverity` for all four `(classification, confidence)` combinations from the lookup table
      - Test failure isolation: mock `sendWhatsApp` to throw; assert `sendEmail` and `sendBrowser` still called; assert failed alert recorded with `status: "failed"`
      - Test suppression: `POSITIVE_SPIKE` and `SUSPICIOUS_SPIKE` → `dispatch()` returns empty array (no alerts for SEV-3/SEV-2)
    - _Requirements: Properties 10, 11, 13, 14_

- [x] 28. Property-based tests (fast-check)
  - [x] 28.1 Install fast-check and set up property test file
    - `npm install --save-dev fast-check`
    - Create `sentinel-ai/__tests__/properties.test.ts` importing `fc` from `fast-check` and the relevant service functions
    - _Requirements: Property-based testing_

  - [x] 28.2 Write property test for Property 1 — Log File Parse Round-Trip
    - Use `fc.array(fc.record({ timestamp: fc.date().map(d => d.toISOString()), service_name: fc.string(), request_count: fc.nat(), error_rate: fc.float({ min: 0, max: 1 }), latency_ms: fc.nat() }), { minLength: 1 })` to generate valid CSV rows
    - Serialise to CSV bytes; call `parseCSV` + `coerceLogRecord`; assert `parsedCount === N` and all entries present
    - **Property 1: Log File Parse Round-Trip**
    - **Validates: Requirements 1.2, 1.3, 1.9**

  - [ ]* 28.3 Write property test for Property 2 — Log Record Field Completeness and Defaults
    - Generate raw objects with arbitrary subsets of optional fields using `fc.record` with optional keys
    - Assert all fields present in coerced `LogEntry`; assert defaults substituted for missing; assert present fields preserved
    - **Property 2: Log Record Field Completeness and Defaults**
    - **Validates: Requirements 2.1, 2.2**

  - [ ]* 28.4 Write property test for Property 3 — Parse Count Invariant
    - Generate mixed valid/invalid CSV rows; assert `parsedCount + skippedCount === totalRows`
    - **Property 3: Parse Count Invariant**
    - **Validates: Requirements 2.5, 2.3**

  - [ ]* 28.5 Write property test for Property 4 — Z-Score Detection Correctness
    - Generate arbitrary numeric series (≥ 3 points, non-degenerate); assert each flagged point satisfies `z > threshold` and Z-score formula holds
    - **Property 4: Z-Score Detection Correctness**
    - **Validates: Requirements 3.2, 3.3, 3.4**

  - [ ]* 28.6 Write property test for Property 5 — Spike Object Field Completeness
    - For any detected spike, assert all seven required fields present; assert `z_score = (spike_value - baseline_mean) / baseline_stddev`
    - **Property 5: Spike Object Field Completeness**
    - **Validates: Requirements 3.6**

  - [ ]* 28.7 Write property test for Property 6 — Spike Classification Rules and Priority
    - Generate arbitrary `(request_count_z, error_rate_z, latency_ms_z)` triples via `fc.tuple(fc.float(), fc.float(), fc.float())`; assert classification matches priority-ordered rules
    - **Property 6: Spike Classification Rules and Priority**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

  - [ ]* 28.8 Write property test for Property 7 — Classification Output Completeness
    - For any classified spike, assert `confidence_score ∈ [0, 100]` and `classification_reason.length > 0`
    - **Property 7: Classification Output Completeness**
    - **Validates: Requirements 4.6, 4.7**

  - [ ]* 28.9 Write property test for Property 10 — Business Impact Formula Correctness
    - Generate `NEGATIVE_SPIKE` with arbitrary `error_rate ∈ [0,1]`; assert `users_affected_pct === Math.round(error_rate * 100 * 100) / 100`, `estimated_downtime_minutes >= 1`, `revenue_loss_pkr === estimated_downtime_minutes * REVENUE_PER_MINUTE_PKR`
    - **Property 10: Business Impact Formula Correctness**
    - **Validates: Requirements 6.2, 6.3, 6.4**

  - [ ]* 28.10 Write property test for Property 11 — Zero Impact for Non-Negative Spikes
    - Generate `POSITIVE_SPIKE` and `SUSPICIOUS_SPIKE` inputs; assert all three impact fields are `0`
    - **Property 11: Zero Impact for Non-Negative Spikes**
    - **Validates: Requirements 6.5**

  - [ ]* 28.11 Write property test for Property 12 — Remediation Plan Structure and Classification Appropriateness
    - For each classification type, assert three action sections always present; assert `POSITIVE_SPIKE.immediate_actions` is always empty; assert `NEGATIVE_SPIKE.immediate_actions` contains rollback/restart/block keyword
    - **Property 12: Remediation Plan Structure and Classification Appropriateness**
    - **Validates: Requirements 7.3, 7.4, 7.5, 7.6**

  - [ ]* 28.12 Write property test for Property 13 — Severity Assignment Determinism
    - Exhaustively enumerate all classification × confidence ranges; assert `assignSeverity` output is deterministic and matches the lookup table exactly
    - **Property 13: Severity Assignment Determinism**
    - **Validates: Requirements 8.1**

  - [ ]* 28.13 Write property test for Property 14 — Alert Dispatch Completeness and Failure Isolation
    - Generate N-channel dispatch scenarios with random failure masks (mock channel functions to randomly throw); assert N alerts written, k `"failed"`, N−k `"sent"`, no channel failure blocks others
    - **Property 14: Alert Dispatch Completeness and Failure Isolation**
    - **Validates: Requirements 8.2, 8.6, 8.7, 8.8**

- [x] 29. Integration test — full pipeline on sample_logs.csv
  - [x] 29.1 Write end-to-end pipeline integration test
    - Create `sentinel-ai/__tests__/pipeline.test.ts`
    - Read `public/sample_logs.csv` from the filesystem using `fs.readFileSync`
    - Call `parseUpload()` → `store.reset()` → write entries; assert `parsedCount >= 50`
    - Call `detect(store.logEntries)` → `classify()` for each spike
    - Assert: at least one `ClassifiedSpike` with `classification === "NEGATIVE_SPIKE"` and `service_name === "auth-service"`
    - Assert: at least one `ClassifiedSpike` with `classification === "POSITIVE_SPIKE"` and `service_name === "payment-service"`
    - Call `calculate(negativeSpike.spike_id)`; assert `revenue_loss_pkr > 0` and `estimated_downtime_minutes >= 1`
    - Call `fallbackReport(negativeSpike.spike_id)` (skip Gemini in CI); assert `root_cause_summary.length > 0`
    - Call `fallbackPlan(negativeSpike)` (skip Gemini in CI); assert `immediate_actions.length > 0`
    - _Requirements: Full pipeline; Integration validation_

- [x] 30. Frontend component tests
  - [x] 30.1 Implement frontend component tests
    - Create `sentinel-ai/__tests__/IncidentList.test.tsx`
      - Render with mock incidents; assert `POSITIVE_SPIKE` row has `bg-green-100`; `NEGATIVE_SPIKE` has `bg-red-100`; `CRITICAL` badge has `animate-pulse`
    - Create `sentinel-ai/__tests__/UploadControl.test.tsx`
      - Mock `api.uploadLogs` to return a 400 `ApiError`; assert ShadCN toast error is shown
      - Mock successful upload pipeline; assert `onComplete` called with incidents array
    - Create `sentinel-ai/__tests__/ChatPanel.test.tsx`
      - Send a message; mock `api.chat` to return a reply; assert reply appended to message history; assert loading indicator shown during pending request
    - Use `@testing-library/react` and Vitest
    - _Requirements: Frontend tests_

- [ ] 31. Final checkpoint — full system validation
  - Run `npx vitest run` and confirm all unit and integration tests pass
  - Run `npx tsc --noEmit` and confirm zero TypeScript errors
  - Run `npx next build` and confirm zero build errors
  - Manually walk through the demo checklist:
    1. `npm run dev` — app starts on `localhost:3000`
    2. Upload `public/sample_logs.csv` via the dashboard
    3. Verify ≥ 1 NEGATIVE_SPIKE (`auth-service`) and ≥ 1 POSITIVE_SPIKE (`payment-service`) appear in incident list
    4. Select NEGATIVE_SPIKE — verify RCA card, impact card, remediation panel all populate
    5. Verify CRITICAL/SEV-1 alert appears in `AlertHistoryPanel`
    6. Ask chat: "What caused the auth-service incident?" — verify contextual AI response
    7. Confirm total wall-clock time ≤ 60 seconds
  - Ask the user if any questions or corrections arise

---

## Notes

- Tasks marked with `*` are optional property-based tests — skip for fastest demo path; the unit tests in task 27 provide sufficient coverage
- The Node.js module singleton in `lib/store.ts` persists across route handler invocations in the same process (works correctly in both `next dev` and `next start`); this does NOT work in serverless/edge runtimes — keep `runtime` as the default Node.js
- No CORS configuration needed — all API calls are same-origin (relative URLs)
- No `NEXT_PUBLIC_API_URL` env var needed — all fetch calls in `lib/api.ts` use relative paths
- The `@google/generative-ai` package runs server-side only (inside route handlers and `lib/services/`); never import it in client components
- The `alertEmitter` exported from `lib/services/alert-dispatcher.ts` is a shared module singleton; the SSE route handler registers a listener on mount and cleans it up on stream cancel
- ShadCN components (`Card`, `Badge`, `Button`, `Tabs`, `Progress`, `Skeleton`, `Toaster`) must be installed individually via `npx shadcn-ui@latest add <component>` before first use
- `public/sample_logs.csv` is the single source of truth for demo data and integration tests

---

## Multi-Agent System Tasks

- [x] A. Multi-Agent Models
  - [x] A.1 Implement CorrelationReport, ThreatIntelReport, OrchestrationResult, AgentContext models
    - Create `backend/models/correlation.py`: `CorrelationReport(correlation_id, spike_ids, pattern, dependency_chain, confidence)`
    - Create `backend/models/threat_intel.py`: `ThreatIntelReport(threat_id, spike_id, attack_type, threat_confidence, countermeasures, indicators)`
    - Create `backend/models/orchestration.py`: `OrchestrationResult(spike_id, rca, impact, remediation, correlation, threat_intel, summary, agent_trace, total_duration_ms)`
    - Create `backend/agents/__init__.py` and `backend/agents/context.py`: `AgentTraceEntry(agent_name, started_at, completed_at, status, output_summary)` and `AgentContext` as specified in design
    - Add TypeScript mirrors in `frontend/lib/types.ts`: `CorrelationReport`, `ThreatIntelReport`, `OrchestrationResult`, `AgentTraceEntry`
    - _Requirements: AI Orchestration Layer > AgentContext Model; New Data Models_

- [x] B. Specialized Sub-Agents
  - [x] B.1 Implement RCAAgent with chain-of-thought prompting
    - Create `backend/agents/rca_agent.py`
    - Wrap `RCAEngine`; prepend "think step by step" to Gemini prompt before JSON response
    - Write to `context.rca_result`; append `AgentTraceEntry(status="success"|"fallback")`
    - _Requirements: AI Orchestration Layer > RCAAgent_

  - [x] B.2 Implement ImpactAgent
    - Create `backend/agents/impact_agent.py`
    - Wrap `ImpactCalculator`; read `context.rca_result` to optionally extend downtime estimate
    - Write to `context.impact_result`; append `AgentTraceEntry`
    - _Requirements: AI Orchestration Layer > ImpactAgent_

  - [x] B.3 Implement RemediationAgent
    - Create `backend/agents/remediation_agent.py`
    - Wrap `RemediationAdvisor`; pass both RCA + Impact context into prompt
    - Write to `context.remediation_result`; append `AgentTraceEntry`
    - _Requirements: AI Orchestration Layer > RemediationAgent_

  - [x] B.4 Implement CorrelationAgent
    - Create `backend/agents/correlation_agent.py`
    - Read `context.all_incidents`; build cross-incident correlation prompt (use exact template from design)
    - Call Gemini; parse into `CorrelationReport`; fallback: `pattern="no_correlation"`, `dependency_chain=[]`, `confidence=0`
    - Write to `context.correlation_result`; append `AgentTraceEntry`
    - Must be safe for concurrent execution with ImpactAgent — no shared mutable state
    - _Requirements: AI Orchestration Layer > CorrelationAgent; Property 20_

  - [x] B.5 Implement ThreatIntelAgent
    - Create `backend/agents/threat_intel_agent.py`
    - For non-SUSPICIOUS spikes: return context unchanged; append trace entry with `output_summary="skipped"`
    - For SUSPICIOUS_SPIKE: build attack classification prompt (use exact ThreatIntelAgent template from design); call Gemini; parse into `ThreatIntelReport`
    - Fallback: `attack_type="unknown"`, `threat_confidence=0`, `countermeasures=[]`, `indicators=[]`
    - Write to `context.threat_intel_result`; append `AgentTraceEntry`
    - _Requirements: AI Orchestration Layer > ThreatIntelAgent_

  - [x] B.6 Implement SummaryAgent
    - Create `backend/agents/summary_agent.py`
    - Read all prior context fields; build synthesis prompt (use exact SummaryAgent template from design)
    - Call Gemini for plain-text executive summary ≤ 300 words (no JSON enforcement — plain text response)
    - Fallback: generate rule-based summary string from context fields
    - Write to `context.summary`; append `AgentTraceEntry`
    - _Requirements: AI Orchestration Layer > SummaryAgent_

- [x] C. OrchestratorAgent
  - [x] C.1 Implement OrchestratorAgent
    - Create `backend/agents/orchestrator.py`
    - Implement `async orchestrate(spike_id: str) -> OrchestrationResult`
    - Step 1 (sequential): `RCAAgent.run(context)`
    - Step 2 (concurrent): `asyncio.gather(ImpactAgent.run(context), CorrelationAgent.run(context))` — merge write-backs onto shared context correctly
    - Step 3 (sequential): `RemediationAgent.run(context)`
    - Step 4 (conditional): `ThreatIntelAgent.run(context)` — only if SUSPICIOUS_SPIKE
    - Step 5 (sequential): `SummaryAgent.run(context)`
    - Step 6 (conditional): `AlertDispatcher.dispatch(spike)` — only if SEV-1/CRITICAL
    - Record `total_duration_ms`; return `OrchestrationResult`
    - _Requirements: AI Orchestration Layer > OrchestratorAgent; Properties 18, 19, 20_

- [x] D. Orchestrate Router and Frontend Integration
  - [x] D.1 Implement POST /orchestrate router
    - Create `backend/routers/orchestrate.py`; accept `{spike_id: str}`; delegate to `OrchestratorAgent.orchestrate()`
    - Return `OrchestrationResult`; 404 if spike not found
    - Register router in `backend/main.py` under `/api/v1` prefix
    - Add `orchestrate(spikeId: string): Promise<OrchestrationResult>` to `frontend/lib/api.ts`
    - _Requirements: API Endpoints > POST /orchestrate; Property 17_

  - [x] D.2 Implement AgentTracePanel frontend component
    - Create `frontend/components/dashboard/AgentTracePanel.tsx`
    - Vertical CI-pipeline-style timeline showing `AgentTraceEntry[]`
    - Each row: agent name, status chip (success=green/fallback=yellow/error=red), duration in ms, output_summary
    - ThreatIntelAgent row highlighted amber for SUSPICIOUS_SPIKE; muted "skipped" for others
    - Show `Skeleton` while orchestration is in progress
    - Update `frontend/app/page.tsx` to call `api.orchestrate(spikeId)` when incident is selected and display `AgentTracePanel`
    - _Requirements: Frontend > AgentTracePanel_

- [x] E. Multi-Agent Unit Tests
  - [x] E.1 Write unit tests for agents and orchestrator
    - Create `backend/tests/test_agents.py`
    - Test `AgentContext` field isolation: mock two agents writing to different fields; assert no cross-contamination
    - Test `OrchestratorAgent` step ordering: mock all 6 agents; assert called in correct dependency order (RCA → Impact+Correlation → Remediation → ThreatIntel → Summary)
    - Test concurrent safety: mock ImpactAgent and CorrelationAgent; assert both `impact_result` and `correlation_result` populated after `asyncio.gather`
    - Test ThreatIntelAgent skip: for POSITIVE_SPIKE/NEGATIVE_SPIKE, assert `threat_intel_result` is None and trace entry has `output_summary="skipped"`
    - Test fallback propagation: mock Gemini to raise; assert all agents return fallback values and `agent_trace` shows `status="fallback"`
    - **Property 18: Orchestration Pipeline Completeness**
    - **Property 19: Agent Context Propagation**
    - **Property 20: Concurrent Agent Safety**

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1", "4.1"] },
    { "id": 3, "tasks": ["4.2", "15.1"] },
    { "id": 4, "tasks": ["5.1", "6.1", "7.1"] },
    { "id": 5, "tasks": ["8.1", "9.1", "10.1", "11.1", "12.1"] },
    { "id": 6, "tasks": ["13.1", "13.2", "13.3", "13.4", "13.5", "13.6", "13.7", "13.8"] },
    { "id": 7, "tasks": ["14.1"] },
    { "id": 8, "tasks": ["17.1", "17.2", "18.1"] },
    { "id": 9, "tasks": ["19.1", "19.2", "20.1", "20.2", "21.1", "22.1", "23.1", "24.1", "25.1"] },
    { "id": 10, "tasks": ["27.1"] },
    { "id": 11, "tasks": ["27.2", "27.3", "27.4", "27.5"] },
    { "id": 12, "tasks": ["28.1"] },
    { "id": 13, "tasks": ["28.2", "28.3", "28.4", "28.5", "28.6", "28.7", "28.8", "28.9", "28.10", "28.11", "28.12", "28.13", "29.1"] },
    { "id": 14, "tasks": ["30.1"] },
    { "id": 15, "tasks": ["A.1"] },
    { "id": 16, "tasks": ["B.1", "B.2", "B.3", "B.4", "B.5", "B.6"] },
    { "id": 17, "tasks": ["C.1"] },
    { "id": 18, "tasks": ["D.1"] },
    { "id": 19, "tasks": ["D.2", "E.1"] }
  ]
}
```
