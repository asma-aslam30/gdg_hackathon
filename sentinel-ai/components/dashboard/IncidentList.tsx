"use client";

import { ClassifiedSpike } from "@/lib/types";
import IncidentBadge from "./IncidentBadge";
import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";

interface IncidentListProps {
  incidents: ClassifiedSpike[];
  selectedId: string | null;
  onSelect: (incident: ClassifiedSpike) => void;
}

export default function IncidentList({ incidents, selectedId, onSelect }: IncidentListProps) {
  if (incidents.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center h-48 text-muted-foreground">
        <AlertTriangle className="h-8 w-8 mb-2 opacity-30" />
        <p className="text-sm text-center">No incidents detected yet.<br/>Upload logs to begin.</p>
      </div>
    );
  }

  const sorted = [...incidents].sort((a, b) => b.z_score - a.z_score);

  return (
    <div>
      <div className="p-4 border-b">
        <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">
          Incidents ({incidents.length})
        </h2>
      </div>
      <ul className="divide-y">
        {sorted.map(incident => (
          <li
            key={incident.spike_id}
            onClick={() => onSelect(incident)}
            className={cn(
              "p-4 cursor-pointer hover:bg-accent transition-colors",
              selectedId === incident.spike_id && "bg-accent border-l-2 border-primary"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{incident.service_name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {new Date(incident.timestamp).toLocaleTimeString()} · Z={incident.z_score.toFixed(1)} · {incident.confidence_score}%
                </p>
              </div>
            </div>
            <div className="mt-2">
              <IncidentBadge classification={incident.classification} severity={incident.severity} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
