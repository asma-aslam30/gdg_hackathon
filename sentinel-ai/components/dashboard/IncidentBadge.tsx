import { SpikeClassification, SeverityLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

const classColors: Record<SpikeClassification, string> = {
  POSITIVE_SPIKE: "bg-green-100 text-green-800",
  NEGATIVE_SPIKE: "bg-red-100 text-red-800",
  SUSPICIOUS_SPIKE: "bg-yellow-100 text-yellow-800",
};

const severityColors: Record<SeverityLevel, string> = {
  "SEV-3": "bg-gray-100 text-gray-600",
  "SEV-2": "bg-yellow-100 text-yellow-700",
  "SEV-1": "bg-orange-100 text-orange-700",
  "CRITICAL": "bg-red-600 text-white animate-pulse",
};

const classLabels: Record<SpikeClassification, string> = {
  POSITIVE_SPIKE: "Positive",
  NEGATIVE_SPIKE: "Negative",
  SUSPICIOUS_SPIKE: "Suspicious",
};

interface IncidentBadgeProps {
  classification: SpikeClassification;
  severity?: SeverityLevel | null;
  showSeverity?: boolean;
}

export default function IncidentBadge({ classification, severity, showSeverity = true }: IncidentBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", classColors[classification])}>
        {classLabels[classification]}
      </span>
      {showSeverity && severity && (
        <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", severityColors[severity])}>
          {severity}
        </span>
      )}
    </span>
  );
}
