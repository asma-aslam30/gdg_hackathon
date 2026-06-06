"use client";
import { useState } from "react";
import {
  ClassifiedSpike,
  RCAReport,
  BusinessImpactReport,
  RemediationPlan,
  OrchestrationResult,
  IpThreatReport,
  LoadBalancerReport,
} from "@/lib/types";
import { api } from "@/lib/api";
import UploadControl from "@/components/dashboard/UploadControl";
import IncidentList from "@/components/dashboard/IncidentList";
import { RCACard } from "@/components/dashboard/RCACard";
import { BusinessImpactCard } from "@/components/dashboard/BusinessImpactCard";
import { RemediationPanel } from "@/components/dashboard/RemediationPanel";
import { TimelineChart } from "@/components/dashboard/TimelineChart";
import { AlertHistoryPanel } from "@/components/dashboard/AlertHistoryPanel";
import { AgentTracePanel } from "@/components/dashboard/AgentTracePanel";
import { IpThreatPanel } from "@/components/dashboard/IpThreatPanel";
import { LoadBalancerPanel } from "@/components/dashboard/LoadBalancerPanel";

export default function DashboardPage() {
  const [incidents, setIncidents] = useState<ClassifiedSpike[]>([]);
  const [logEntries, setLogEntries] = useState<import("@/lib/types").LogEntry[]>([]);
  const [selected, setSelected] = useState<ClassifiedSpike | null>(null);
  const [rca, setRca] = useState<RCAReport | null>(null);
  const [impact, setImpact] = useState<BusinessImpactReport | null>(null);
  const [plan, setPlan] = useState<RemediationPlan | null>(null);
  const [orchResult, setOrchResult] = useState<OrchestrationResult | null>(null);
  const [ipThreat, setIpThreat] = useState<IpThreatReport | null>(null);
  const [loadBalancer, setLoadBalancer] = useState<LoadBalancerReport | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const handleComplete = async (newIncidents: ClassifiedSpike[]) => {
    setIncidents(newIncidents);
    setSelected(null);
    setRca(null);
    setImpact(null);
    setPlan(null);
    setOrchResult(null);
    setIpThreat(null);
    setLoadBalancer(null);
    try {
      const { log_entries } = await api.getLogs();
      setLogEntries(log_entries);
    } catch { /* non-fatal */ }
  };

  const handleSelect = async (spike: ClassifiedSpike) => {
    setSelected(spike);
    setDetailLoading(true);
    setRca(null);
    setImpact(null);
    setPlan(null);
    setOrchResult(null);
    setIpThreat(null);
    setLoadBalancer(null);
    try {
      const [rcaRes, impactRes, planRes] = await Promise.all([
        api.rca(spike.spike_id).catch(() => null),
        api.impact(spike.spike_id).catch(() => null),
        api.fix(spike.spike_id).catch(() => null),
      ]);
      setRca(rcaRes);
      setImpact(impactRes);
      setPlan(planRes);
      const orchRes = await api.orchestrate(spike.spike_id).catch(() => null);
      setOrchResult(orchRes);
      if (orchRes) {
        setIpThreat((orchRes as unknown as { ip_threat?: IpThreatReport }).ip_threat ?? null);
        setLoadBalancer((orchRes as unknown as { load_balancer?: LoadBalancerReport }).load_balancer ?? null);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const criticalCount  = incidents.filter(i => i.severity === "CRITICAL").length;
  const sev1Count      = incidents.filter(i => i.severity === "SEV-1").length;
  const suspiciousCount = incidents.filter(i => i.classification === "SUSPICIOUS_SPIKE").length;

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)" }}>

      {/* ── Header ── */}
      <header
        className="flex items-center justify-between px-6 py-3 sticky top-0 z-50"
        style={{
          background: "rgba(11,15,26,0.97)",
          backdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-base"
            style={{ background: "linear-gradient(135deg, var(--cyan), var(--purple))" }}
          >
            ⬡
          </div>
          <span className="font-syne font-extrabold text-lg tracking-tight" style={{ color: "var(--text)" }}>
            Anomix<span style={{ color: "var(--cyan)" }}>AI</span>
          </span>
        </div>

        {/* Live indicator */}
        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--muted-c)", letterSpacing: "0.05em" }}>
          <span className="live-dot" />
          <span>LIVE TELEMETRY</span>
          {incidents.length > 0 && (
            <>
              <span style={{ color: "var(--border2)" }}>|</span>
              <span>{incidents.length} INCIDENT{incidents.length !== 1 ? "S" : ""} DETECTED</span>
            </>
          )}
        </div>

        {/* Upload control */}
        <UploadControl onComplete={handleComplete} />
      </header>

      {/* ── Stats bar ── */}
      <div
        className="grid grid-cols-5"
        style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}
      >
        {[
          { label: "Total Incidents", value: incidents.length || "—", color: "var(--cyan)",   accent: "var(--cyan)",   sub: "detected in upload" },
          { label: "Critical",        value: criticalCount || "—",    color: "var(--red)",    accent: "var(--red)",    sub: criticalCount > 0 ? "⚠ immediate action" : "none active" },
          { label: "SEV-1",           value: sev1Count || "—",        color: "var(--orange)", accent: "var(--orange)", sub: "high severity" },
          { label: "Suspicious",      value: suspiciousCount || "—",  color: "var(--yellow)", accent: "var(--yellow)", sub: "threat detected" },
          { label: "Agent Pipeline",  value: orchResult ? `${orchResult.total_duration_ms}ms` : "—", color: "var(--purple)", accent: "var(--purple)", sub: orchResult ? `${orchResult.agent_trace.length} agents ran` : "awaiting run" },
        ].map((s, i) => (
          <div
            key={i}
            className="relative px-5 py-3 overflow-hidden"
            style={{ borderRight: i < 4 ? "1px solid var(--border)" : "none" }}
          >
            <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted-c)" }}>
              {s.label}
            </p>
            <p className="font-syne font-bold text-2xl leading-none" style={{ color: s.color }}>
              {s.value}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--muted-c)" }}>{s.sub}</p>
            <div
              className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t"
              style={{ background: s.accent }}
            />
          </div>
        ))}
      </div>

      {/* ── Main 3-column layout ── */}
      <div className="flex flex-1 overflow-hidden" style={{ height: "calc(100vh - 128px)" }}>

        {/* Incident sidebar */}
        <aside
          className="w-72 shrink-0 flex flex-col overflow-hidden"
          style={{ background: "var(--surface)", borderRight: "1px solid var(--border)" }}
        >
          <IncidentList
            incidents={incidents}
            selectedId={selected?.spike_id ?? null}
            onSelect={handleSelect}
          />
        </aside>

        {/* Detail panel */}
        <main
          className="flex-1 overflow-y-auto p-4 grid grid-cols-1 xl:grid-cols-2 gap-4 content-start"
          style={{ background: "var(--bg)" }}
        >
          {selected ? (
            <>
              {/* Incident header row */}
              <div
                className="xl:col-span-2 rounded-md px-4 py-2 flex items-center gap-3 text-xs"
                style={{ background: "var(--surface)", border: "1px solid var(--border2)" }}
              >
                <span className="live-dot" style={{ background: "var(--cyan)", boxShadow: "0 0 6px var(--cyan)" }} />
                <span className="font-semibold" style={{ color: "var(--cyan)" }}>
                  {selected.service_name}
                </span>
                <span style={{ color: "var(--border2)" }}>·</span>
                <span style={{ color: "var(--muted-c)" }}>{selected.classification_reason}</span>
                <span className="ml-auto" style={{ color: "var(--muted-c)" }}>
                  Z = {selected.z_score.toFixed(2)} · {selected.confidence_score}% confidence
                </span>
              </div>

              <div className="xl:col-span-2">
                <TimelineChart spike={selected} logEntries={logEntries} />
              </div>
              <RCACard rca={rca} loading={detailLoading} />
              <BusinessImpactCard impact={impact} loading={detailLoading} />
              <div className="xl:col-span-2">
                <RemediationPanel plan={plan} loading={detailLoading} />
              </div>
              <IpThreatPanel report={ipThreat} loading={detailLoading} />
              <LoadBalancerPanel report={loadBalancer} loading={detailLoading} />
              <div className="xl:col-span-2">
                <AgentTracePanel result={orchResult} loading={detailLoading} />
              </div>
            </>
          ) : (
            <div
              className="xl:col-span-2 flex flex-col items-center justify-center h-64 gap-4"
              style={{ color: "var(--muted-c)" }}
            >
              <span className="text-4xl opacity-20">⬡</span>
              <p className="text-sm tracking-wide">
                {incidents.length === 0
                  ? "Upload a log file to begin analysis"
                  : "Select an incident from the sidebar"}
              </p>
            </div>
          )}
        </main>


      </div>

      {/* ── Alert history footer ── */}
      <footer
        className="px-4 py-2 shrink-0"
        style={{ background: "var(--surface)", borderTop: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--muted-c)" }}>
            Alert History
          </span>
          <span className="live-dot" />
        </div>
        <AlertHistoryPanel />
      </footer>
    </div>
  );
}
