"use client";

import {
  BatteryFullIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  PanelLeftIcon,
  SignalIcon,
  SquarePenIcon,
  WifiIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppLink } from "@/components/site/app-link";
import "./abbey-app.css";
import {
  features,
  paneIds,
  placeGroups,
  tiles,
  type PaneId,
  type Place as PlaceInfo,
} from "@/lib/abbey-app/places";
import { release, site } from "@/lib/abbey-app/site";
import { Beta, Features, SearchField } from "./about";
import { BetaButton } from "./beta-button";
import { Canvas } from "./canvas";
import { ChatPanel } from "./chat-panel";
import { Code } from "./code";
import { openLink } from "./open-link";
import { useDemo } from "./use-demo";
import { Links, Memory, Personas } from "./library";
import { Mark } from "./mark";
import { Models } from "./models";
import { PlaceIcon } from "./place-icon";
import { Compute, Privacy, RelayPage } from "./system";
import { Today } from "./today";
import { Web } from "./web";
import { Chats, Projects, Studio } from "./work";

const panes: Record<PaneId, ReactNode> = {
  today: <Today />,
  chat: <ChatPanel />,
  web: <Web />,
  canvas: <Canvas />,
  code: <Code />,
  chats: <Chats />,
  projects: <Projects />,
  studio: <Studio />,
  memory: <Memory />,
  links: <Links />,
  personas: <Personas />,
  agents: <RelayPage page="agents" />,
  automations: <RelayPage page="automations" />,
  research: <RelayPage page="research" />,
  models: <Models />,
  compute: <Compute />,
  privacy: <Privacy />,
  features: <Features />,
  beta: <Beta />,
};

/** Opens a page. Its address is a real link, so it can be copied or opened in a new tab. */
function Place({
  id,
  className,
  children,
  label,
}: {
  id: PaneId;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  const { pane, go } = useDemo();
  return (
    <a
      href={`#${id}`}
      onClick={(event) => openLink(event, () => go(id))}
      className={className}
      aria-label={label}
      aria-current={pane === id ? "page" : undefined}
    >
      {children}
    </a>
  );
}

function Row({ place: { id, name, color, mark } }: { place: PlaceInfo }) {
  return (
    <li>
      <Place id={id} className="row">
        <span className="tile" data-color={color}>
          <PlaceIcon id={id} />
        </span>
        {name}
        {mark && <small>{mark}</small>}
      </Place>
    </li>
  );
}

function Sidebar() {
  const { model, newChat, messages, record, openChat } = useDemo();
  return (
    <div className="sidebar">
      <SearchField id="search" />
      <nav aria-label="Abbey app pages">
        <a
          href="#chat"
          className="new"
          onClick={(event) =>
            openLink(event, () => {
              if (messages.length) newChat();
              else openChat(record.id);
            })
          }
        >
          <SquarePenIcon /> New chat
        </a>
        <ul className="places">
          {tiles.map(({ id, name, color }) => (
            <li key={id}>
              <Place id={id}>
                <span className="tile" data-color={color}>
                  <PlaceIcon id={id} />
                </span>
                {name}
              </Place>
            </li>
          ))}
        </ul>
        {placeGroups.map(({ title, places }) => (
          <section key={title} aria-label={title}>
            <p>{title}</p>
            <ul>
              {places.map((place) => (
                <Row key={place.id} place={place} />
              ))}
            </ul>
          </section>
        ))}
        <section aria-label="This page">
          <p>This page</p>
          <ul>
            <Row place={features} />
            <Row place={{ id: "beta", name: release.title, color: "indigo", about: "" }} />
          </ul>
        </section>
      </nav>
      <Place id="models" className="model" label={`Model: ${model.name}. Choose another`}>
        <PlaceIcon id="models" />
        <span>
          <b>{model.name}</b>
          <small>{model.stays}</small>
        </span>
        <ChevronRightIcon className="more" />
      </Place>
    </div>
  );
}

const tabs: { id: PaneId; name: string }[] = [
  { id: "today", name: "Today" },
  { id: "chats", name: "Chats" },
  { id: "models", name: "Models" },
];

function Tabs() {
  return (
    <nav className="tabs" aria-label="Abbey app pages">
      <ul className="glass">
        {tabs.map(({ id, name }) => (
          <li key={id}>
            <Place id={id}>
              <PlaceIcon id={id} />
              {name}
            </Place>
          </li>
        ))}
        <li>
          <Place id="features">
            <LayoutGridIcon />
            More
          </Place>
        </li>
      </ul>
      <Place id="chat" className="glass" label="Chat">
        <SquarePenIcon />
      </Place>
    </nav>
  );
}

type View = "mac" | "iphone";

/** The app, drawn as a Mac window or an iPhone. Every place in it is a page of its own. */
export function AbbeyWindow() {
  const { pane, model, record, newChat } = useDemo();
  const [view, setView] = useState<View>("mac");
  const [showsSidebar, setShowsSidebar] = useState(true);
  const main = useRef<HTMLDivElement>(null);
  const shown = useRef(pane);

  // A page opens at its top, and a screen reader starts at its title. Typing in the search field keeps its place.
  useEffect(() => {
    if (shown.current === pane) return;
    shown.current = pane;
    const page = main.current?.querySelector<HTMLElement>(`#${pane}`);
    page?.scrollTo?.(0, 0);
    if (!document.activeElement?.matches(".search input"))
      page?.querySelector<HTMLElement>("[tabindex='-1']")?.focus({ preventScroll: true });
  }, [pane]);

  return (
    <div className="abbey-app desktop">
      <div className="menubar">
        <Mark />
        <b>{site.name}</b>
        <AppLink to={site.privacyUrl}>Privacy</AppLink>
        <AppLink to={site.supportUrl}>Support</AppLink>
        <fieldset className="switch">
          <legend className="sr-only">Show this page as</legend>
          {(["mac", "iphone"] as const).map((id) => (
            <label key={id}>
              <input type="radio" name="view" checked={view === id} onChange={() => setView(id)} />
              <span>{id === "mac" ? "Mac" : "iPhone"}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="frame" data-view={view}>
        <div className="app" data-sidebar={showsSidebar ? "shown" : "hidden"}>
          <div className="lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <Sidebar />
          <div className="window">
            <div className="status" aria-hidden="true">
              <b>9:41</b>
              <SignalIcon />
              <WifiIcon />
              <BatteryFullIcon />
            </div>
            <div className="toolbar">
              <button
                type="button"
                className="glass"
                aria-label="Sidebar"
                aria-pressed={showsSidebar}
                onClick={() => setShowsSidebar(!showsSidebar)}
              >
                <PanelLeftIcon />
              </button>
              {/* The other pages open with a large title of their own. */}
              <p>
                {pane === "chat" ? (
                  <>
                    <b>{record.title}</b>
                    <small>
                      {record.temporary ? "Not saved. " : ""}
                      {model.name}
                    </small>
                  </>
                ) : (
                  <b>
                    <Mark /> {site.name}
                  </b>
                )}
              </p>
              {pane === "chat" && (
                <button
                  type="button"
                  className="glass always"
                  aria-label="New chat"
                  onClick={() => newChat()}
                >
                  <SquarePenIcon />
                </button>
              )}
              <BetaButton className="min-h-9 px-4 text-[15px]" />
            </div>
            <div className="panes" ref={main}>
              {paneIds.map((id) => (
                <div key={id} id={id} className="pane" hidden={pane !== id}>
                  {panes[id]}
                </div>
              ))}
            </div>
            <Tabs />
          </div>
        </div>
      </div>
      <noscript>
        {/* Without scripts every page is laid out, one under another. */}
        <style>
          {
            ".abbey-app.desktop,.abbey-app :is(.frame,.app,.window,.panes,.pane){position:static!important;display:block!important;height:auto!important;overflow:visible!important}.abbey-app :is(.sidebar,.tabs,.switch,.lights,.status){display:none!important}"
          }
        </style>
      </noscript>
    </div>
  );
}
