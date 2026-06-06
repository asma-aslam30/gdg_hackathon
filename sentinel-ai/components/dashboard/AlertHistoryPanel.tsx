"use client";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/lib/types";
import { api } from "@/lib/api";
import { Mail, MessageSquare, Bell } from "lucide-react";
import { cn } from "@/lib/utils";

const icons = {
  email: Mail,
  whatsapp: MessageSquare,
  browser: Bell,
} as const;

const sevBg: Record<string, string> = {
  "SEV-3": "bg-gray-50 border-gray-200",
  "SEV-2": "bg-yellow-50 border-yellow-200",
  "SEV-1": "bg-orange-50 border-orange-200",
  CRITICAL: "bg-red-50 border-red-300",
};

export function AlertHistoryPanel() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    // Seed existing alerts from the store on mount
    api.getAlerts().then(({ alerts: existing }) => {
      if (existing.length > 0) {
        setAlerts(existing.slice().reverse()); // newest first
      }
    }).catch(() => {});

    // Subscribe to new alerts via SSE
    const es = new EventSource("/api/alerts/stream");
    esRef.current = es;
    es.onmessage = (e) => {
      try {
        const alert = JSON.parse(e.data) as Alert;
        setAlerts((prev) => [alert, ...prev].slice(0, 50));
      } catch {
        // ignore malformed events
      }
    };
    return () => {
      es.close();
      esRef.current = null;
    };
  }, []);

  if (alerts.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        No alerts dispatched yet. Upload logs and analyse to trigger alerts.
      </p>
    );
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {alerts.map((a) => {
        const Icon = icons[a.channel as keyof typeof icons] ?? Bell;
        return (
          <div
            key={a.alert_id}
            className={cn(
              "shrink-0 border rounded-lg p-3 min-w-[180px] text-xs",
              sevBg[a.severity] ?? "bg-card border-border"
            )}
          >
            <div className="flex items-center gap-1.5 mb-1">
              <Icon size={12} />
              <span className="font-semibold uppercase">{a.channel}</span>
              <span
                className={cn(
                  "ml-auto font-bold",
                  a.status === "sent" ? "text-green-600" : "text-red-500"
                )}
              >
                {a.status}
              </span>
            </div>
            <p className="font-bold">{a.severity}</p>
            <p className="text-muted-foreground">
              {new Date(a.dispatched_at).toLocaleTimeString()}
            </p>
          </div>
        );
      })}
    </div>
  );
}
