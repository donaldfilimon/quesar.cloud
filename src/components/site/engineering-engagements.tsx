import { useEffect, useRef, useState } from "react";
import { Link } from "@/framework/router";
import { CircleAlertIcon, ReceiptTextIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentUserState, type CurrentUserState } from "@/lib/auth/use-current-user";
import { staticSite } from "@/lib/static-site";
import type { CommerceOrder } from "@/lib/commerce";
import { BulletList } from "./catalog";
import { ServerOnlyNotice } from "./server-only-notice";

export function EngineeringEngagements() {
  const { user, isPending } = useCurrentUserState();
  return (
    <EngineeringEngagementsForIdentity
      key={user ? `user:${user.id}` : "anonymous"}
      user={user}
      isPending={isPending}
    />
  );
}

function EngineeringEngagementsForIdentity({ user, isPending }: CurrentUserState) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [order, setOrder] = useState<CommerceOrder | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestKey = useRef<string | null>(null);
  const requestPending = useRef(false);

  async function requestInvoice() {
    if (requestPending.current || staticSite || !user) return;
    requestPending.current = true;
    setPending(true);
    setError(null);
    requestKey.current ??= crypto.randomUUID();
    try {
      const { createPilotOrder, getCommerceReadiness } = await import("@/lib/commerce");
      const readiness = await getCommerceReadiness();
      if (!active.current) return;
      if (!readiness.configured) {
        setError(
          "Online invoice requests are not configured. Contact us to agree scope and arrange your invoice.",
        );
        return;
      }
      const requested = await createPilotOrder({ data: { idempotencyKey: requestKey.current } });
      if (active.current) setOrder(requested);
    } catch {
      if (!active.current) return;
      setError(
        "The invoice request could not be confirmed. Retry this request or contact us to arrange the engagement.",
      );
    } finally {
      requestPending.current = false;
      if (active.current) setPending(false);
    }
  }

  return (
    <div id="engagements" className="flex scroll-mt-20 flex-col gap-10">
      <div className="flex max-w-3xl flex-col gap-4">
        <h2 className="text-2xl sm:text-3xl">Turn your next system into something inspectable.</h2>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Start with a defined engineering scope. Agree deliverables, access, and acceptance
          criteria before work begins.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="text-base [--card-spacing:--spacing(6)]">
          <CardHeader>
            <CardTitle>
              <h3 className="text-2xl">$2,500 USD / one month</h3>
            </CardTitle>
            <CardDescription className="text-base">Pilot engagement</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <p>
              A scoped engineering engagement for an AI workflow, retrieval path, or private
              deployment. Scope and delivery dates are agreed with you.
            </p>
            <BulletList
              columns="grid-cols-1"
              items={[
                "Agreed deliverables and acceptance criteria",
                "One month, with no automatic renewal",
                "Invoiced engagement; hosted model access is not included",
              ]}
            />
            {staticSite ? (
              <>
                <ServerOnlyNotice feature="Online invoice requests" compact />
                <p className="text-sm text-muted-foreground">
                  Contact us to agree the scope and arrange an invoice. Online payment collection is
                  not available on this site.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {user
                  ? null
                  : isPending
                    ? "Checking your account… "
                    : "Sign in to request an invoice, or contact us to agree your scope. "}
                Invoice requests require the configured server. Payment is arranged manually after
                scope agreement.
              </p>
            )}
            {error ? (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            {order ? (
              <Alert role="status">
                <ReceiptTextIcon />
                <AlertTitle>Invoice {order.invoiceNumber}</AlertTitle>
                <AlertDescription>
                  <p>
                    {order.status === "paid"
                      ? "Payment recorded"
                      : order.status === "cancelled"
                        ? "Invoice cancelled"
                        : "Awaiting payment · $2,500 USD. No payment has been collected."}
                  </p>
                  <Link to="/contact" search={{ service: `Pilot invoice ${order.invoiceNumber}` }}>
                    Arrange scope and payment
                  </Link>
                </AlertDescription>
              </Alert>
            ) : null}
          </CardContent>
          <CardFooter className="flex-wrap gap-3">
            <Button asChild>
              <Link to="/contact" search={{ service: "Pilot engineering engagement" }}>
                Discuss the Pilot
              </Link>
            </Button>
            {user && !staticSite ? (
              <Button
                type="button"
                variant="outline"
                disabled={pending || !!order}
                onClick={() => void requestInvoice()}
              >
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {pending
                  ? "Requesting invoice…"
                  : order
                    ? "Invoice requested"
                    : "Request a Pilot invoice"}
              </Button>
            ) : null}
          </CardFooter>
        </Card>
        <Card className="text-base [--card-spacing:--spacing(6)]">
          <CardHeader>
            <CardTitle>
              <h3 className="text-2xl">Built around your scope.</h3>
            </CardTitle>
            <CardDescription className="text-base">Platform engagement</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <p>
              For larger integration, hardening, and deployment work, define the architecture and
              delivery milestones together. Pricing follows the agreed scope.
            </p>
            <BulletList
              columns="grid-cols-1"
              items={[
                "Architecture and integration planning",
                "Operational and security acceptance criteria",
                "Custom pricing and invoicing",
              ]}
            />
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline">
              <Link to="/contact" search={{ service: "Platform engineering engagement" }}>
                Discuss a Platform engagement
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
