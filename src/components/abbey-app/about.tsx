"use client";

import { AppLink } from "@/components/site/app-link";
import {
  AppWindowIcon,
  AudioLinesIcon,
  CalendarIcon,
  ChevronRightIcon,
  EyeOffIcon,
  ImageIcon,
  LayoutGridIcon,
  LayoutPanelLeftIcon,
  LockIcon,
  PaperclipIcon,
  PencilIcon,
  PinIcon,
  PlugIcon,
  SearchIcon,
  UsersIcon,
  WandSparklesIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { cannot, needs, search, unfinished, type FeatureIcon } from "@/lib/abbey-app/content";
import { placeGroups, places, tiles, type Color } from "@/lib/abbey-app/places";
import { release, site } from "@/lib/abbey-app/site";
import { abbeyApp } from "@/lib/mlai/categories/abbey-app";
import { AppIcon } from "./app-icon";
import { BetaButton } from "./beta-button";
import { openLink } from "./open-link";
import { useDemo } from "./use-demo";
import { Heading, PageTitle, Rows, Tag } from "./parts";
import { PlaceIcon } from "./place-icon";

const icons: Record<FeatureIcon, [LucideIcon, Color]> = {
  voice: [AudioLinesIcon, "blue"],
  edit: [PencilIcon, "indigo"],
  files: [PaperclipIcon, "teal"],
  pictures: [ImageIcon, "green"],
  opinions: [UsersIcon, "purple"],
  connectors: [PlugIcon, "gray"],
  calendar: [CalendarIcon, "orange"],
  workspaces: [LayoutPanelLeftIcon, "indigo"],
  look: [WandSparklesIcon, "pink"],
  widgets: [LayoutGridIcon, "teal"],
  quick: [AppWindowIcon, "cyan"],
  pin: [PinIcon, "yellow"],
  temporary: [EyeOffIcon, "gray"],
  lock: [LockIcon, "gray"],
};

const pageName = (id: string) =>
  id === "beta"
    ? release.title
    : id === "features"
      ? "All of Abbey"
      : (places.find((place) => place.id === id)?.name ?? "");

export function SearchField({ id }: { id: string }) {
  const { query, setQuery, go } = useDemo();
  return (
    <search className="search">
      <SearchIcon />
      <input
        id={id}
        type="text"
        value={query}
        aria-label="Search all of Abbey"
        placeholder="Search"
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => {
          setQuery(event.target.value);
          go("features");
        }}
      />
      {query && (
        <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
          <XIcon />
        </button>
      )}
    </search>
  );
}

function PlaceList() {
  const { go } = useDemo();
  return (
    <div className="only-phone">
      {[{ title: "Places", places: tiles }, ...placeGroups].map(({ title, places: list }) => (
        <section key={title}>
          <Heading>{title}</Heading>
          <ul className="form found">
            {list.map(({ id, name, about, color, mark }) => (
              <li key={id}>
                <a href={`#${id}`} onClick={(event) => openLink(event, () => go(id))}>
                  <span className="tile" data-color={color}>
                    <PlaceIcon id={id} />
                  </span>
                  <span>
                    <b>{name}</b>
                    {mark && (
                      <>
                        {" "}
                        <Tag>{mark}</Tag>
                      </>
                    )}
                    <small>{about}</small>
                  </span>
                  <ChevronRightIcon className="more" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function Features() {
  const { query, go } = useDemo();
  const { features, elsewhere } = search(query);
  const searching = query.trim() !== "";
  const found = features.length + elsewhere.length;
  return (
    <div className="page">
      <PageTitle
        live
        lead={
          !searching
            ? "The rest of what the app does, and what a web page can’t show you."
            : found
              ? `${found} found for “${query.trim()}”`
              : `Nothing found for “${query.trim()}”. Try “memory”, “offline” or “Mac”.`
        }
      >
        {searching ? "Search" : "All of Abbey"}
      </PageTitle>
      <div className="only-phone">
        <SearchField id="search-phone" />
      </div>
      {!searching && <PlaceList />}
      {features.length > 0 && (
        <dl className="form tiles">
          {features.map(({ icon, title, text, mark }) => {
            const [Icon, color] = icons[icon];
            return (
              <div key={title}>
                <dt>
                  <span className="tile" data-color={color}>
                    <Icon />
                  </span>
                  {title}
                  {mark && <Tag>{mark}</Tag>}
                </dt>
                <dd>{text}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {elsewhere.length > 0 && (
        <>
          <Heading>On other pages</Heading>
          <ul className="form found">
            {elsewhere.map(({ title, text, pane }) => (
              <li key={`${pane}-${title}`}>
                <a href={`#${pane}`} onClick={(event) => openLink(event, () => go(pane))}>
                  <span>
                    <b>{title}</b>
                    <small>{text}</small>
                  </span>
                  <em>{pageName(pane)}</em>
                  <ChevronRightIcon className="more" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {!searching && (
        <>
          <Heading>Not finished, or waiting on something</Heading>
          <Rows items={unfinished} />
          <Heading>What this page can’t do</Heading>
          <Rows items={cannot} />
        </>
      )}
    </div>
  );
}

export function Beta() {
  return (
    <div className="page narrow">
      <section className="product">
        <AppIcon />
        <div>
          <PageTitle>{site.name}</PageTitle>
          <p>Three personas, on the model you choose</p>
          <BetaButton long />
        </div>
      </section>
      <Heading>Install the beta</Heading>
      <ol className="form steps">
        {abbeyApp.join.map(({ title, body }) => (
          <li key={title}>
            <span>
              <b>{title}</b>
              <small>{body}</small>
            </span>
          </li>
        ))}
      </ol>
      <Heading>What you need</Heading>
      <Rows items={needs} wide />
      <Heading>What to expect</Heading>
      <ul className="form">
        {abbeyApp.limits.map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
      <footer>
        <p>
          <AppLink to={site.privacyUrl}>Privacy policy</AppLink>{" "}
          <AppLink to={site.supportUrl}>Support</AppLink>
        </p>
        <p>This page is styled after the app, and its demo is a web version.</p>
        <p>
          Apple, Apple Intelligence, iPhone, iPad, Mac, macOS, Siri, TestFlight and App Store are
          trademarks of Apple Inc. Claude is a trademark of Anthropic. Other names belong to their
          owners. No partnership or endorsement is implied.
        </p>
      </footer>
    </div>
  );
}
