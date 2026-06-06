# SentinelAI — AI-Powered Incident Intelligence & Response System

SentinelAI ingests service log data, detects anomalous traffic spikes using statistical Z-score analysis, classifies them with Google Gemini, generates root-cause analysis and business impact reports, and dispatches multi-channel alerts — all from a single Next.js 14 full-stack application.

---

## Prerequisites

- **Node.js 18+** — [download](https://nodejs.org/)
- **npm 9+** (bundled with Node 18)
- A **Google Gemini API key** — [get one free](https://aistudio.google.com/app/apikey)

---

## Installation

1. **Clone the repository and navigate to the project:**

   ```bash
   git clone <repo-url>
   cd sentinel-ai
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Initialise ShadCN UI** (first-time setup only):

   ```bash
   npx shadcn-ui@latest init
   ```

   Choose: Default style · slate base colour · CSS variables enabled.

---

## Environment Setup

Copy the example env file and fill in your values:

```bash
cp .env.example .env.local
```

Then edit `.env.local`:

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Your Google Gemini API key |
| `REVENUE_PER_MINUTE_PKR` | Revenue per minute (PKR) used for impact calculations |
| `Z_SCORE_THRESHOLD` | Z-score cutoff for spike detection (default `2.0`) |
| `MOCK_EMAIL` | Set `true` to log alerts to console instead of sending email |
| `ALERT_EMAIL` | Recipient address for incident alert emails |
| `WHATSAPP_WEBHOOK_URL` | WhatsApp webhook endpoint (mock or real) |

> `.env.local` is gitignored — never commit your API key.

---

## Running the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Demo Flow

1. **Upload logs** — drag and drop a JSON log file (array of `LogEntry` objects) onto the Upload panel, or use the sample data button.
2. **Detect spikes** — click **Analyze** to run Z-score detection across `request_count`, `error_rate`, and `latency_ms` metrics.
3. **Review incidents** — the Dashboard lists every detected spike with its classification (`POSITIVE_SPIKE`, `NEGATIVE_SPIKE`, or `SUSPICIOUS_SPIKE`) and severity (`SEV-3` → `CRITICAL`).
4. **Drill into an incident** — click any incident card to view the full Gemini-generated RCA, business impact (estimated revenue loss in PKR), and remediation plan.
5. **Alerts** — incident alerts are dispatched automatically via email and WhatsApp webhook. Check the Alerts tab to see dispatch status.
6. **Chat** — use the Chat panel to ask Gemini follow-up questions about any incident in natural language.

---

## Project Structure

```
sentinel-ai/
├── app/
│   ├── api/            # Next.js Route Handlers (backend)
│   ├── layout.tsx
│   └── page.tsx        # Dashboard entry point
├── components/
│   ├── dashboard/      # Feature components (upload, incident list, chat …)
│   └── ui/             # ShadCN primitives
├── lib/
│   ├── services/       # AI & business-logic services
│   ├── store.ts        # In-memory state singleton
│   └── types.ts        # Shared TypeScript interfaces
├── hooks/              # Custom React hooks
├── .env.example        # Committed — safe placeholder values
├── .env.local          # Gitignored — your real secrets
└── README.md
```

---

## Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start development server on port 3000 |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
