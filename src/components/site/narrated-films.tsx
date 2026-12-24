import { useState } from "react";
import { CircleAlertIcon, DownloadIcon, PlayIcon } from "lucide-react";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { filmCollection, type FilmRecord } from "@/lib/mlai/categories/film-collection";

function NarratedFilm({ film }: { film: FilmRecord }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const base = `/media/films/${film.export.basename}`;
  const duration = `${Math.floor(film.duration / 60)}:${String(film.duration % 60).padStart(2, "0")}`;

  return (
    <li className="flex">
      <Card className="w-full pt-0">
        {loaded ? (
          <video
            className="aspect-video w-full bg-black"
            controls
            autoPlay
            playsInline
            preload="none"
            poster={`${base}.poster.png`}
            aria-label={film.title}
            onError={() => setFailed(true)}
          >
            <source src={`${base}.mp4`} type="video/mp4" onError={() => setFailed(true)} />
            <track
              kind="captions"
              src={`${base}.vtt`}
              srcLang="en"
              label="English captions"
              default
            />
          </video>
        ) : (
          <button
            type="button"
            className="group relative block aspect-video w-full bg-black text-white focus-visible:-outline-offset-4"
            aria-label={`Play ${film.title}`}
            onClick={() => {
              setFailed(false);
              setLoaded(true);
            }}
          >
            <img
              src={`${base}.poster.png`}
              alt=""
              width={1920}
              height={1080}
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-14 place-items-center rounded-full bg-black/70 transition-colors group-hover:bg-black">
                <PlayIcon className="size-6 translate-x-0.5" aria-hidden="true" />
              </span>
            </span>
          </button>
        )}
        <CardHeader className="flex-1">
          <CardTitle>
            <h3 className="text-lg">{film.title}</h3>
          </CardTitle>
          <CardDescription>{duration} · AI narration</CardDescription>
        </CardHeader>
        {failed ? (
          <CardContent>
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>
                Playback could not load. Download the film or read its transcript.
              </AlertTitle>
              <AlertAction className="static col-start-2 mt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFailed(false);
                    setLoaded(false);
                  }}
                >
                  Reset player
                </Button>
              </AlertAction>
            </Alert>
          </CardContent>
        ) : null}
        <CardFooter className="flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`${base}.mp4`} download>
              <DownloadIcon data-icon="inline-start" />
              Download MP4
            </a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={`${base}.vtt`} download>
              Captions
            </a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={`${base}.transcript.txt`}>Transcript</a>
          </Button>
        </CardFooter>
      </Card>
    </li>
  );
}

/** Loaded only by the showcase route; large media is requested on Play. */
export function NarratedFilms() {
  return (
    <section aria-labelledby="narrated-films-title" className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-4">
        <h2 id="narrated-films-title" className="text-2xl sm:text-3xl">
          The narrated collection
        </h2>
        <p className="text-lg text-muted-foreground">
          Six films to watch here or take with you. English captions and transcripts accompany every
          film. The films carry source, vision and roadmap labels; they do not establish benchmarks
          or shipped capability.
        </p>
      </div>
      <ul className="grid gap-6 md:grid-cols-2">
        {filmCollection.map((film) => (
          <NarratedFilm key={film.id} film={film} />
        ))}
      </ul>
    </section>
  );
}
