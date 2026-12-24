import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, useHydrated } from "@/framework/router";
import { toast } from "sonner";
import { LinkItem, NextUp, PageHero, Section } from "@/components/site";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Turnstile, type TurnstileHandle } from "@/components/turnstile";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import {
  getTurnstileConfig,
  INQUIRY_LIMITS,
  sendInquiry,
  TOPICS,
  type TurnstileConfig,
} from "@/lib/inquiries";
import {
  contactSearch,
  contactOutcomeMessage,
  readReceipts,
  receiptLabel,
  saveContactReceipt,
  submitContact,
  type InquiryReceipt,
} from "@/lib/contact-context";
import { readStore, writeStore } from "@/lib/local-store";
import { pageHead } from "@/lib/seo";
import { track } from "@/lib/telemetry";
import { staticSite } from "@/lib/static-site";
import { site } from "@/lib/site-identity";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead(
      "Contact — MLAI",
      "Discuss an MLAI engineering scope. The static preview requests an email draft; a configured server can accept an inquiry through the form.",
    ),
  validateSearch: contactSearch,
  component: ContactPage,
});

/** Local drafts, accepted receipts and delivery-unknown legacy copies (max 20). */
const KEY = "mlai-inquiries";

function ContactPage() {
  const { service } = contactSearch(Route.useSearch());
  const { user } = useCurrentUserState();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>(service ? "Services" : "Quesar");
  const [selectedService, setSelectedService] = useState(service ?? "");
  const [previousService, setPreviousService] = useState(service);
  if (service !== previousService) {
    setPreviousService(service);
    setSelectedService(service ?? "");
  }
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState<InquiryReceipt[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [receiptPersisted, setReceiptPersisted] = useState(false);
  // The static build has no server to ask: Turnstile is off from the start.
  const [turnstile, setTurnstile] = useState<TurnstileConfig | "loading" | "unreachable">(() =>
    staticSite ? { state: "off" } : "loading",
  );
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const turnstileRef = useRef<TurnstileHandle>(null);
  const onTurnstileError = useCallback(() => setTurnstileFailed(true), []);

  // Local receipts and the signed-in user's name/email are client-only: the
  // server render and the hydration pass leave them empty, then the first
  // client render after hydration fills them in (adjusted during render).
  const hydrated = useHydrated();
  const [receiptsLoaded, setReceiptsLoaded] = useState(false);
  if (hydrated && !receiptsLoaded) {
    setReceiptsLoaded(true);
    setSaved(readReceipts(readStore<unknown>(KEY, [])));
  }
  // Prefill from the account while a field is empty (as before, a field cleared
  // while signed in refills).
  if (hydrated && user) {
    if (!name && user.displayName) setName(user.displayName);
    if (!email && user.primaryEmail) setEmail(user.primaryEmail);
  }

  useEffect(() => {
    if (staticSite) return;
    let cancelled = false;
    getTurnstileConfig()
      .then((config) => {
        if (!cancelled) setTurnstile(config);
      })
      .catch(() => {
        if (!cancelled) setTurnstile("unreachable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const needsToken = typeof turnstile === "object" && turnstile.state === "ready";
  // Also blocked until hydration: the prerendered static page must not offer a
  // live submit button before the form handler is attached.
  const blocked =
    !hydrated ||
    turnstile === "loading" ||
    turnstile === "unreachable" ||
    (typeof turnstile === "object" && turnstile.state === "misconfigured") ||
    (needsToken && !turnstileToken);

  const blockedReason =
    typeof turnstile === "object" && turnstile.state === "misconfigured"
      ? "Bot verification is misconfigured on this site, so inquiries cannot be sent right now."
      : turnstile === "unreachable"
        ? "The server is unreachable, so inquiries cannot be sent right now. Reload to retry."
        : needsToken && turnstileFailed
          ? "The bot check could not load. Allow challenges.cloudflare.com, then reload the page."
          : null;

  function keepReceipt(receipt: InquiryReceipt) {
    const result = saveContactReceipt(receipt, saved, (receipts) => writeStore(KEY, receipts));
    setSaved(result.receipts);
    setReceiptPersisted(result.persisted);
    setStatus(result.status);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = message.trim();
    const inquiryMessage = selectedService.trim()
      ? `Service: ${selectedService.trim()}\n\n${trimmed}`
      : trimmed;
    if (!trimmed || blocked || status === "saving") return;
    if (inquiryMessage.length > INQUIRY_LIMITS.messageMax) {
      setStatus("error");
      setError(
        `Keep your service context and message under ${INQUIRY_LIMITS.messageMax} characters.`,
      );
      return;
    }
    setStatus("saving");
    setError("");
    track("inquiry_submit");
    if (staticSite) {
      const subject = encodeURIComponent(
        `[${topic}] Inquiry from ${name.trim() || "the Quesar site"}`,
      );
      const body = encodeURIComponent(`${inquiryMessage}\n\n— ${name.trim()} <${email.trim()}>`);
      window.location.href = `mailto:${site.contact.email}?subject=${subject}&body=${body}`;
      const draft: InquiryReceipt = {
        delivery: "draft",
        id: crypto.randomUUID(),
        name: name.trim(),
        email: email.trim(),
        topic,
        message: inquiryMessage,
        created: Date.now(),
      };
      keepReceipt(draft);
      toast.success(`Opening your email app to send this to ${site.contact.email}.`);
      return;
    }
    const result = await submitContact(
      { name, email, company: "", topic, message: inquiryMessage, turnstileToken },
      (data) => sendInquiry({ data }),
    );
    // Turnstile tokens are single-use: always start the next attempt fresh.
    if (needsToken) turnstileRef.current?.reset();
    if (!result.ok) {
      setStatus("error");
      setError(result.error);
      toast.error(result.error);
      return;
    }
    track("inquiry_success");
    const inquiry: InquiryReceipt = {
      delivery: "accepted",
      id: crypto.randomUUID(),
      name: name.trim(),
      email: email.trim(),
      topic,
      message: inquiryMessage,
      created: Date.now(),
    };
    keepReceipt(inquiry);
    setMessage("");
    toast.success("Inquiry accepted by the site.");
  }

  return (
    <>
      <PageHero
        title="Discuss your project."
        lede={
          staticSite
            ? `This static preview has no server, so submitting requests an email draft addressed to ${site.contact.email}. A local copy is saved when device storage is available; delivery is unconfirmed. For architecture questions, the pages themselves are the public path.`
            : "The server accepts and stores your inquiry with this site; if you are signed in, it is linked to your account. A local receipt records acceptance when device storage is available. For architecture questions, the pages themselves are the public path."
        }
      />
      <Section>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Card className="text-base [--card-spacing:--spacing(6)]">
            <CardContent>
              <form onSubmit={onSubmit}>
                <FieldGroup>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="contact-name">Name</FieldLabel>
                      <Input
                        id="contact-name"
                        disabled={status === "saving"}
                        required
                        minLength={INQUIRY_LIMITS.nameMin}
                        maxLength={INQUIRY_LIMITS.nameMax}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="contact-email">Email</FieldLabel>
                      <Input
                        id="contact-email"
                        disabled={status === "saving"}
                        type="email"
                        required
                        maxLength={INQUIRY_LIMITS.emailMax}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="email"
                      />
                    </Field>
                  </div>
                  <Field>
                    <FieldLabel htmlFor="contact-service">
                      Service or project context (optional)
                    </FieldLabel>
                    <Input
                      id="contact-service"
                      disabled={status === "saving"}
                      value={selectedService}
                      maxLength={120}
                      onChange={(event) => setSelectedService(event.target.value)}
                      aria-describedby="contact-service-hint"
                    />
                    <FieldDescription id="contact-service-hint">
                      Edit this context to describe the scope you need. It is included with your
                      message.
                    </FieldDescription>
                  </Field>
                  <FieldSet>
                    <FieldLegend variant="label">Topic</FieldLegend>
                    <RadioGroup
                      disabled={status === "saving"}
                      className="flex flex-wrap gap-x-6 gap-y-3"
                      value={topic}
                      onValueChange={(value) => setTopic(value as (typeof TOPICS)[number])}
                      aria-label="Topic"
                    >
                      {TOPICS.map((item) => {
                        const id = `contact-topic-${item.toLowerCase().replaceAll(/\W+/g, "-")}`;
                        return (
                          <Field key={item} orientation="horizontal" className="w-auto">
                            <RadioGroupItem id={id} value={item} />
                            <FieldLabel htmlFor={id} className="font-normal">
                              {item}
                            </FieldLabel>
                          </Field>
                        );
                      })}
                    </RadioGroup>
                  </FieldSet>
                  <Field>
                    <FieldLabel htmlFor="contact-message">Message</FieldLabel>
                    <Textarea
                      id="contact-message"
                      disabled={status === "saving"}
                      required
                      minLength={INQUIRY_LIMITS.messageMin}
                      maxLength={INQUIRY_LIMITS.messageMax}
                      value={message}
                      onChange={(event) =>
                        setMessage(event.target.value.slice(0, INQUIRY_LIMITS.messageMax))
                      }
                      className="min-h-40"
                    />
                  </Field>
                  {needsToken ? (
                    <Turnstile
                      ref={turnstileRef}
                      siteKey={turnstile.siteKey}
                      action="inquiry"
                      onTokenChange={setTurnstileToken}
                      onLoadError={onTurnstileError}
                    />
                  ) : null}
                  {blockedReason ? (
                    <Alert variant="destructive">
                      <CircleAlertIcon />
                      <AlertDescription>{blockedReason}</AlertDescription>
                    </Alert>
                  ) : null}
                  {status === "error" && error ? (
                    <Alert variant="destructive">
                      <CircleAlertIcon />
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  ) : null}
                  {status === "done" ? (
                    <Alert role="status">
                      <CircleCheckIcon />
                      <AlertDescription>
                        {contactOutcomeMessage(staticSite ? "draft" : "accepted", receiptPersisted)}
                      </AlertDescription>
                    </Alert>
                  ) : null}
                  <Button
                    type="submit"
                    size="lg"
                    className="self-start"
                    disabled={status === "saving" || blocked}
                  >
                    {status === "saving"
                      ? "Sending…"
                      : staticSite
                        ? "Open email draft"
                        : "Send inquiry"}
                  </Button>
                </FieldGroup>
              </form>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-10">
            <div className="flex flex-col gap-4">
              <h2 className="text-xl">Direct paths</h2>
              <ul className="flex flex-col gap-2 text-lg">
                <li>
                  <a
                    href={`mailto:${site.contact.email}`}
                    className="break-words text-link underline underline-offset-4"
                  >
                    {site.contact.email}
                  </a>
                </li>
                <li>
                  <a
                    href={`tel:${site.contact.phoneInternational}`}
                    className="text-link underline underline-offset-4"
                  >
                    {site.contact.phone}
                  </a>
                </li>
              </ul>
              <ul className="flex flex-col gap-3">
                <li>
                  <LinkItem
                    to="/services"
                    title="Services"
                    body="Audit, design, build, harden — engagement first."
                  />
                </li>
                <li>
                  <LinkItem
                    to="/source"
                    title="Source catalog"
                    body="Selected repositories and source references, described on this site."
                  />
                </li>
                <li>
                  <LinkItem
                    to="/apps"
                    title="Apps"
                    body="Preview app surfaces and inspect their setup requirements."
                  />
                </li>
              </ul>
            </div>
            {saved.length ? (
              <div className="flex flex-col gap-3">
                <h2 className="text-xl">Kept on this device</h2>
                <ul className="divide-y border-y">
                  {saved.slice(0, 5).map((item) => (
                    <li key={item.id} className="flex flex-col gap-1 py-3">
                      <p className="text-sm text-muted-foreground">
                        {receiptLabel(item.delivery)} · {item.topic} ·{" "}
                        {new Date(item.created).toISOString().slice(0, 10)}
                      </p>
                      <p className="line-clamp-3">{item.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-10">
          <NextUp
            items={[
              {
                to: "/developers",
                label: "Developers",
                body: "Repository catalog, source references, and setup gates.",
              },
              {
                to: "/services",
                label: "Services",
                body: "If you need an engagement, start there.",
              },
            ]}
          />
        </div>
      </Section>
    </>
  );
}
