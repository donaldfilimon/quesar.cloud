// Ported from mlai `apps/mlai/lib/quasar-screens.tsx` (`QuasarSettings`) at b6f3686,
// with the `lib/sidecars.ts` health probe. Like mlai, the first paint shows no
// origin and the controls stay disabled until this device's setting is read.
import { useEffect, useState } from "react";
import { ServerIcon } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/app/confirm";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import {
  savePairing,
  hasPairing,
  clearPairing,
  forgetPairingLocally,
  getBaseUrl,
  hydrateOrigin,
  listSites,
  setBaseUrl,
  storedOrigin,
} from "@/lib/quasar/api";
import { quasarDefaultOrigin } from "@/lib/quasar/config";
import { DEFAULT_ORIGIN, ORIGIN_KEY } from "@/lib/quasar";
import { probeSidecar } from "@/lib/quasar/sidecars";
import { Notice, QuasarFrame, SecurityNote, ServiceUnreachable } from "./shared";
import { errorText, isUnreachable } from "./util";

type Health = "unknown" | "checking" | "available" | "unavailable";

const healthCopy: Record<Health, { label: string; tone: string }> = {
  unknown: { label: "Not checked", tone: "text-muted-foreground" },
  checking: { label: "Checking", tone: "text-muted-foreground" },
  available: { label: "Available", tone: "text-success" },
  unavailable: { label: "Not reachable", tone: "text-destructive" },
};

export function QuasarSettings() {
  const [token, setToken] = useState("");
  const [paired, setPaired] = useState(false);
  const [url, setUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [testError, setTestError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [deploymentDefault, setDeploymentDefault] = useState<string | null | undefined>(undefined);
  const [health, setHealth] = useState<Health>("unknown");

  useEffect(() => {
    let cancelled = false;
    hydrateOrigin().then(
      async (origin) => {
        const local = await storedOrigin();
        if (cancelled) return;
        setPaired(await hasPairing());
        setUrl(origin);
        setSaved(local);
        setReady(true);
        setHealth("checking");
        const result = await probeSidecar(`${origin}/health`);
        if (!cancelled) setHealth(result);
      },
      () => {
        if (!cancelled) setReady(true);
      },
    );
    quasarDefaultOrigin().then(
      (value) => {
        if (!cancelled) setDeploymentDefault(value);
      },
      () => {
        if (!cancelled) setDeploymentDefault(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function check(origin: string) {
    setHealth("checking");
    // Health reveals no site data and does not require pairing.
    setHealth(await probeSidecar(`${origin}/health`));
  }

  async function save(test: boolean) {
    if (!ready || pending) return;
    setPending(true);
    setMessage(null);
    setTestError(null);
    try {
      await setBaseUrl(url);
      if (token) {
        await savePairing(token);
        setToken("");
      }
      setPaired(await hasPairing());
      const origin = getBaseUrl();
      setUrl(origin);
      setSaved(await storedOrigin());
      if (test) {
        try {
          const sites = await listSites();
          setHealth("available");
          setMessage({
            tone: "ok",
            text: `Saved on this device. Connected: the service holds ${sites.length} site${sites.length === 1 ? "" : "s"}.`,
          });
        } catch (error) {
          setHealth("unavailable");
          setMessage({ tone: "ok", text: "Saved on this device." });
          setTestError(error);
        }
      } else {
        setMessage({ tone: "ok", text: "Saved on this device." });
        void check(origin);
      }
    } catch (error) {
      setMessage({ tone: "error", text: errorText(error) });
    } finally {
      setPending(false);
    }
  }

  const fallbackLabel =
    deploymentDefault === undefined
      ? "…"
      : deploymentDefault
        ? `${deploymentDefault} (QUASAR_SERVICE_ORIGIN)`
        : `${DEFAULT_ORIGIN} (QUASAR_SERVICE_ORIGIN is not set)`;

  const locked = !ready || pending;
  const state = healthCopy[health];

  return (
    <QuasarFrame
      title="Quasar settings"
      lede="Where this browser reaches the Quasar service. The setting is stored in this browser only; quesar.cloud keeps no copy."
    >
      <div className="flex max-w-3xl flex-col gap-6">
        <Item variant="outline">
          <ItemMedia variant="icon">
            {health === "checking" ? <Spinner /> : <ServerIcon aria-hidden="true" />}
          </ItemMedia>
          <ItemContent>
            <ItemTitle>
              Service
              <Badge variant="outline" className={state.tone} role="status">
                {state.label}
              </Badge>
            </ItemTitle>
            <ItemDescription className="font-mono break-all">
              {ready ? getBaseUrl() : "Reading this browser's setting"}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!ready || health === "checking"}
              onClick={() => void check(getBaseUrl())}
            >
              Check again
            </Button>
          </ItemActions>
        </Item>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(true);
          }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Connection</CardTitle>
              <CardDescription>
                The address of your service and the token that pairs this browser with it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field data-disabled={locked || undefined}>
                  <FieldLabel htmlFor="quasar-origin">Server base URL</FieldLabel>
                  <Input
                    id="quasar-origin"
                    value={url}
                    inputMode="url"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={ready ? DEFAULT_ORIGIN : ""}
                    disabled={locked}
                    onChange={(event) => {
                      setUrl(event.target.value);
                      setMessage(null);
                    }}
                  />
                  <FieldDescription>
                    An HTTP(S) origin only: scheme, host and port, no path or credentials. Use the
                    machine&apos;s LAN address when the service runs elsewhere.
                  </FieldDescription>
                </Field>
                <Field data-disabled={locked || undefined}>
                  <FieldLabel htmlFor="quasar-token">Pairing token</FieldLabel>
                  <Input
                    id="quasar-token"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                    disabled={locked}
                  />
                  <FieldDescription>
                    Saved explicitly in this browser for this exact service origin. Obtain the token
                    from the operator&apos;s protected pairing-token file.
                  </FieldDescription>
                </Field>
                {message ? (
                  message.tone === "error" ? (
                    <FieldError>{message.text}</FieldError>
                  ) : (
                    <p role="status" className="text-sm text-success">
                      {message.text}
                    </p>
                  )
                ) : null}
              </FieldGroup>
            </CardContent>
            <CardFooter className="flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={locked}
                onClick={() => void save(false)}
              >
                Save
              </Button>
              <Button type="submit" disabled={locked}>
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {pending ? "Connecting…" : "Save and test connection"}
              </Button>
            </CardFooter>
          </Card>
        </form>

        {testError ? (
          isUnreachable(testError) ? (
            <ServiceUnreachable origin={getBaseUrl()} error={testError} />
          ) : (
            <Notice tone="error" title="The service refused the request">
              <p>{errorText(testError)}</p>
            </Notice>
          )
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Pairing</CardTitle>
            <CardDescription>
              {paired
                ? "A credential is saved for the active origin."
                : "This origin is not paired."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ItemGroup className="gap-0">
              <Item className="px-0">
                <ItemContent className="min-w-56">
                  <ItemTitle>Forget on this browser</ItemTitle>
                  <ItemDescription className="line-clamp-none">
                    Removes the credential here. Open previews last until they expire or the service
                    restarts.
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={locked || !paired}
                    onClick={() => {
                      void forgetPairingLocally().then(() => {
                        setPaired(false);
                        setMessage({
                          tone: "ok",
                          text: "Local credential removed. Existing preview sessions remain until expiry or service restart.",
                        });
                      });
                    }}
                  >
                    Forget locally
                  </Button>
                </ItemActions>
              </Item>
              <ItemSeparator />
              <Item className="px-0">
                <ItemContent className="min-w-56">
                  <ItemTitle>Unpair</ItemTitle>
                  <ItemDescription className="line-clamp-none">
                    Removes the credential and ends every preview session now.
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Confirm
                    title="Unpair this browser?"
                    description="Removes the credential and ends every preview session now."
                    action="Unpair"
                    onConfirm={() => {
                      setPending(true);
                      clearPairing()
                        .then(
                          () => {
                            setPaired(false);
                            setMessage({
                              tone: "ok",
                              text: "Credential cleared and preview sessions revoked.",
                            });
                          },
                          (error) => setMessage({ tone: "error", text: errorText(error) }),
                        )
                        .finally(() => setPending(false));
                    }}
                  >
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={locked || !paired}
                    >
                      Unpair and revoke previews
                    </Button>
                  </Confirm>
                </ItemActions>
              </Item>
            </ItemGroup>
          </CardContent>
        </Card>

        <SecurityNote />

        <Accordion type="multiple">
          <AccordionItem value="reach">
            <AccordionTrigger>Reaching it from this site</AccordionTrigger>
            <AccordionContent>
              Requests go from your browser straight to the service. When this page is served over
              HTTPS, browsers treat <code>http://localhost</code> as trustworthy, but may block
              plain HTTP to other hosts as mixed content or ask before reaching your local network.
              Running this site locally avoids both.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="source">
            <AccordionTrigger>Which address is in use</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-3">
              <p>
                Saved on this device:{" "}
                <code className="break-all">
                  {!ready ? "…" : saved ? `${saved} (localStorage ${ORIGIN_KEY})` : "nothing saved"}
                </code>
              </p>
              <p>
                Used when nothing is saved: <code className="break-all">{fallbackLabel}</code>
              </p>
              <p>
                The check is a 1.5 s read of <code>/health</code>. It only reports whether this
                browser got an answer; it starts nothing.
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </QuasarFrame>
  );
}
