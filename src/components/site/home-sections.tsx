import { Link } from "@/framework/router";
import { Button } from "@/components/ui/button";
import {
  homeBoundaries,
  homeDocsDoors,
  homeProductBoundary,
  homeRequestPath,
} from "@/lib/mlai/pages";
import { CopyGrid, LinkItem } from "./catalog";
import { Section } from "./section";
import { StatusBadge } from "./status-badge";

/**
 * Platform sections: control plane, request path, product boundary and docs
 * doors. The copy says what quesar implements; steps still being built carry
 * an "In development" badge rather than reading as shipping.
 */

export function HomeControlPlane() {
  return (
    <>
      <Section
        id="control-plane"
        title="Configured console Chat: three boundaries."
        lede="The server-side console Chat path checks identity, provider configuration, and audit storage within one request. Broader runtime control-plane work has separate status and acceptance requirements."
      >
        <CopyGrid items={homeBoundaries} columns="lg:grid-cols-3" />
      </Section>
      <Section
        id="request-path"
        title="Five checks for console Chat."
        lede="In the configured server console Chat path, authenticate, consent, generate, encrypt, and store the audit before returning the reply. These checks are implemented in source. The static preview has no server chat, and live deployment acceptance requires separate evidence."
      >
        <ol className="divide-y border-y">
          {homeRequestPath.map((step, index) => (
            <li
              key={step.n}
              className="grid grid-cols-[2rem_1fr] gap-x-4 gap-y-2 py-6 md:grid-cols-[2rem_2fr_3fr]"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-muted text-sm font-medium tabular-nums">
                {index + 1}
              </span>
              <div className="flex flex-col items-start gap-2 pt-0.5">
                <h3 className="text-lg">{step.title}</h3>
                <StatusBadge status={step.status} />
              </div>
              <p className="col-start-2 max-w-2xl text-muted-foreground md:col-start-3">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
        <Button asChild variant="outline" className="mt-8">
          <Link to="/security">Inspect the security model</Link>
        </Button>
      </Section>
    </>
  );
}

export function HomeProductBoundary() {
  return (
    <Section
      id="product-boundary"
      title="An experimental local builder."
      lede="The Quasar browser client pairs with an operator-owned service that scaffolds Next.js projects and uses a configured provider for generation. Live provider generation remains unverified. ABI, WDBX, and Abbey have separate source and integration boundaries."
    >
      <CopyGrid items={homeProductBoundary} />
      <h3 className="mt-14 text-xl">Start with the trust boundary.</h3>
      <ul className="mt-5 grid gap-3 lg:grid-cols-3">
        {homeDocsDoors.map((door) => (
          <li key={door.href} className="flex">
            <LinkItem to={door.href} title={door.title} body={door.body} heading="h4" />
          </li>
        ))}
      </ul>
    </Section>
  );
}
