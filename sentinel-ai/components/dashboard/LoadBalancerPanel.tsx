"use client";
import { LoadBalancerReport } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Server, TrendingUp, Zap } from "lucide-react";

interface Props { report: LoadBalancerReport | null; loading?: boolean; }

const actionColors = {
  scale_out: "text-blue-700 bg-blue-50 border-blue-200",
  scale_up: "text-purple-700 bg-purple-50 border-purple-200",
  maintain: "text-green-700 bg-green-50 border-green-200",
  reduce: "text-gray-600 bg-gray-50 border-gray-200",
};

const actionLabels = {
  scale_out: "↗ Scale Out",
  scale_up: "⬆ Scale Up",
  maintain: "✓ Maintain",
  reduce: "↘ Reduce",
};

export function LoadBalancerPanel({ report, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-sm">⚖️ Load Balancer Intelligence</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {[1,2,3].map(i => <Skeleton key={i} className="h-8 w-full" />)}
        </CardContent>
      </Card>
    );
  }
  if (!report) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          ⚖️ Load Balancer Intelligence
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* TPM stats */}
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg border p-3">
            <p className="text-xl font-bold text-orange-600">{report.current_tpm.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">Current TPM</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xl font-bold text-blue-600">{report.projected_tpm.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">Projected TPM</p>
          </div>
        </div>

        <p className="text-sm">{report.lb_summary}</p>

        {/* Cluster recommendations */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1"><Server size={12} /> Cluster Distribution</p>
          <div className="space-y-2">
            {report.cluster_recommendations.map(c => (
              <div key={c.cluster_id} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-muted-foreground w-24 shrink-0">{c.cluster_id}</span>
                <div className="flex-1">
                  <div className="flex items-center gap-1 mb-0.5">
                    <span>{c.region}</span>
                    <span className={cn("ml-auto text-xs font-semibold px-1.5 py-0.5 rounded border", actionColors[c.action])}>{actionLabels[c.action]}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="flex-1 bg-muted rounded-full h-1.5">
                      <div className="bg-orange-400 h-1.5 rounded-full" style={{ width: `${c.current_load_pct}%` }} />
                    </div>
                    <span className="text-muted-foreground">{c.current_load_pct}%</span>
                    <span>→</span>
                    <div className="flex-1 bg-muted rounded-full h-1.5">
                      <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${c.recommended_load_pct}%` }} />
                    </div>
                    <span className="text-blue-600">{c.recommended_load_pct}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-scaling actions */}
        {report.auto_scaling_actions.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1"><Zap size={12} /> Auto-Scaling Actions</p>
            <ol className="space-y-1">
              {report.auto_scaling_actions.map((a, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span className="font-bold text-muted-foreground shrink-0">{i + 1}.</span>{a}
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <TrendingUp size={12} />
          <span>Capacity needed: <strong>{report.estimated_capacity_needed}</strong></span>
        </div>
      </CardContent>
    </Card>
  );
}
