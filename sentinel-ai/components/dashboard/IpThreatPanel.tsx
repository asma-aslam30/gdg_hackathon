"use client";
import { IpThreatReport } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Shield, ShieldAlert, ShieldCheck, Globe } from "lucide-react";

interface Props { report: IpThreatReport | null; loading?: boolean; }

const classColors = {
  malicious: "text-red-600 bg-red-50 border-red-200",
  suspicious: "text-yellow-700 bg-yellow-50 border-yellow-200",
  safe: "text-green-700 bg-green-50 border-green-200",
};

const classIcons = {
  malicious: ShieldAlert,
  suspicious: Shield,
  safe: ShieldCheck,
};

export function IpThreatPanel({ report, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-sm">🛡️ IP Threat Intelligence</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {[1,2,3].map(i => <Skeleton key={i} className="h-8 w-full" />)}
        </CardContent>
      </Card>
    );
  }
  if (!report) return null;

  const allIps = [...report.malicious_ips, ...report.suspicious_ips, ...report.safe_ips];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          🛡️ IP Threat Intelligence
          <span className="ml-auto text-xs text-muted-foreground">{report.total_ips_analyzed} IPs analyzed</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary */}
        <p className="text-sm">{report.threat_summary}</p>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-red-200 bg-red-50 p-2">
            <p className="text-lg font-bold text-red-600">{report.malicious_ips.length}</p>
            <p className="text-xs text-red-700">Malicious</p>
          </div>
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-2">
            <p className="text-lg font-bold text-yellow-700">{report.suspicious_ips.length}</p>
            <p className="text-xs text-yellow-700">Suspicious</p>
          </div>
          <div className="rounded-lg border border-green-200 bg-green-50 p-2">
            <p className="text-lg font-bold text-green-600">{report.safe_ips.length}</p>
            <p className="text-xs text-green-700">Safe</p>
          </div>
        </div>

        {/* Top countries */}
        {report.top_countries.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1"><Globe size={12} /> Traffic by Country</p>
            <div className="space-y-1">
              {report.top_countries.map(c => (
                <div key={c.country} className="flex items-center gap-2 text-xs">
                  <span>{c.flag}</span>
                  <span className="flex-1">{c.country}</span>
                  <span className="font-mono text-muted-foreground">{c.count.toLocaleString()} req</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* IP list (top 6) */}
        {allIps.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2">Top IPs</p>
            <div className="space-y-1">
              {allIps.slice(0, 6).map(ip => {
                const Icon = classIcons[ip.classification];
                return (
                  <div key={ip.ip} className={cn("flex items-center gap-2 text-xs rounded px-2 py-1 border", classColors[ip.classification])}>
                    <Icon size={12} />
                    <span className="font-mono">{ip.ip}</span>
                    <span className="text-muted-foreground">{ip.country}</span>
                    <span className="ml-auto">{ip.confidence}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Block recommendations */}
        {report.block_recommendations.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-1">🚫 Block Recommendations</p>
            <ul className="space-y-0.5">
              {report.block_recommendations.slice(0, 3).map((r, i) => (
                <li key={i} className="text-xs text-red-700 flex gap-1"><span>•</span>{r}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
