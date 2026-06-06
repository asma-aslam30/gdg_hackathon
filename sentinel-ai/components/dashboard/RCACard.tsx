"use client";
import { RCAReport } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  rca: RCAReport | null;
  loading?: boolean;
}

export function RCACard({ rca, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Root Cause Analysis</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-2 w-full" />
        </CardContent>
      </Card>
    );
  }
  if (!rca) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          🔍 Root Cause Analysis
          <span className="ml-auto text-xs text-muted-foreground font-normal">
            Confidence: {rca.confidence_score}%
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Progress value={rca.confidence_score} className="h-1.5" />
        <p className="text-sm">{rca.root_cause_summary}</p>
        {rca.correlated_anomalies.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-1">Correlated Anomalies</p>
            <ul className="text-xs text-muted-foreground space-y-0.5">
              {rca.correlated_anomalies.map((a, i) => (
                <li key={i} className="flex gap-1">
                  <span>•</span>
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
