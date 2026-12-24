import { ChevronDownIcon } from "lucide-react";
import { ErrorNote } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { AiConsentState } from "./use-ai-consent";
import { day } from "./format";

function PolicyText({ retentionDays }: { retentionDays: number }) {
  return (
    <div className="flex flex-col gap-3">
      <p>
        After a model request is admitted, your submitted prompts and context can be sent to the
        configured model provider. We do not automatically add your account email; content you
        submit may contain identifying information. Successful exchanges are sealed with
        AES-256-GCM, bound to your account, and assigned a {retentionDays}-day expiry. The server
        deletes expired audits at startup and every 24 hours while it runs. You can inspect, export,
        and delete your available audits. Allowlisted administrators with a linked Google or Apple
        account can review and delete available audits with a stated reason; those actions are
        logged. A model reply is shown only after its sealed audit is stored.
      </p>
      <p className="text-muted-foreground">
        Consent is checked when a request is admitted. Withdrawal blocks future admissions; it does
        not cancel requests already admitted or sent.
      </p>
    </div>
  );
}

export function AiConsentPanel({
  consent,
  busy = false,
}: {
  consent: AiConsentState;
  busy?: boolean;
}) {
  const { status } = consent;
  const accepted = status?.consent.accepted ?? false;
  const policy = <PolicyText retentionDays={status?.policy.retentionDays ?? 365} />;
  const notes = (
    <>
      {consent.reason ? <p className="text-muted-foreground">{consent.reason}</p> : null}
      {consent.error ? (
        <ErrorNote
          onRetry={() => void consent.refresh()}
          retryLabel="Retry policy"
          disabled={consent.loading}
        >
          {consent.error}
        </ErrorNote>
      ) : null}
    </>
  );
  const audits = (
    <Button asChild variant="ghost" size={accepted ? "sm" : "default"}>
      <a href="/console">My audits in Console</a>
    </Button>
  );
  return (
    <Card size={accepted ? "sm" : "default"}>
      <CardHeader>
        <CardTitle>
          <h2>AI transmission and audit policy</h2>
        </CardTitle>
        <CardDescription className="break-words">
          Policy {status?.consent.policyVersion ?? "not loaded"},{" "}
          {status?.llm.model ? `${status.llm.provider} / ${status.llm.model}` : "no model loaded"}
        </CardDescription>
        {accepted ? (
          <CardAction>
            <Badge variant="outline" className="text-success">
              Accepted
              {status?.consent.consentedAt ? ` ${day(status.consent.consentedAt)}` : ""}
            </Badge>
          </CardAction>
        ) : null}
      </CardHeader>
      {accepted ? (
        // Already agreed to: the full text stays one click away instead of filling the page.
        <CardContent className="flex flex-col gap-3">
          <Collapsible className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CollapsibleTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="group/policy">
                  Read the policy
                  <ChevronDownIcon
                    data-icon="inline-end"
                    className="transition-transform group-data-[state=open]/policy:rotate-180"
                  />
                </Button>
              </CollapsibleTrigger>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || consent.loading}
                onClick={() => void consent.withdraw()}
              >
                Withdraw consent
              </Button>
              {audits}
            </div>
            <CollapsibleContent className="max-w-[80ch]">{policy}</CollapsibleContent>
          </Collapsible>
          {notes}
        </CardContent>
      ) : (
        <>
          <CardContent className="flex max-w-[84ch] flex-col gap-4">
            {policy}
            {notes}
          </CardContent>
          <CardFooter className="flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || consent.loading || !status}
              onClick={() => void consent.accept()}
            >
              Accept AI audit policy
            </Button>
            {audits}
          </CardFooter>
        </>
      )}
    </Card>
  );
}
