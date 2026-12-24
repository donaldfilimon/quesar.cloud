import { useState } from "react";
import { CircleAlertIcon, DownloadIcon, FileTextIcon, PlayIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Toggle } from "@/components/ui/toggle";
import { trailerEditions, type TrailerEdition } from "@/lib/trailer-editions";
import { cn } from "@/lib/utils";

const defaultFilm =
  trailerEditions.find((film) => film.id === "quesar-architecture-60") ?? trailerEditions[0];
const durations = [60, 120, 180, 600] as const;
const editionLabel = (film: TrailerEdition) =>
  film.edition === "native30" ? "Native30 · Samantha narration" : "Neural performance";

function FilmPlayer({ film }: { film: TrailerEdition }) {
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      {opened && !failed ? (
        <video
          controls
          playsInline
          preload="none"
          poster={film.poster}
          aria-label={film.title}
          className="aspect-video w-full bg-black"
          onError={() => setFailed(true)}
        >
          <source src={film.video} type="video/mp4" />
          <track
            kind="captions"
            src={film.captions}
            srcLang="en"
            label="English captions"
            default
          />
        </video>
      ) : (
        <button
          type="button"
          className="group relative block w-full bg-black focus-visible:-outline-offset-4"
          aria-label={`${failed ? "Retry" : "Open"} player for ${film.title}`}
          onClick={() => {
            setFailed(false);
            setOpened(true);
          }}
        >
          <img
            src={film.poster}
            width={1920}
            height={1080}
            alt=""
            decoding="async"
            className="aspect-video w-full object-cover"
          />
          <span className="absolute bottom-4 left-4 inline-flex h-11 items-center gap-2 rounded-lg bg-black/75 px-4 font-medium text-white transition-colors group-hover:bg-black">
            <PlayIcon className="size-4" aria-hidden="true" />{" "}
            {failed ? "Retry player" : "Open player"}
          </span>
        </button>
      )}
      {failed ? (
        <Alert variant="destructive" className="mx-4 w-auto">
          <CircleAlertIcon />
          <AlertDescription>
            The film could not load. Retry playback or use the transcript and download links.
          </AlertDescription>
        </Alert>
      ) : null}
      {opened ? (
        <div className="flex flex-wrap gap-2 px-4">
          <Button asChild variant="outline" size="sm">
            <a href={film.video} download>
              <DownloadIcon data-icon="inline-start" />
              Download MP4
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={film.captions} download>
              <DownloadIcon data-icon="inline-start" />
              Download captions
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={film.transcript} target="_blank" rel="noreferrer">
              <FileTextIcon data-icon="inline-start" />
              Read transcript
            </a>
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function TrailerEditions() {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState(defaultFilm?.id ?? "");
  const visible = trailerEditions.filter((film) => seconds === null || film.seconds === seconds);
  const selected = visible.find((film) => film.id === selectedId) ?? visible[0];
  if (!selected) return null;
  return (
    <div id="editions" className="flex scroll-mt-20 flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-4">
        <h2 className="text-2xl sm:text-3xl">
          One ecosystem. {trailerEditions.length} perspectives.
        </h2>
        <p className="text-lg text-muted-foreground">
          Four running times. Neural editions feature browser neural performances. Native30 Quesar
          editions pair native 30 fps motion with macOS Samantha narration. These films describe
          vision and roadmap; current capabilities are documented on the product pages.
        </p>
      </div>
      <div role="group" aria-label="Filter films by duration" className="flex flex-wrap gap-1.5">
        {[null, ...durations].map((duration) => (
          <Toggle
            key={duration ?? "all"}
            variant="outline"
            pressed={seconds === duration}
            onPressedChange={() => {
              setSeconds(duration);
              if (duration !== null && selected.seconds !== duration) {
                setSelectedId(trailerEditions.find((film) => film.seconds === duration)?.id ?? "");
              }
            }}
          >
            {duration === null
              ? `All ${trailerEditions.length} films`
              : `${duration / 60} min · ${trailerEditions.filter((film) => film.seconds === duration).length}`}
          </Toggle>
        ))}
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card aria-live="polite" className="pt-0">
          <FilmPlayer key={selected.id} film={selected} />
          <CardHeader>
            <CardTitle>
              <h3 className="text-xl">{selected.title}</h3>
            </CardTitle>
            <CardDescription>
              {selected.brand} / {selected.style} / {editionLabel(selected)} ·{" "}
              {selected.seconds / 60} min · 1080p
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-base">
            <p>{selected.description}</p>
            <p className="text-sm text-muted-foreground">
              English captions and transcript available when you open the player. Playback begins
              only when you press play.
            </p>
          </CardContent>
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="flex items-baseline justify-between gap-3 text-lg">
            Choose a film{" "}
            <span className="text-sm font-normal tracking-normal text-muted-foreground">
              {visible.length} shown
            </span>
          </h3>
          <ul className="flex max-h-[36rem] flex-col gap-1 overflow-y-auto p-0.5">
            {visible.map((film) => (
              <li key={film.id}>
                <button
                  type="button"
                  aria-pressed={selected.id === film.id}
                  onClick={() => setSelectedId(film.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm transition-colors focus-visible:-outline-offset-2",
                    selected.id === film.id ? "bg-muted" : "hover:bg-muted/60",
                  )}
                >
                  <img
                    src={film.poster}
                    width={160}
                    height={90}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-video w-20 shrink-0 rounded-md bg-black object-cover"
                  />
                  <span className="flex min-w-0 flex-1 flex-col [&>small]:text-xs [&>small]:text-muted-foreground [&>strong]:font-medium">
                    <strong>{film.title}</strong>
                    <small>
                      {film.brand} / {film.style} / {editionLabel(film)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
