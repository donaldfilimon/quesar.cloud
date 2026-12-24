import {
  FolderOpenIcon,
  GlobeIcon,
  MessagesSquareIcon,
  PanelLeftIcon,
  PlusIcon,
  SettingsIcon,
  ShapesIcon,
  SquareTerminalIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, useRouterState } from "@/framework/router";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { staticSite } from "@/lib/static-site";
import { cn } from "@/lib/utils";

type Destination = Readonly<{ to: string; label: string; icon: LucideIcon }>;

const quasar = {
  label: "Quasar",
  items: [
    { to: "/quasar/sites", label: "Sites", icon: GlobeIcon },
    { to: "/quasar/new", label: "New site", icon: PlusIcon },
    { to: "/quasar/settings", label: "Settings", icon: SettingsIcon },
  ],
} satisfies { label: string; items: Destination[] };

const signedIn = [
  {
    label: "Work",
    items: [
      { to: "/dashboard", label: "Desk", icon: MessagesSquareIcon },
      { to: "/console", label: "Console", icon: SquareTerminalIcon },
      { to: "/studio", label: "Studio", icon: ShapesIcon },
      { to: "/console/workspace", label: "Connected files", icon: FolderOpenIcon },
    ],
  },
  quasar,
  { label: "Account", items: [{ to: "/profile", label: "Profile", icon: UserIcon }] },
] satisfies { label: string; items: Destination[] }[];

// The static site has no accounts, so only the pages that work there are listed.
const groups = staticSite ? [quasar] : signedIn;

function AppNav() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { setOpenMobile } = useSidebar();
  return groups.map((group) => (
    <SidebarGroup key={group.label}>
      <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {group.items.map((item) => {
            const active =
              pathname === item.to || (item.to === "/quasar/sites" && pathname === "/quasar/site");
            return (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton asChild isActive={active}>
                  <Link
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenMobile(false)}
                  >
                    <item.icon aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

/** Phones only: from `md` up the sidebar is always on screen. */
function SectionsButton() {
  const { toggleSidebar } = useSidebar();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="mb-2 self-start md:hidden"
      onClick={toggleSidebar}
    >
      <PanelLeftIcon data-icon="inline-start" />
      Sections
    </Button>
  );
}

/**
 * The frame every working screen shares: one sidebar, one compact header. It sits under
 * the site header, and the site footer hides itself while a sidebar is on the page.
 */
export function AppFrame({
  title,
  lede,
  actions,
  wide = false,
  children,
}: {
  title: string;
  lede?: string;
  actions?: ReactNode;
  /** For screens with their own side panel. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <SidebarProvider className="min-h-[calc(100svh-4rem)]">
      <Sidebar className="top-16 h-[calc(100svh-4rem)]">
        <SidebarContent className="py-2">
          <nav aria-label="App">
            <AppNav />
          </nav>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <div
          className={cn(
            "mx-auto flex w-full flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10",
            wide ? "max-w-7xl" : "max-w-5xl",
          )}
        >
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-2">
              <SectionsButton />
              <h1 className="text-2xl sm:text-3xl">{title}</h1>
              {lede ? <p className="max-w-[66ch] text-muted-foreground">{lede}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
          </header>
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
