"use client";
import { RemediationPlan } from "@/lib/types";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  plan: RemediationPlan | null;
  loading?: boolean;
}

function ActionList({ actions, empty }: { actions: string[]; empty: string }) {
  if (actions.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{empty}</p>;
  }
  return (
    <ol className="space-y-1.5">
      {actions.map((a, i) => (
        <li key={i} className="flex gap-2 text-sm">
          <span className="font-bold text-muted-foreground shrink-0">{i + 1}.</span>
          <span>{a}</span>
        </li>
      ))}
    </ol>
  );
}

export function RemediationPanel({ plan, loading }: Props) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Remediation Plan</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }
  if (!plan) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">🔧 Remediation Plan</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="immediate">
          <TabsList className="mb-3">
            <TabsTrigger value="immediate">
              Immediate ({plan.immediate_actions.length})
            </TabsTrigger>
            <TabsTrigger value="short">
              Short-term ({plan.short_term_actions.length})
            </TabsTrigger>
            <TabsTrigger value="long">
              Long-term ({plan.long_term_actions.length})
            </TabsTrigger>
          </TabsList>
          <TabsContent value="immediate">
            <ActionList actions={plan.immediate_actions} empty="No immediate actions required" />
          </TabsContent>
          <TabsContent value="short">
            <ActionList actions={plan.short_term_actions} empty="No short-term actions" />
          </TabsContent>
          <TabsContent value="long">
            <ActionList actions={plan.long_term_actions} empty="No long-term actions" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
