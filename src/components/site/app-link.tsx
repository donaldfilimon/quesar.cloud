import { Link } from "@/framework/router";
import type { ComponentProps, ReactNode } from "react";
import { internalHref, isExternal } from "@/lib/internal";

export function AppLink({
  to,
  children,
  external = false,
  ...props
}: {
  to: string;
  children: ReactNode;
  external?: boolean;
} & Omit<ComponentProps<"a">, "href" | "children">) {
  const href = external ? to : internalHref(to);
  if (external || isExternal(href)) {
    return (
      <a href={href} {...props} rel="noreferrer">
        {children}
      </a>
    );
  }
  // Files such as /feed.xml are not router pages.
  if (/\.[a-z0-9]+$/i.test(href)) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href as never} {...props}>
      {children}
    </Link>
  );
}
