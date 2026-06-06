"use client";
import { BusinessImpactReport } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPKR, formatDuration } from "@/lib/utils";

interface Props {
  impact: BusinessImpactReport | null;
  loading?: boolean;
}

export function BusinessImpactCard({ impact, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Business Impact</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }
  if (!impact) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">💰 Business Impact</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-3 gap-3 text-center">
        <div>
          <p className="text-2xl font-bold text-red-600">
            {impact.users_affected_pct.toFixed(1)}%
          </p>
          <p className="text-xs text-muted-foreground">Users Affected</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-orange-600">
            {formatDuration(impact.estimated_downtime_minutes)}
          </p>
          <p className="text-xs text-muted-foreground">Downtime</p>
        </div>
        <div>
          <p className="text-lg font-bold text-red-700">
            {formatPKR(impact.revenue_loss_pkr)}
          </p>
          <p className="text-xs text-muted-foreground">Revenue Risk</p>
        </div>
        {impact.notes && (
          <p className="col-span-3 text-xs text-muted-foreground text-left">{impact.notes}</p>
        )}
      </CardContent>
    </Card>
  );
}
