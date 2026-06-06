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
import { ChatPanel } from "@/components/dashboard/ChatPanel";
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
    // Fetch log entries from the store so TimelineChart has data
    try {
      const { log_entries } = await api.getLogs();
      setLogEntries(log_entries);
    } catch {
      // non-fatal
    }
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
      // Run orchestrator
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

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b bg-card px-6 py-3 flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xl">⬡</span>
          <h1 className="font-bold text-lg">Anomix</h1>
          <span className="text-xs text-muted-foreground">
            Incident Intelligence &amp; Response
          </span>
        </div>
        <div className="flex-1 ml-4">
          <UploadControl onComplete={handleComplete} />
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Incident list sidebar */}
        <aside className="w-72 shrink-0 border-r flex flex-col overflow-hidden">
          <IncidentList
            incidents={incidents}
            selectedId={selected?.spike_id ?? null}
            onSelect={handleSelect}
          />
        </aside>

        {/* Detail panel */}
        <main className="flex-1 overflow-y-auto p-4 grid grid-cols-1 xl:grid-cols-2 gap-4 content-start">
          {selected ? (
            <>
              <div className="xl:col-span-2 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  {selected.service_name}
                </span>{" "}
                · {selected.classification_reason}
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
            <div className="xl:col-span-2 flex items-center justify-center h-64 text-muted-foreground">
              Select an incident to view details
            </div>
          )}
        </main>

        {/* Chat panel */}
        <aside className="w-80 shrink-0 border-l flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              AI Copilot
            </h2>
          </div>
          <div className="flex-1 overflow-hidden">
            <ChatPanel incidentId={selected?.spike_id} />
          </div>
        </aside>
      </div>

      {/* Alert history footer */}
      <footer className="border-t p-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Alert History
        </h2>
        <AlertHistoryPanel />
      </footer>
    </div>
  );
}
