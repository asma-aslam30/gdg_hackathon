"use client";
import { AgentTraceEntry, OrchestrationResult } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const statusColor: Record<AgentTraceEntry["status"], string> = {
  success: "bg-green-500",
  fallback: "bg-yellow-500",
  error: "bg-red-500",
};

function TraceRow({ entry }: { entry: AgentTraceEntry }) {
  const ms =
    new Date(entry.completed_at).getTime() - new Date(entry.started_at).getTime();
  return (
    <div className="flex items-start gap-3 text-sm">
      <div
        className={cn(
          "mt-1.5 w-2 h-2 rounded-full shrink-0",
          statusColor[entry.status]
        )}
      />
      <div className="flex-1 min-w-0">
        <div className="flex gap-2 items-center">
          <span className="font-medium capitalize">
            {entry.agent_name.replace(/_/g, " ")}
          </span>
          <span className="text-xs text-muted-foreground ml-auto shrink-0">
            {ms}ms
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate">
          {entry.output_summary}
        </p>
      </div>
    </div>
  );
}

interface Props {
  result: OrchestrationResult | null;
  loading?: boolean;
}

export function AgentTracePanel({ result, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">🤖 Agent Execution Trace</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }
  if (!result) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          🤖 Agent Execution Trace
          <span className="ml-auto text-xs text-muted-foreground font-normal">
            {result.total_duration_ms}ms total
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {result.agent_trace.map((t, i) => (
          <TraceRow key={i} entry={t} />
        ))}
        {result.summary && (
          <div className="mt-3 p-3 bg-muted rounded-md text-xs leading-relaxed">
            <p className="font-semibold mb-1">Executive Summary</p>
            <p>{result.summary}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
