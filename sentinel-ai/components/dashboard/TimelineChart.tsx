"use client";
import { ClassifiedSpike, LogEntry } from "@/lib/types";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";

interface Props {
  spike: ClassifiedSpike | null;
  logEntries?: LogEntry[];
}

export function TimelineChart({ spike, logEntries = [] }: Props) {
  if (!spike) return null;

  const data = logEntries
    .filter((e) => e.service_name === spike.service_name)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((e) => ({
      t: new Date(e.timestamp).toLocaleTimeString(),
      rc: e.request_count,
      er: Math.round(e.error_rate * 1000) / 10,
      lat: e.latency_ms,
    }));

  const spikeTime = new Date(spike.timestamp).toLocaleTimeString();

  const refColor =
    spike.classification === "NEGATIVE_SPIKE"
      ? "#ef4444"
      : spike.classification === "SUSPICIOUS_SPIKE"
      ? "#f59e0b"
      : "#22c55e";

  // If no data, show a placeholder with just the spike point
  if (data.length === 0) {
    return (
      <div className="h-36 flex items-center justify-center text-sm text-muted-foreground bg-muted/30 rounded-lg border border-dashed">
        <span>No time-series data available for <strong>{spike.service_name}</strong></span>
      </div>
    );
  }

  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="t" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
          <ReferenceLine x={spikeTime} stroke={refColor} strokeDasharray="4 2" label={{ value: "Spike", fontSize: 10, fill: refColor }} />
          <Line type="monotone" dataKey="rc" stroke="#3b82f6" dot={false} strokeWidth={1.5} name="Requests" />
          <Line type="monotone" dataKey="er" stroke="#ef4444" dot={false} strokeWidth={1.5} name="Error %" />
          <Line type="monotone" dataKey="lat" stroke="#f59e0b" dot={false} strokeWidth={1.5} name="Latency ms" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
