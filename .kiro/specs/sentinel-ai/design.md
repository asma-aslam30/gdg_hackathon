# Design Document — SentinelAI

## Overview

SentinelAI is a hackathon MVP that ingests raw log files, detects statistical anomalies, classifies them into three spike categories, drives AI-powered root cause analysis and remediation via Google Gemini, estimates business impact, dispatches mock alerts, and surfaces everything through a real-time Next.js dashboard with an embedded chat copilot.

The system is deliberately thin on infrastructure — there is no database, no message broker, no container orchestration, and no separate backend process. All API logic runs as Next.js App Router Route Handlers; all runtime state lives in a Node.js in-memory store singleton for the duration of the server session. This keeps the demo setup to a single `npm run dev` command, ensuring the full pipeline completes within the required 60-second demo window.

### Goals

- End-to-end pipeline: upload → detect → classify → RCA → impact → fix → alert → chat
- AI-first: every analytical output is driven by Google Gemini with graceful rule-based fallback
- Demo-ready: sample data embedded, one-click trigger, visible results on a single dashboard
- Maintainable: clear module boundaries, TypeScript interfaces throughout, pure Next.js full-stack

### Non-Goals (MVP Scope)

- Persistent storage (database, file system writes beyond logs)
- Real email / WhatsApp delivery
- Multi-user authentication
- Horizontal scaling or container deployment
- Separate backend process (Python, FastAPI, uvicorn)

---

## Architecture

### High-Level Component Diagram

```mermaid
graph TB
    subgraph App ["Next.js 14 Full-Stack App (single process — sentinel-ai/)"]
        subgraph UI ["UI Layer (React Client Components)"]
            UI_Upload["UploadControl"]
            UI_IncidentList["IncidentList"]
            UI_RCA["RCACard"]
            UI_Impact["BusinessImpactCard"]
            UI_Remediation["RemediationPanel"]
            UI_Timeline["TimelineChart"]
            UI_Alerts["AlertHistoryPanel"]
            UI_Chat["ChatPanel"]
        end

        subgraph Routes ["API Route Handlers (app/api/)"]
            EP_Upload["POST /api/upload-logs"]
            EP_Analyze["POST /api/analyze"]
            EP_RCA["POST /api/rca"]
            EP_Impact["POST /api/impact"]
            EP_Fix["POST /api/fix"]
            EP_Chat["POST /api/chat"]
            EP_Health["GET /api/health"]
            EP_SSE["GET /api/alerts/stream"]
        end

        subgraph Services ["Service Layer (lib/services/)"]
            LIS["ingestion.ts"]
            SD["spike-detector.ts"]
            SC["spike-classifier.ts"]
            RCA["rca-engine.ts"]
            IC["impact-calculator.ts"]
            RA["remediation-advisor.ts"]
            AD["alert-dispatcher.ts"]
            CC["chat-copilot.ts"]
            GC["gemini-client.ts"]
            Store["lib/store.ts (singleton)"]
        end
    end

    subgraph External ["External / Mock"]
        Gemini["Google Gemini API"]
        MockEmail["Mock Email (console.log)"]
        MockWA["Mock WhatsApp Webhook"]
        BrowserNotif["Browser SSE"]
    end

    UI_Upload -->|multipart POST| EP_Upload
    EP_Upload --> LIS --> Store
    UI_IncidentList -->|POST analyze| EP_Analyze
    EP_Analyze --> SD --> SC --> Store
    UI_RCA -->|POST rca| EP_RCA
    EP_RCA --> RCA --> GC --> Gemini
    RCA --> Store
    UI_Impact -->|POST impact| EP_Impact
    EP_Impact --> IC --> Store
    UI_Remediation -->|POST fix| EP_Fix
    EP_Fix --> RA --> GC
    RA --> Store
    SC -->|SEV-1/CRITICAL| AD
    AD --> MockEmail
    AD --> MockWA
    AD --> BrowserNotif
    AD --> Store
    UI_Chat -->|POST chat| EP_Chat
    EP_Chat --> CC --> GC
    UI_Alerts -->|GET SSE| EP_SSE
    EP_SSE --> AD
```

### Data Flow — Full Pipeline

```mermaid
sequenceDiagram
    participant Browser
    participant Routes as Next.js Route Handlers (app/api/)
    participant Services as lib/services/
    participant Store as lib/store.ts (singleton)
    participant Gemini

    Browser->>Routes: POST /api/upload-logs (multipart)
    Routes->>Services: parseUpload(file)
    Services->>Store: store.reset(); write LogEntry[]
    Routes-->>Browser: {parsed_count, skipped_count, request_id}

    Browser->>Routes: POST /api/analyze
    Routes->>Services: detect(logEntries) → classify(spikes)
    Services->>Store: write ClassifiedSpike[]
    Routes-->>Browser: {incidents: [...], warnings, request_id}

    Browser->>Routes: POST /api/rca {spike_id}
    Routes->>Services: rca-engine.analyze(spike_id)
    Services->>Store: read Spike + LogEntry context
    Services->>Gemini: Structured RCA prompt (responseMimeType: application/json)
    Gemini-->>Services: RCA JSON
    Services->>Store: write RCAReport
    Routes-->>Browser: RCAReport

    Browser->>Routes: POST /api/impact {spike_id}
    Routes->>Services: impact-calculator.calculate(spike_id)
    Services->>Store: read Spike; write BusinessImpactReport
    Routes-->>Browser: BusinessImpactReport

    Browser->>Routes: POST /api/fix {spike_id}
    Routes->>Services: remediation-advisor.advise(spike_id)
    Services->>Store: read Spike + RCA + Impact
    Services->>Gemini: Structured remediation prompt
    Gemini-->>Services: Remediation JSON
    Services->>Store: write RemediationPlan
    Routes-->>Browser: RemediationPlan

    Browser->>Routes: GET /api/alerts/stream (SSE)
    Routes-->>Browser: text/event-stream (ReadableStream)
    Note over Routes,Browser: alertEmitter events pushed as SSE frames
```

---

## Components and Interfaces

### Module Structure

```
sentinel-ai/
├── app/
│   ├── layout.tsx                    # Root layout (fonts, global CSS, Toaster)
│   ├── page.tsx                      # Dashboard page (single-page, client component)
│   └── api/
│       ├── upload-logs/route.ts      # POST /api/upload-logs
│       ├── analyze/route.ts          # POST /api/analyze
│       ├── rca/route.ts              # POST /api/rca
│       ├── impact/route.ts           # POST /api/impact
│       ├── fix/route.ts              # POST /api/fix
│       ├── chat/route.ts             # POST /api/chat
│       ├── health/route.ts           # GET /api/health
│       └── alerts/
│           └── stream/route.ts       # GET /api/alerts/stream (SSE)
├── components/
│   ├── dashboard/
│   │   ├── UploadControl.tsx         # File picker + pipeline trigger
│   │   ├── IncidentList.tsx          # Sorted incident list with selection
│   │   ├── IncidentBadge.tsx         # Classification + severity colour chip
│   │   ├── RCACard.tsx               # Root cause analysis display
│   │   ├── BusinessImpactCard.tsx    # Impact metrics display
│   │   ├── RemediationPanel.tsx      # Three-tab action plan
│   │   ├── TimelineChart.tsx         # Recharts line chart with spike highlight
│   │   ├── AlertHistoryPanel.tsx     # SSE-subscribed alert history
│   │   └── ChatPanel.tsx             # Chat copilot UI
│   └── ui/                           # ShadCN primitives (Card, Badge, Button, etc.)
├── lib/
│   ├── types.ts                      # All TypeScript interfaces and union types
│   ├── store.ts                      # In-memory store singleton (global object pattern)
│   ├── utils.ts                      # cn(), formatPKR(), formatDuration(), newId()
│   ├── api.ts                        # Typed client-side fetch wrappers (relative URLs)
│   └── services/
│       ├── ingestion.ts              # CSV/JSON/plaintext parsers + coerceLogRecord
│       ├── spike-detector.ts         # Z-score detection, multi-metric merge
│       ├── spike-classifier.ts       # Priority-rule classifier + bot pattern detection
│       ├── rca-engine.ts             # Gemini RCA prompt + fallback
│       ├── impact-calculator.ts      # Users affected, downtime, revenue loss
│       ├── remediation-advisor.ts    # Gemini remediation prompt + classification fallbacks
│       ├── alert-dispatcher.ts       # Severity assignment, mock channels, alertEmitter
│       ├── chat-copilot.ts           # Context builder + Gemini chat
│       └── gemini-client.ts          # @google/generative-ai wrapper (generateJSON)
├── hooks/
│   ├── useIncidents.ts               # Incidents + logEntries state management
│   └── useChat.ts                    # Chat message history + sendMessage
└── public/
    └── sample_logs.csv               # ≥50 rows, 3 services, guaranteed spike coverage
```

### Key Service Interfaces

```python
# services/ingestion.py
class LogIngestionService:
    def parse_upload(self, file: UploadFile) -> UploadResponse
    def _parse_csv(self, content: bytes) -> list[LogEntry]
    def _parse_json(self, content: bytes) -> list[LogEntry]
    def _parse_plaintext(self, content: bytes) -> list[LogEntry]
    def _coerce_log_record(self, raw: dict) -> LogEntry | None

# services/spike_detector.py
class SpikeDetector:
    def detect(self, entries: list[LogEntry], z_threshold: float = 2.0) -> list[Spike]
    def _compute_stats(self, values: list[float]) -> tuple[float, float]  # mean, stddev
    def _z_score(self, value: float, mean: float, stddev: float) -> float

# services/spike_classifier.py
class SpikeClassifier:
    def classify(self, spike: Spike, all_spikes: list[Spike]) -> ClassifiedSpike
    def _detect_bot_pattern(self, entries: list[LogEntry], spike: Spike) -> bool
    def _compute_confidence(self, spike: Spike) -> int

# services/rca_engine.py
class RCAEngine:
    def analyze(self, spike_id: str) -> RCAReport
    def _build_prompt(self, spike: ClassifiedSpike, context_entries: list[LogEntry]) -> str
    def _parse_gemini_response(self, raw: str) -> RCAReport
    def _fallback_report(self) -> RCAReport

# services/impact_calculator.py
class ImpactCalculator:
    def calculate(self, spike_id: str) -> BusinessImpactReport
    def _compute_users_affected(self, spike: ClassifiedSpike) -> float
    def _compute_downtime(self, entries: list[LogEntry], spike: ClassifiedSpike) -> int
    def _compute_revenue_loss(self, downtime_minutes: int) -> float

# services/remediation_advisor.py
class RemediationAdvisor:
    def advise(self, spike_id: str) -> RemediationPlan
    def _build_prompt(self, spike: ClassifiedSpike, rca: RCAReport, impact: BusinessImpactReport) -> str
    def _fallback_plan(self, spike: ClassifiedSpike) -> RemediationPlan

# services/alert_dispatcher.py
class AlertDispatcher:
    def dispatch(self, incident: ClassifiedSpike) -> list[Alert]
    def _assign_severity(self, spike: ClassifiedSpike) -> SeverityLevel
    def _send_email(self, alert: Alert) -> AlertStatus
    def _send_whatsapp(self, alert: Alert) -> AlertStatus
    def _send_browser(self, alert: Alert) -> AlertStatus

# services/chat_copilot.py
class ChatCopilot:
    def chat(self, message: str, incident_id: str | None) -> ChatResponse
    def _build_context(self, incident_id: str | None) -> str
    def _build_prompt(self, message: str, context: str) -> str
```

---

## AI Orchestration Layer — Multi-Agent System

The Orchestration Layer sits between the FastAPI routers and the individual AI services. Rather than each router calling services directly, the `OrchestratorAgent` receives a `ClassifiedSpike`, builds a shared `AgentContext`, and coordinates all specialized sub-agents in dependency order — exposing the full pipeline as a single `POST /orchestrate` call.

### Architecture Position

```
FastAPI Router (POST /orchestrate)
        │
        ▼
OrchestratorAgent
        │
        ├── Step 1: RCAAgent ──────────────────────────── writes context.rca_result
        │
        ├── Step 2 (concurrent):
        │     ├── ImpactAgent ─────────────────────────── writes context.impact_result
        │     └── CorrelationAgent ────────────────────── writes context.correlation_result
        │
        ├── Step 3: RemediationAgent ──────────────────── writes context.remediation_result
        │
        ├── Step 4: ThreatIntelAgent (SUSPICIOUS only) ── writes context.threat_intel_result
        │
        ├── Step 5: SummaryAgent ──────────────────────── writes context.summary
        │
        └── Step 6: AlertDispatcher (SEV-1/CRITICAL only)
```

### AgentContext Model (`backend/agents/context.py`)

The `AgentContext` is the shared state container passed between all agents. Each agent reads from it and writes to its own dedicated output field. Fields written by earlier agents are available to later agents but are never mutated by them.

```python
from pydantic import BaseModel
from datetime import datetime
from typing import Literal

class AgentTraceEntry(BaseModel):
    agent_name: str
    started_at: datetime
    completed_at: datetime
    status: Literal["success", "fallback", "error"]
    output_summary: str  # one-line description of what the agent produced

class AgentContext(BaseModel):
    spike: ClassifiedSpike
    log_entries: list[LogEntry]
    all_incidents: list[ClassifiedSpike]   # for cross-correlation by CorrelationAgent
    rca_result: RCAReport | None = None
    impact_result: BusinessImpactReport | None = None
    remediation_result: RemediationPlan | None = None
    correlation_result: CorrelationReport | None = None
    threat_intel_result: ThreatIntelReport | None = None
    summary: str | None = None
    agent_trace: list[AgentTraceEntry] = []  # execution log for dashboard
```

**Immutability contract:** each agent writes only to its own dedicated field. No agent may overwrite a field written by a previous agent. The orchestrator assembles `agent_trace` entries after each agent completes.

### New Data Models

```python
# models/correlation.py
class CorrelationReport(BaseModel):
    correlation_id: str
    spike_ids: list[str]        # IDs of correlated incidents
    pattern: str                # human-readable description of detected pattern
    dependency_chain: list[str] # ordered list of affected services
    confidence: int             # 0–100

# models/threat_intel.py
class ThreatIntelReport(BaseModel):
    threat_id: str
    spike_id: str
    attack_type: str            # e.g. "DDoS", "credential_stuffing", "scraping"
    threat_confidence: int      # 0–100
    countermeasures: list[str]  # recommended defensive actions
    indicators: list[str]       # observed indicators of compromise

# models/orchestration.py
class OrchestrationResult(BaseModel):
    spike_id: str
    rca: RCAReport | None
    impact: BusinessImpactReport | None
    remediation: RemediationPlan | None
    correlation: CorrelationReport | None
    threat_intel: ThreatIntelReport | None
    summary: str | None
    agent_trace: list[AgentTraceEntry]
    total_duration_ms: int
```

### Specialized Sub-Agents

Each agent is an independent class with a single `async run(context: AgentContext) -> AgentResult` method. Agents are stateless — all state flows through `AgentContext`.

#### `RCAAgent` (`backend/agents/rca_agent.py`)

Wraps `RCAEngine`. Adds chain-of-thought prompting: before requesting a structured JSON response, the prompt asks Gemini to "think step by step" through the anomaly signals, then produce the final JSON. Writes findings to `context.rca_result`.

```python
class RCAAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        # Delegates to RCAEngine with enhanced CoT prompt
        # On success: context.rca_result = RCAReport(...)
        # On failure: context.rca_result = rca_engine._fallback_report()
        # Appends AgentTraceEntry to context.agent_trace
        ...
```

#### `ImpactAgent` (`backend/agents/impact_agent.py`)

Wraps `ImpactCalculator`. Uses RCA findings already in `context.rca_result` to refine the impact estimate (e.g., if RCA identifies a database failure, the downtime estimate is extended). Writes to `context.impact_result`.

```python
class ImpactAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        # Reads context.rca_result for refinement hints
        # Delegates to ImpactCalculator
        # Writes context.impact_result = BusinessImpactReport(...)
        ...
```

#### `RemediationAgent` (`backend/agents/remediation_agent.py`)

Wraps `RemediationAdvisor`. Has access to both `context.rca_result` and `context.impact_result`, enabling richer remediation prompts that reference root cause and business severity. Writes to `context.remediation_result`.

```python
class RemediationAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        # Reads context.rca_result + context.impact_result
        # Delegates to RemediationAdvisor with enriched context
        # Writes context.remediation_result = RemediationPlan(...)
        ...
```

#### `CorrelationAgent` (`backend/agents/correlation_agent.py`)

New agent. Cross-correlates all incidents in `context.all_incidents` to detect cascading failure patterns. Sends a structured Gemini prompt containing all incident summaries; asks Gemini to identify service dependency chains and temporal causality. Runs concurrently with `ImpactAgent`. Writes to `context.correlation_result`.

```python
class CorrelationAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        # Reads context.all_incidents (all ClassifiedSpike objects in store)
        # Builds cross-incident correlation prompt
        # Calls Gemini to identify cascading failure patterns
        # Writes context.correlation_result = CorrelationReport(...)
        ...
```

#### `ThreatIntelAgent` (`backend/agents/threat_intel_agent.py`)

New agent. Activated **only** when `context.spike.classification == SUSPICIOUS_SPIKE`. Performs deeper threat analysis using Gemini: classifies attack type (DDoS, credential stuffing, scraping, etc.), assigns a threat confidence score, and recommends countermeasures. Skipped entirely for other spike types. Writes to `context.threat_intel_result`.

```python
class ThreatIntelAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        if context.spike.classification != SpikeClassification.SUSPICIOUS_SPIKE:
            # Skip — not applicable; append trace entry with status="success", output="skipped"
            return context
        # Build attack classification prompt
        # Calls Gemini for threat intel analysis
        # Writes context.threat_intel_result = ThreatIntelReport(...)
        ...
```

#### `SummaryAgent` (`backend/agents/summary_agent.py`)

New agent. Runs last, after all other agents complete. Synthesizes all agent outputs into a concise human-readable executive summary (≤ 300 words). The summary is stored in `context.summary` and is used as enriched context by `ChatCopilot` when answering questions about the incident.

```python
class SummaryAgent:
    async def run(self, context: AgentContext) -> AgentContext:
        # Reads all of: rca_result, impact_result, remediation_result,
        #               correlation_result, threat_intel_result
        # Builds synthesis prompt
        # Calls Gemini for executive summary
        # Writes context.summary = str (≤ 300 words)
        ...
```

### `OrchestratorAgent` (`backend/agents/orchestrator.py`)

The central coordinator. Receives a `ClassifiedSpike`, builds an `AgentContext`, executes agents in dependency order (using `asyncio.gather` for independent concurrent steps), assembles the final `OrchestrationResult`, and triggers `AlertDispatcher` for SEV-1/CRITICAL incidents.

```python
class OrchestratorAgent:
    def __init__(self):
        self.rca_agent = RCAAgent()
        self.impact_agent = ImpactAgent()
        self.remediation_agent = RemediationAgent()
        self.correlation_agent = CorrelationAgent()
        self.threat_intel_agent = ThreatIntelAgent()
        self.summary_agent = SummaryAgent()

    async def orchestrate(self, spike_id: str) -> OrchestrationResult:
        spike = store.get_spike(spike_id)  # raises 404 if not found
        context = AgentContext(
            spike=spike,
            log_entries=store.log_entries,
            all_incidents=list(store.spikes.values()),
        )

        t_start = time.monotonic()

        # Step 1 — sequential: RCA must complete before Impact/Remediation
        context = await self.rca_agent.run(context)

        # Step 2 — concurrent: Impact and Correlation are independent
        context_impact, context_correlation = await asyncio.gather(
            self.impact_agent.run(context),
            self.correlation_agent.run(context),
        )
        # Merge the two independent writes back onto a single context
        context.impact_result = context_impact.impact_result
        context.correlation_result = context_correlation.correlation_result
        context.agent_trace += context_impact.agent_trace[-1:]
        context.agent_trace += context_correlation.agent_trace[-1:]

        # Step 3 — sequential: Remediation needs RCA + Impact
        context = await self.remediation_agent.run(context)

        # Step 4 — conditional: ThreatIntel only for SUSPICIOUS_SPIKE
        context = await self.threat_intel_agent.run(context)

        # Step 5 — sequential: Summary synthesizes everything
        context = await self.summary_agent.run(context)

        # Step 6 — conditional: Alert for SEV-1/CRITICAL
        if spike.severity in (SeverityLevel.SEV1, SeverityLevel.CRITICAL):
            alert_dispatcher.dispatch(spike)

        total_ms = int((time.monotonic() - t_start) * 1000)

        return OrchestrationResult(
            spike_id=spike_id,
            rca=context.rca_result,
            impact=context.impact_result,
            remediation=context.remediation_result,
            correlation=context.correlation_result,
            threat_intel=context.threat_intel_result,
            summary=context.summary,
            agent_trace=context.agent_trace,
            total_duration_ms=total_ms,
        )
```

### New API Endpoint

**`POST /orchestrate`** — Registered in `backend/routers/orchestrate.py`.

| Field | Value |
|---|---|
| Method | `POST` |
| Path | `/api/v1/orchestrate` |
| Request body | `{"spike_id": "<uuid>"}` |
| Response body | `OrchestrationResult` JSON |
| 404 | `spike_id` not found in store |
| Success | Runs full multi-agent pipeline; returns consolidated result |

This endpoint is the primary demo trigger — a single call executes all six agents and returns their combined output with a live execution trace.

### Agent Trace Panel (Frontend)

`AgentTracePanel.tsx` — a new dashboard component that displays the live multi-agent execution trace after `POST /orchestrate` completes.

| Column | Content |
|---|---|
| Agent Name | `rca_agent`, `impact_agent`, etc. |
| Status | Coloured chip: `success` (green), `fallback` (yellow), `error` (red) |
| Duration | `completed_at − started_at` in milliseconds |
| Summary | `output_summary` string from `AgentTraceEntry` |

The panel renders as a vertical timeline (similar to a CI pipeline view) and is visible in the main dashboard layout. For SUSPICIOUS_SPIKE incidents, the `ThreatIntelAgent` row appears and is highlighted. For non-SUSPICIOUS spikes, it shows "skipped" in a muted style.

---

### Pydantic Models (Backend)

```python
# models/log_entry.py
from pydantic import BaseModel, field_validator
from datetime import datetime

class LogEntry(BaseModel):
    id: str                          # UUID generated on parse
    timestamp: datetime
    service_name: str
    request_count: int = 0           # non-negative
    error_rate: float = 0.0          # 0.0 – 1.0
    latency_ms: int = 0              # non-negative
    status_codes: dict[str, int] = {}

    @field_validator("error_rate")
    def clamp_error_rate(cls, v):
        return max(0.0, min(1.0, v))

    @field_validator("request_count", "latency_ms")
    def non_negative(cls, v):
        return max(0, v)
```

```python
# models/spike.py
from pydantic import BaseModel
from datetime import datetime
from enum import Enum

class SpikeMetric(str, Enum):
    REQUEST_COUNT = "request_count"
    ERROR_RATE = "error_rate"
    LATENCY_MS = "latency_ms"

class SpikeClassification(str, Enum):
    POSITIVE_SPIKE = "POSITIVE_SPIKE"
    NEGATIVE_SPIKE = "NEGATIVE_SPIKE"
    SUSPICIOUS_SPIKE = "SUSPICIOUS_SPIKE"

class SeverityLevel(str, Enum):
    SEV3 = "SEV-3"
    SEV2 = "SEV-2"
    SEV1 = "SEV-1"
    CRITICAL = "CRITICAL"

class Spike(BaseModel):
    spike_id: str                    # UUID
    service_name: str
    spike_metric: SpikeMetric
    spike_value: float
    baseline_mean: float
    baseline_stddev: float
    z_score: float
    timestamp: datetime              # peak timestamp

class ClassifiedSpike(Spike):
    classification: SpikeClassification
    confidence_score: int            # 0–100
    classification_reason: str
    severity: SeverityLevel | None = None
    # Per-metric Z-scores for classifier use
    request_count_z: float = 0.0
    error_rate_z: float = 0.0
    latency_ms_z: float = 0.0
    # Raw values during spike window
    spike_request_count: int = 0
    spike_error_rate: float = 0.0
    spike_latency_ms: int = 0
    total_request_count: int = 0
```

```python
# models/rca.py
class RCAReport(BaseModel):
    rca_id: str
    spike_id: str
    root_cause_summary: str          # max 500 chars
    correlated_anomalies: list[str]
    confidence_score: int            # 0–100

# models/impact.py
class BusinessImpactReport(BaseModel):
    impact_id: str
    spike_id: str
    users_affected_pct: float        # rounded to 2 dp
    estimated_downtime_minutes: int  # minimum 1 for NEGATIVE
    revenue_loss_pkr: float
    notes: str = ""

# models/remediation.py
class RemediationPlan(BaseModel):
    plan_id: str
    spike_id: str
    immediate_actions: list[str]
    short_term_actions: list[str]
    long_term_actions: list[str]

# models/alert.py
class AlertStatus(str, Enum):
    SENT = "sent"
    FAILED = "failed"

class AlertChannel(str, Enum):
    EMAIL = "email"
    WHATSAPP = "whatsapp"
    BROWSER = "browser"

class Alert(BaseModel):
    alert_id: str
    incident_id: str
    channel: AlertChannel
    severity: SeverityLevel
    dispatched_at: datetime
    status: AlertStatus

# models/chat.py
class ChatRequest(BaseModel):
    message: str
    incident_id: str | None = None

class ChatResponse(BaseModel):
    reply: str
    incident_id: str | None = None
    request_id: str
```

### In-Memory Store Schema

```python
# store.py
from dataclasses import dataclass, field

@dataclass
class InMemoryStore:
    # Raw parsed log entries — keyed by service_name for fast lookup
    log_entries: list[LogEntry] = field(default_factory=list)
    logs_by_service: dict[str, list[LogEntry]] = field(default_factory=dict)

    # Spike detection + classification results
    spikes: dict[str, ClassifiedSpike] = field(default_factory=dict)  # spike_id → ClassifiedSpike

    # AI analysis outputs — all keyed by spike_id
    rca_reports: dict[str, RCAReport] = field(default_factory=dict)
    impact_reports: dict[str, BusinessImpactReport] = field(default_factory=dict)
    remediation_plans: dict[str, RemediationPlan] = field(default_factory=dict)

    # Alert history
    alerts: list[Alert] = field(default_factory=list)

    def reset(self) -> None:
        """Called on each new upload to clear previous session."""
        self.__init__()

# Global singleton
store = InMemoryStore()
```

### TypeScript Types (Frontend)

```typescript
// lib/types.ts
export type SpikeClassification = "POSITIVE_SPIKE" | "NEGATIVE_SPIKE" | "SUSPICIOUS_SPIKE";
export type SeverityLevel = "SEV-3" | "SEV-2" | "SEV-1" | "CRITICAL";
export type SpikeMetric = "request_count" | "error_rate" | "latency_ms";

export interface LogEntry {
  id: string;
  timestamp: string;
  service_name: string;
  request_count: number;
  error_rate: number;
  latency_ms: number;
  status_codes: Record<string, number>;
}

export interface ClassifiedSpike {
  spike_id: string;
  service_name: string;
  spike_metric: SpikeMetric;
  spike_value: number;
  baseline_mean: number;
  baseline_stddev: number;
  z_score: number;
  timestamp: string;
  classification: SpikeClassification;
  confidence_score: number;
  classification_reason: string;
  severity: SeverityLevel | null;
}

export interface RCAReport {
  rca_id: string;
  spike_id: string;
  root_cause_summary: string;
  correlated_anomalies: string[];
  confidence_score: number;
}

export interface BusinessImpactReport {
  impact_id: string;
  spike_id: string;
  users_affected_pct: number;
  estimated_downtime_minutes: number;
  revenue_loss_pkr: number;
  notes: string;
}

export interface RemediationPlan {
  plan_id: string;
  spike_id: string;
  immediate_actions: string[];
  short_term_actions: string[];
  long_term_actions: string[];
}

export interface Alert {
  alert_id: string;
  incident_id: string;
  channel: "email" | "whatsapp" | "browser";
  severity: SeverityLevel;
  dispatched_at: string;
  status: "sent" | "failed";
}

export interface ChatResponse {
  reply: string;
  incident_id: string | null;
  request_id: string;
}
```

### Sample Data File Structure

The `sample_logs.csv` file must contain at least 50 records spanning three services. Required columns and a representative excerpt:

```
timestamp,service_name,request_count,error_rate,latency_ms,status_200,status_500,status_503
2024-01-15T09:00:00Z,auth-service,120,0.01,85,118,2,0
2024-01-15T09:05:00Z,auth-service,118,0.01,88,116,2,0
...
# NEGATIVE_SPIKE window — auth-service at T+30min
2024-01-15T09:30:00Z,auth-service,890,0.42,1240,516,258,116
2024-01-15T09:35:00Z,auth-service,870,0.45,1310,478,261,131
...
# POSITIVE_SPIKE window — payment-service at T+60min
2024-01-15T10:00:00Z,payment-service,540,0.01,95,534,3,3
2024-01-15T10:05:00Z,payment-service,1820,0.01,98,1801,12,7
...
# SUSPICIOUS_SPIKE window — api-gateway with bot pattern
2024-01-15T10:30:00Z,api-gateway,950,0.03,105,921,19,10
2024-01-15T10:35:00Z,api-gateway,3100,0.03,108,3007,62,31
```

Three services: `auth-service`, `payment-service`, `api-gateway`. Baseline spans the first ~25 rows per service. Spike rows are inserted at predetermined offsets to guarantee Z-score > 2.0 trigger on at least `request_count` and `error_rate` for the NEGATIVE scenario.

---

## Spike Detection Algorithm

### Z-Score Computation

For each service and each metric (`request_count`, `error_rate`, `latency_ms`):

```
values = [entry.metric for entry in entries_for_service]
mean   = sum(values) / len(values)
stddev = sqrt(sum((v - mean)^2 for v in values) / len(values))  # population stddev
z_i    = (value_i - mean) / stddev   if stddev > 0 else 0
```

A data point is flagged as a spike when `z_i > threshold` (default `2.0`).

**Edge cases:**
- Fewer than 3 records → skip, emit warning
- `stddev == 0` (all values identical) → `z_score = 0`, no spike

**Implementation detail:** Use `numpy` or pure Python `statistics.stdev`. For MVP, pure Python `statistics` module avoids an extra dependency; numpy is preferable if already in the dependency tree (e.g., via pandas).

### Multi-Metric Spike Merging

The detector runs independently on each metric. When multiple metrics spike for the same service within the same 5-minute window, they are merged into a single `Spike` object where `spike_metric` is set to the metric with the highest Z-score, and per-metric Z-scores (`request_count_z`, `error_rate_z`, `latency_ms_z`) are stored on the `ClassifiedSpike` for use by the classifier.

---

## Spike Classification Logic

### Priority Rules (Requirement 4.5)

```
Priority 1 (highest): NEGATIVE_SPIKE
  Condition: error_rate_z > 2.0 OR latency_ms_z > 2.0

Priority 2: SUSPICIOUS_SPIKE
  Condition: request_count_z > 2.0
         AND (bot_pattern_detected OR rapid_doubling_detected)

Priority 3 (lowest): POSITIVE_SPIKE
  Condition: request_count_z > 2.0
         AND error_rate_z ≤ 1.0
         AND latency_ms_z ≤ 1.0
```

When multiple conditions match simultaneously, higher priority wins.

### Bot Pattern Detection

```python
def _detect_bot_pattern(entries: list[LogEntry], spike: Spike) -> bool:
    # Condition A: >40% of requests in spike window share same path+user-agent
    # Since log entries aggregate counts (no per-request path data in MVP),
    # we approximate: if a single 5-min window has request_count > 3x the
    # mean AND status_codes show >90% identical (e.g. all 200s), flag as bot.
    # For richer detection, the plaintext parser extracts raw request lines.

    # Condition B: request rate doubles within 60 seconds
    # Compare consecutive 5-min buckets; if bucket[t+1] > 2 * bucket[t], flag.
    ...
```

> **Design decision:** Because the aggregated CSV format does not carry per-request path+user-agent data, SUSPICIOUS_SPIKE detection in the MVP uses the "rapid doubling within 60 seconds" heuristic (consecutive bucket ratio > 2.0) as the primary signal. The 40% identical-request condition is supported only when plaintext log lines containing raw HTTP request data are uploaded.

### Confidence Score Formula

```python
def _compute_confidence(spike: ClassifiedSpike) -> int:
    # Weighted average of triggering Z-scores, clamped to 0–100
    weights = {"request_count_z": 0.3, "error_rate_z": 0.5, "latency_ms_z": 0.2}
    raw = sum(getattr(spike, k) * w for k, w in weights.items())
    # Scale: z=2 → ~40, z=4 → ~80, z=6 → 100
    score = int(min(100, (raw / 6.0) * 100))
    return max(0, score)
```

---

## Gemini API Prompt Engineering

### RCA Prompt

```
SYSTEM:
You are SentinelAI, an expert site reliability engineer performing root cause analysis.
Respond ONLY with a valid JSON object matching this schema:
{
  "root_cause_summary": "<string, max 500 chars>",
  "correlated_anomalies": ["<string>", ...],
  "confidence_score": <integer 0-100>
}

USER:
Analyze the following incident data and provide a root cause analysis.

Service: {service_name}
Spike Classification: {classification}
Spike Metric: {spike_metric}
Observed Value: {spike_value}
Baseline Mean: {baseline_mean} | Baseline StdDev: {baseline_stddev}
Z-Score: {z_score:.2f}
Per-Metric Z-Scores:
  request_count_z: {request_count_z:.2f}
  error_rate_z: {error_rate_z:.2f}
  latency_ms_z: {latency_ms_z:.2f}

Representative log entries around the spike (up to 20 lines):
{context_log_lines}

Identify the most probable root cause, list any correlated anomalies you observe,
and rate your confidence. Keep root_cause_summary under 500 characters.
```

### Remediation Prompt

```
SYSTEM:
You are SentinelAI, an expert incident response advisor.
Respond ONLY with a valid JSON object matching this schema:
{
  "immediate_actions": ["<string>", ...],
  "short_term_actions": ["<string>", ...],
  "long_term_actions": ["<string>", ...]
}
immediate_actions: executable within 5 minutes.
short_term_actions: executable within 24 hours.
long_term_actions: architectural improvements.

USER:
Generate a remediation plan for the following incident.

Service: {service_name}
Classification: {classification}
Root Cause: {root_cause_summary}
Correlated Anomalies: {correlated_anomalies}
Business Impact: {users_affected_pct}% users affected,
  {estimated_downtime_minutes} min downtime,
  PKR {revenue_loss_pkr:,.0f} estimated revenue loss.

Rules:
- For NEGATIVE_SPIKE: immediate_actions MUST include at least one of: rollback, restart, IP block.
- For SUSPICIOUS_SPIKE: immediate_actions MUST include rate limiting or IP blocking.
- For POSITIVE_SPIKE: immediate_actions MUST be empty; focus on scaling suggestions.
```

### Chat Copilot Prompt

```
SYSTEM:
You are SentinelAI Chat, an AI assistant with full context of the current incidents.
Answer concisely and accurately. If asked about a specific incident, use the context provided.

CONTEXT:
{incident_context_json}

USER:
{user_message}
```

### CorrelationAgent Prompt

```
SYSTEM:
You are SentinelAI, an expert systems reliability engineer specializing in distributed failure analysis.
Respond ONLY with a valid JSON object matching this schema:
{
  "pattern": "<string — description of detected cascading pattern>",
  "dependency_chain": ["<service_name>", ...],
  "confidence": <integer 0-100>
}
If no correlation is detected, return: {"pattern": "no_correlation", "dependency_chain": [], "confidence": 0}

USER:
Analyze the following set of concurrent incidents and identify any cascading failure patterns,
service dependency chains, or temporal causality.

Active Incidents:
{incidents_json}

Target Incident (spike_id: {spike_id}):
  Service: {service_name}
  Classification: {classification}
  Timestamp: {timestamp}
  Z-Scores: request_count={request_count_z:.2f}, error_rate={error_rate_z:.2f}, latency_ms={latency_ms_z:.2f}

For each detected pattern:
- Identify which service(s) likely triggered the cascade
- List affected downstream services in dependency order
- Rate your confidence in the correlation (0-100)
```

### ThreatIntelAgent Prompt

```
SYSTEM:
You are SentinelAI, a cybersecurity threat intelligence analyst.
Respond ONLY with a valid JSON object matching this schema:
{
  "attack_type": "<string — one of: DDoS, credential_stuffing, scraping, brute_force, api_abuse, unknown>",
  "threat_confidence": <integer 0-100>,
  "countermeasures": ["<string>", ...],
  "indicators": ["<string>", ...]
}

USER:
Analyze the following SUSPICIOUS_SPIKE incident and classify the attack type.

Service: {service_name}
Spike Timestamp: {timestamp}
Request Count at Peak: {spike_request_count}
Baseline Request Mean: {baseline_mean:.1f}
Z-Score (request_count): {request_count_z:.2f}
Error Rate During Spike: {spike_error_rate:.3f}
Bot Pattern Detected: {bot_pattern}

Classification Reason: {classification_reason}

RCA Summary (if available): {rca_summary}

Based on this data:
1. Classify the most likely attack type
2. List concrete countermeasures (e.g., rate-limit by IP, CAPTCHA, geographic block)
3. List observable indicators of compromise present in the data
4. Rate your threat confidence (0-100)
```

### SummaryAgent Prompt

```
SYSTEM:
You are SentinelAI, an expert incident commander writing an executive briefing.
Write a concise, factual executive summary in plain English. Maximum 300 words.
Do NOT output JSON. Output plain text only.

USER:
Synthesize the following multi-agent analysis outputs into a single executive incident summary.

=== INCIDENT ===
Service: {service_name}
Classification: {classification}
Severity: {severity}
Timestamp: {timestamp}

=== ROOT CAUSE ANALYSIS ===
{rca_summary}
Confidence: {rca_confidence}%
Correlated Anomalies: {correlated_anomalies}

=== BUSINESS IMPACT ===
Users Affected: {users_affected_pct}%
Estimated Downtime: {estimated_downtime_minutes} minutes
Revenue at Risk: PKR {revenue_loss_pkr:,.0f}

=== REMEDIATION PLAN ===
Immediate Actions: {immediate_actions}
Short-Term Actions: {short_term_actions}

=== CROSS-INCIDENT CORRELATION ===
{correlation_pattern}
Affected Service Chain: {dependency_chain}

=== THREAT INTELLIGENCE ===
{threat_intel_summary}

Write the executive summary covering: what happened, why it happened, business impact,
what is being done immediately, and what the long-term fix is. Be specific and actionable.
```

### Gemini Response Parsing

The `gemini_client.py` wrapper enforces JSON output by:
1. Using `response_mime_type="application/json"` in the Gemini API call (available in `gemini-1.5-flash`).
2. Falling back to regex extraction `r'\{.*\}'` with `re.DOTALL` if the model returns prose-wrapped JSON.
3. Validating the parsed dict against the target Pydantic model.
4. Returning the fallback model instance on any parse failure.

---

## Business Impact Formula

### Users Affected Percentage (Requirement 6.2)

The formula in the requirements simplifies to `error_rate × 100` since the division cancels:

```
users_affected_pct = error_rate_during_spike × 100
```

Implementation uses the peak `error_rate` value from the spike window (the log entry with the highest `error_rate` among entries flagged within the spike).

### Estimated Downtime (Requirement 6.3)

```python
downtime_entries = [e for e in spike_window_entries if e.error_rate > 0.1]
if not downtime_entries:
    return 1  # minimum
first = min(e.timestamp for e in downtime_entries)
last  = max(e.timestamp for e in downtime_entries)
minutes = max(1, int((last - first).total_seconds() / 60))
return minutes
```

### Revenue Loss (Requirement 6.4)

```
revenue_loss_pkr = estimated_downtime_minutes × revenue_per_minute_pkr
```

Default `revenue_per_minute_pkr = 50_000` (configurable via `REVENUE_PER_MINUTE_PKR` env var).

---

## Alert Dispatching

### Severity Assignment

| Classification     | Confidence      | Severity   |
|--------------------|-----------------|------------|
| POSITIVE_SPIKE     | any             | SEV-3      |
| SUSPICIOUS_SPIKE   | any             | SEV-2      |
| NEGATIVE_SPIKE     | < 70            | SEV-1      |
| NEGATIVE_SPIKE     | ≥ 70            | CRITICAL   |

Alerts are dispatched only for SEV-1 and CRITICAL.

### Email Channel (Mock)

```python
def _send_email(self, alert: Alert, spike: ClassifiedSpike) -> AlertStatus:
    subject = f"[{alert.severity}] Incident on {spike.service_name}"
    body = f"""
SentinelAI Alert
----------------
Incident ID  : {alert.incident_id}
Severity     : {alert.severity}
Service      : {spike.service_name}
Classification: {spike.classification}
Summary      : {spike.classification_reason}
Detected At  : {spike.timestamp.isoformat()}
"""
    if settings.MOCK_EMAIL:
        logger.info(f"[MOCK EMAIL] To: {settings.ALERT_EMAIL}\n{subject}\n{body}")
        return AlertStatus.SENT
    # Real SMTP path (optional, not required for MVP)
    ...
```

### WhatsApp Channel (Mock Webhook)

```python
def _send_whatsapp(self, alert: Alert, spike: ClassifiedSpike) -> AlertStatus:
    payload = {
        "incident_id": alert.incident_id,
        "severity": alert.severity,
        "classification": spike.classification,
        "service_name": spike.service_name,
        "summary": spike.classification_reason,
    }
    try:
        resp = httpx.post(settings.WHATSAPP_WEBHOOK_URL, json=payload, timeout=5.0)
        resp.raise_for_status()
        return AlertStatus.SENT
    except Exception as exc:
        logger.error(f"WhatsApp webhook failed: {exc}")
        return AlertStatus.FAILED
```

### Browser Channel (Mock SSE)

For the MVP, the browser notification is implemented as a Server-Sent Event endpoint (`GET /alerts/stream`) that the frontend subscribes to. When an alert is dispatched, the `Alert_Dispatcher` pushes the alert JSON to an `asyncio.Queue` consumed by the SSE generator.

```python
# In alert_dispatcher.py
_sse_queue: asyncio.Queue[Alert] = asyncio.Queue()

async def _send_browser(self, alert: Alert) -> AlertStatus:
    await _sse_queue.put(alert)
    return AlertStatus.SENT

# In routers/alerts.py
@router.get("/alerts/stream")
async def alert_stream():
    async def event_generator():
        while True:
            alert = await _sse_queue.get()
            yield f"data: {alert.model_dump_json()}\n\n"
    return EventSourceResponse(event_generator())
```

---

## Frontend Component Breakdown

### Dashboard Layout (page.tsx)

```
┌──────────────────────────────────────────────────────┐
│  Header: SentinelAI logo + upload control            │
├─────────────────────┬────────────────────────────────┤
│  Incident List      │  Selected Incident Detail      │
│  (scrollable)       │  ┌──────────┬───────────────┐  │
│  [badge] svc name   │  │ RCA Card │ Impact Card   │  │
│  [badge] timestamp  │  └──────────┴───────────────┘  │
│  ...                │  Remediation Panel             │
│                     │  Timeline Chart                │
├─────────────────────┴────────────────────────────────┤
│  Alert History Panel (horizontal scroll)             │
├──────────────────────────────────────────────────────┤
│  Chat Copilot Panel (fixed bottom or right drawer)   │
└──────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component              | Responsibility |
|------------------------|----------------|
| `UploadControl`        | File picker, triggers POST /upload-logs, then auto-triggers POST /analyze |
| `IncidentList`         | Renders sorted list of `ClassifiedSpike[]`; colour-coded badges; selection state |
| `IncidentBadge`        | Renders classification label + severity badge with correct colour |
| `RCACard`              | Displays `RCAReport`; confidence ring or progress bar |
| `BusinessImpactCard`   | Displays `BusinessImpactReport`; PKR formatted; downtime in minutes |
| `RemediationPanel`     | Three-tab layout (Immediate / Short-term / Long-term) |
| `TimelineChart`        | Recharts `LineChart` with three series; spike window highlighted via `ReferenceArea` |
| `AlertHistoryPanel`    | Horizontal scrollable list of `Alert[]`; status chip (sent/failed) |
| `ChatPanel`            | Message input, send button, scrollable message history; loading skeleton |

### Auto-Trigger Flow (Requirement 9.8)

```typescript
// UploadControl.tsx
const handleUpload = async (file: File) => {
  const uploadResult = await api.uploadLogs(file);
  if (uploadResult.ok) {
    const analyzeResult = await api.analyze();
    // analyzeResult.incidents contains ClassifiedSpike[]
    // For each incident, auto-trigger RCA + impact + fix
    for (const incident of analyzeResult.incidents) {
      await Promise.all([
        api.rca(incident.spike_id),
        api.impact(incident.spike_id),
        api.fix(incident.spike_id),
      ]);
    }
    refreshIncidentList();
  }
};
```

### Colour Coding

| Value            | Colour (Tailwind)        |
|------------------|--------------------------|
| POSITIVE_SPIKE   | `bg-green-100 text-green-800` |
| NEGATIVE_SPIKE   | `bg-red-100 text-red-800`     |
| SUSPICIOUS_SPIKE | `bg-yellow-100 text-yellow-800` |
| SEV-3            | `bg-gray-100 text-gray-600`   |
| SEV-2            | `bg-yellow-100 text-yellow-700` |
| SEV-1            | `bg-orange-100 text-orange-700` |
| CRITICAL         | `bg-red-600 text-white animate-pulse` |

---

## Error Handling

### Backend Error Strategy

| Scenario | HTTP Status | Response Body |
|---|---|---|
| File empty | 400 | `{"detail": "File is empty", "request_id": "..."}` |
| File > 10 MB | 413 | `{"detail": "File size exceeds 10 MB limit", "request_id": "..."}` |
| Unparseable file | 422 | `{"detail": "<parser error message>", "request_id": "..."}` |
| Spike ID not found | 404 | `{"detail": "Spike not found: {spike_id}", "request_id": "..."}` |
| Pydantic validation | 422 | FastAPI default structured error |
| Gemini API failure | 200 | Fallback report returned; error logged server-side |
| Alert channel failure | 200 | Alert recorded as `failed`; remaining channels continue |
| Fewer than 3 log entries | 200 | `{"spikes": [], "warnings": ["<service>: insufficient data"]}` |

All error responses include a `request_id` UUID for traceability (Requirement 11.3).

### Frontend Error Strategy

- Upload errors → toast notification (ShadCN `useToast`) with the error message from the API
- API call failures → inline error state within each card component; retry button where appropriate
- Chat failures → display fallback message inline in conversation history
- Loading states → ShadCN `Skeleton` components in each card while awaiting responses

### Gemini API Fallbacks

| Component | Fallback Behaviour |
|---|---|
| RCA_Engine | Returns `{"root_cause_summary": "AI analysis unavailable — manual review required", "correlated_anomalies": [], "confidence_score": 0}` |
| Remediation_Advisor | Returns rule-based plan: NEGATIVE → rollback/restart/block; SUSPICIOUS → rate-limit; POSITIVE → scale-out |
| Chat_Copilot | Returns `"AI assistant is temporarily unavailable. Please try again shortly."` |

---

## Testing Strategy

### Unit Tests (pytest)

- `test_ingestion.py` — parsing CSV/JSON/plaintext; missing field defaults; skipped record counting
- `test_spike_detector.py` — Z-score computation; edge cases (< 3 entries, stddev = 0)
- `test_spike_classifier.py` — priority rules; confidence formula; all three classification branches
- `test_impact_calculator.py` — formula correctness; POSITIVE/SUSPICIOUS zero-impact path; minimum downtime
- `test_alert_dispatcher.py` — severity assignment; mock channel dispatch; failure isolation
- `test_models.py` — Pydantic validators; field defaults; enum values

### Integration Tests

- `test_pipeline.py` — full pipeline on `sample_logs.csv`; asserts at least one NEGATIVE and one POSITIVE incident returned with non-empty RCA and non-zero impact

### Property-Based Tests (Hypothesis)

See Correctness Properties section below.

### Frontend Tests

- `IncidentList.test.tsx` — renders correct badge colours for each classification
- `UploadControl.test.tsx` — shows error toast on 400/413/422 responses
- `ChatPanel.test.tsx` — appends AI reply to conversation history; shows loading indicator

### Manual Demo Checklist

1. Upload `sample_logs.csv`
2. Verify ≥ 1 NEGATIVE_SPIKE and ≥ 1 POSITIVE_SPIKE appear in incident list
3. Select NEGATIVE_SPIKE incident — verify RCA card, impact card, remediation panel populated
4. Verify CRITICAL/SEV-1 alert appears in alert history
5. Ask chat: "What caused the auth-service incident?" — verify contextual response
6. Total wall-clock time ≤ 60 seconds


---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties below were derived by analysing all acceptance criteria in the requirements document (see prework analysis). Infrastructure/smoke/example criteria are excluded; only universally quantifiable behaviors are expressed here as properties suitable for property-based testing with [Hypothesis](https://hypothesis.readthedocs.io/).

---

### Property 1: Log File Parse Round-Trip

*For any* valid log file (CSV or JSON) containing N records with valid timestamps, uploading it to `POST /upload-logs` SHALL produce a `parsed_count` equal to N, and the In_Memory_Store SHALL contain exactly those N records with no modifications to their field values.

**Validates: Requirements 1.2, 1.3, 1.9**

---

### Property 2: Log Record Field Completeness and Defaults

*For any* raw log record containing any subset of the optional fields (`request_count`, `error_rate`, `latency_ms`, `status_codes`), the parsed `LogEntry` SHALL contain all six required fields; missing optional fields SHALL be substituted with their defined defaults (`0`, `0.0`, `0`, `{}` respectively), and present fields SHALL be preserved exactly.

**Validates: Requirements 2.1, 2.2**

---

### Property 3: Parse Count Invariant

*For any* uploaded log file containing a mix of valid and invalid records, the response SHALL satisfy the invariant: `total_records = parsed_count + skipped_count`, and `skipped_count` SHALL equal the exact number of records with unparseable timestamps.

**Validates: Requirements 2.5, 2.3**

---

### Property 4: Z-Score Detection Correctness

*For any* time series of metric values for a service (with ≥ 3 data points), the Spike_Detector SHALL flag a data point as a spike if and only if its Z-score exceeds the configured threshold; and the Z-score reported in the Spike object SHALL equal `(value - mean) / stddev` computed over all values for that service and metric.

**Validates: Requirements 3.2, 3.3, 3.4**

---

### Property 5: Spike Object Field Completeness

*For any* data series where a spike is detected, every returned Spike object SHALL contain all required fields (`service_name`, `spike_metric`, `spike_value`, `baseline_mean`, `baseline_stddev`, `z_score`, `timestamp`), with `baseline_mean` and `baseline_stddev` mathematically consistent with the input series and `z_score = (spike_value - baseline_mean) / baseline_stddev`.

**Validates: Requirements 3.6**

---

### Property 6: Spike Classification Rules and Priority

*For any* spike with known per-metric Z-scores, the Spike_Classifier SHALL assign exactly one classification label, and that label SHALL be determined by the following rules applied in strict priority order: (1) if `error_rate_z > 2.0` OR `latency_ms_z > 2.0` → `NEGATIVE_SPIKE`; (2) else if `request_count_z > 2.0` AND bot-pattern detected → `SUSPICIOUS_SPIKE`; (3) else if `request_count_z > 2.0` AND `error_rate_z ≤ 1.0` AND `latency_ms_z ≤ 1.0` → `POSITIVE_SPIKE`. When multiple conditions match, higher-priority label always wins.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

---

### Property 7: Classification Output Completeness

*For any* classified spike, the output SHALL contain a `confidence_score` in the range [0, 100] and a non-empty `classification_reason` string, and the classified spike SHALL be retrievable from the In_Memory_Store by its `spike_id` with all fields intact.

**Validates: Requirements 4.6, 4.7**

---

### Property 8: RCA Prompt Completeness

*For any* spike stored in the In_Memory_Store, the prompt constructed by the RCA_Engine for the Gemini API SHALL contain: the service name, classification label, all three metric Z-scores, baseline mean, baseline stddev, spike value, and at most 20 representative log lines from the surrounding spike window.

**Validates: Requirements 5.2, 5.3**

---

### Property 9: RCA Report Field Constraints

*For any* Gemini API response that is successfully parsed, the resulting `RCA_Report` SHALL have `root_cause_summary` with length ≤ 500 characters, `confidence_score` in [0, 100], and `correlated_anomalies` as a (possibly empty) list of strings; and the report SHALL be retrievable from the store by `spike_id` unchanged.

**Validates: Requirements 5.4, 5.7**

---

### Property 10: Business Impact Formula Correctness

*For any* `NEGATIVE_SPIKE` with known `error_rate` and downtime window, the `Business_Impact_Report` SHALL satisfy: `users_affected_pct = round(error_rate × 100, 2)`, `estimated_downtime_minutes ≥ 1`, and `revenue_loss_pkr = estimated_downtime_minutes × revenue_per_minute_pkr`.

**Validates: Requirements 6.2, 6.3, 6.4**

---

### Property 11: Zero Impact for Non-Negative Spikes

*For any* `POSITIVE_SPIKE` or `SUSPICIOUS_SPIKE`, the `Business_Impact_Report` SHALL have `users_affected_pct = 0.0`, `estimated_downtime_minutes = 0`, and `revenue_loss_pkr = 0`.

**Validates: Requirements 6.5**

---

### Property 12: Remediation Plan Structure and Classification Appropriateness

*For any* spike of any classification, the `Remediation_Plan` SHALL always contain three sections (`immediate_actions`, `short_term_actions`, `long_term_actions`). Additionally: for `NEGATIVE_SPIKE`, `immediate_actions` SHALL be non-empty and contain at least one rollback/restart/block keyword; for `SUSPICIOUS_SPIKE`, `immediate_actions` SHALL contain a rate-limiting or IP-blocking action; for `POSITIVE_SPIKE`, `immediate_actions` SHALL be an empty list.

**Validates: Requirements 7.3, 7.4, 7.5, 7.6**

---

### Property 13: Severity Assignment Determinism

*For any* `(classification, confidence_score)` pair, the assigned severity SHALL deterministically follow: `POSITIVE_SPIKE` → `SEV-3`; `SUSPICIOUS_SPIKE` → `SEV-2`; `NEGATIVE_SPIKE` with `confidence_score < 70` → `SEV-1`; `NEGATIVE_SPIKE` with `confidence_score ≥ 70` → `CRITICAL`. No other severity values SHALL be possible for valid inputs.

**Validates: Requirements 8.1**

---

### Property 14: Alert Dispatch Completeness and Failure Isolation

*For any* SEV-1 or CRITICAL incident with N configured channels, after `Alert_Dispatcher.dispatch()` completes: (a) exactly N `Alert` records SHALL be written to the In_Memory_Store; (b) if k channels fail, exactly k alerts SHALL have `status = "failed"` and exactly N−k SHALL have `status = "sent"`; (c) a failure on any channel SHALL not prevent dispatch attempts to remaining channels. The response summary SHALL list all N channels with their individual status.

**Validates: Requirements 8.2, 8.6, 8.7, 8.8**

---

### Property 15: WhatsApp Webhook Payload Completeness

*For any* SEV-1 or CRITICAL incident dispatched via the WhatsApp channel, the HTTP POST payload SHALL contain all five required fields: `incident_id`, `severity`, `classification`, `service_name`, and `summary`, with values matching the corresponding `ClassifiedSpike` record.

**Validates: Requirements 8.5**

---

### Property 16: Chat Context Completeness

*For any* chat request, the Gemini prompt SHALL contain correct context: when `incident_id` is provided, the prompt SHALL include all four data objects (Spike, RCA_Report, BusinessImpactReport, RemediationPlan) for that incident; when `incident_id` is absent, the prompt SHALL include summary information for every incident in the In_Memory_Store. In both cases, the response SHALL echo back the `incident_id` unchanged (or null if not provided).

**Validates: Requirements 10.2, 10.3, 10.4**

---

### Property 17: API Response Contract

*For any* request to any SentinelAI endpoint: (a) the `Content-Type` response header SHALL be `application/json`; (b) the response body SHALL contain a `request_id` field that is a valid UUID v4; (c) any request body that violates the Pydantic schema for that endpoint SHALL receive HTTP 422 with a structured validation error body.

**Validates: Requirements 11.1, 11.2, 11.3**

---

### Property 18: Orchestration Pipeline Completeness

*For any* `ClassifiedSpike` stored in the In_Memory_Store, after `POST /orchestrate` completes successfully, the returned `OrchestrationResult` SHALL contain non-null values (or explicit fallback values) for all six agent outputs: `rca`, `impact`, `remediation`, `correlation`, `threat_intel` (or `null` with a "skipped" trace entry for non-SUSPICIOUS spikes), and `summary`; and the `agent_trace` list SHALL contain exactly one `AgentTraceEntry` per agent that ran (including skipped agents), with each entry recording `agent_name`, `started_at`, `completed_at`, `status`, and a non-empty `output_summary`.

**Validates: Orchestration Layer — Pipeline Completeness**

---

### Property 19: Agent Context Propagation

*For any* `AgentContext` where `RCAAgent` has successfully written `rca_result`, the value of `context.rca_result` as observed by `RemediationAgent.run()` SHALL be identical (field-by-field equal) to the value written by `RCAAgent`; no intermediate agent (ImpactAgent, CorrelationAgent) SHALL modify, overwrite, or nullify `context.rca_result` between Step 1 and Step 3 of the orchestration pipeline.

**Validates: Orchestration Layer — Context Immutability Between Agent Steps**

---

### Property 20: Concurrent Agent Safety

*For any* `ClassifiedSpike`, when `ImpactAgent` and `CorrelationAgent` execute concurrently via `asyncio.gather`, each agent SHALL write exclusively to its own dedicated `AgentContext` field (`impact_result` and `correlation_result` respectively); after both coroutines complete, both fields SHALL be non-null (or contain a fallback), and neither field SHALL contain a value produced by the other agent.

**Validates: Orchestration Layer — Concurrent Write Isolation**
