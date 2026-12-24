import { Link } from "@/framework/router";
import type { ReactNode } from "react";
import { ErrorNote, LoadingRows } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import type { BillingPlansResult } from "@/lib/billing";

export type BillingState =
  { kind: "loading" } | { kind: "error" } | { kind: "loaded"; result: BillingPlansResult };

/**
 * Plans and checkout. With no usable payment link there are no plans to show,
 * only the "not configured" card: nothing here is a sample catalog.
 */
export function BillingCard({
  state,
  pendingPlan,
  message,
  onCheckout,
}: {
  state: BillingState;
  pendingPlan: string | null;
  message: { error: string; nextStep?: string } | null;
  onCheckout: (planId: string) => void;
}) {
  if (state.kind === "loading") {
    return (
      <BillingShell>
        <LoadingRows label="Loading billing…" rows={1} />
      </BillingShell>
    );
  }
  if (state.kind === "error") {
    return (
      <BillingShell>
        <ErrorNote>Billing status could not be loaded. Try again in a moment.</ErrorNote>
      </BillingShell>
    );
  }
  const { result } = state;
  if (!result.configured) {
    return (
      <BillingShell>
        <div className="flex flex-col gap-1">
          <h3 className="text-sm">Billing is not configured yet</h3>
          <p className="text-muted-foreground">
            {result.reason === "misconfigured"
              ? "The checkout link in this deployment is not a usable https payment link, so no plan can be purchased here."
              : "This deployment has no checkout link, so no plan can be purchased here."}{" "}
            To talk about a pilot,{" "}
            <Link to="/contact" className="text-link">
              contact us
            </Link>
            .
          </p>
        </div>
      </BillingShell>
    );
  }
  return (
    <BillingShell>
      <div className="flex flex-col gap-4">
        <ul className="divide-y">
          {result.plans.map((plan) => (
            <li key={plan.id}>
              <Item className="px-0">
                <ItemContent>
                  <ItemTitle>
                    <h3 className="text-sm">{plan.name}</h3>
                    <span className="font-normal text-muted-foreground">{plan.price}</span>
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none">{plan.description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  {plan.id === "pilot" ? (
                    <Button
                      type="button"
                      disabled={pendingPlan !== null}
                      onClick={() => onCheckout(plan.id)}
                    >
                      {pendingPlan === plan.id ? "Opening checkout…" : "Start checkout"}
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to="/contact">Contact sales</Link>
                    </Button>
                  )}
                </ItemActions>
              </Item>
            </li>
          ))}
        </ul>
        {message ? (
          <ErrorNote>
            {message.error}
            {message.nextStep ? ` ${message.nextStep}` : ""}
          </ErrorNote>
        ) : null}
      </div>
    </BillingShell>
  );
}

function BillingShell({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Plans</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
