import { useEffect, useRef, useState } from "react";
import { Link } from "@/framework/router";
import {
  Captions,
  CaptionsOff,
  CircleAlertIcon,
  Maximize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { filmCuts, type FilmCut } from "./film-cuts";

/** Buttons drawn over the picture keep white icons in both themes. */
const onFilm = "hover:bg-white/20 hover:text-white dark:hover:bg-white/20";

function clock(seconds: number) {
  if (!Number.isFinite(seconds)) return "--:--";
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function Trailer({
  className = "",
  full = false,
  start = "mark",
}: {
  className?: string;
  full?: boolean;
  start?: FilmCut;
}) {
  const cuts = full ? filmCuts : filmCuts.filter((cut) => cut.id === "mark");
  const videoRef = useRef<HTMLVideoElement>(null);
  const resume = useRef(false);
  const playRequest = useRef(0);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      cuts.findIndex((cut) => cut.id === start),
    ),
  );
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(Number.NaN);
  const [error, setError] = useState<string | null>(null);
  const [showText, setShowText] = useState(true);
  const [cue, setCue] = useState("");
  const frameRef = useRef<HTMLDivElement>(null);
  const cut = cuts[index] ?? cuts[0];

  // Moving to another cut: `key={cut.id}` remounts the <video>, which loads the
  // new cut by itself, so only the player's own state resets here, and any
  // pending play() is orphaned.
  function goTo(next: number) {
    playRequest.current++;
    setPlaying(false);
    setTime(0);
    setDuration(Number.NaN);
    setError(null);
    setCue("");
    setIndex(next);
  }

  // The description track is read, not rendered by the browser: browsers do
  // not draw `descriptions` cues, so the active cue is shown by the player and
  // the CC button toggles it.
  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (!track) return;
    track.mode = "hidden";
    const onCue = () => {
      const active = track.activeCues?.[0] as VTTCue | undefined;
      setCue(active?.text ?? "");
    };
    track.addEventListener("cuechange", onCue);
    return () => track.removeEventListener("cuechange", onCue);
  }, [cut.id]);

  // The browser tries the sources in order, and only the last one failing
  // means the cut cannot play. On the prerendered page that can happen before
  // hydration, when no React handler exists yet, so the check runs once after
  // mount and a native listener covers later failures. NETWORK_NO_SOURCE alone
  // is not failure (a fresh element reports it while it picks a source); with
  // the last source as currentSrc, every source has been tried.
  useEffect(() => {
    const video = videoRef.current;
    const last = video?.querySelector("source:last-of-type");
    if (!video || !(last instanceof HTMLSourceElement)) return;
    const onFailed = () => mediaError(video);
    const frame = requestAnimationFrame(() => {
      const exhausted =
        video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE && video.currentSrc === last.src;
      if (exhausted) onFailed();
    });
    last.addEventListener("error", onFailed);
    return () => {
      cancelAnimationFrame(frame);
      last.removeEventListener("error", onFailed);
    };
  }, [cut.id]);

  function play(video: HTMLVideoElement) {
    const request = ++playRequest.current;
    setError(null);
    void video.play().catch(() => {
      if (videoRef.current !== video || playRequest.current !== request) return;
      setPlaying(false);
      setError("Playback could not start.");
    });
  }

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      play(video);
    } else {
      video.pause();
      playRequest.current++;
    }
  }

  function choose(next: number) {
    resume.current = false;
    videoRef.current?.pause();
    goTo(next);
  }

  function mediaError(video: HTMLVideoElement) {
    if (video !== videoRef.current) return;
    resume.current = false;
    playRequest.current++;
    setPlaying(false);
    setError("This film could not load.");
  }
  const seekable = Number.isFinite(duration) && duration > 0 && !error;

  function seekBy(delta: number) {
    const video = videoRef.current;
    if (!video || !seekable) return;
    video.currentTime = Math.min(Math.max(0, video.currentTime + delta), duration);
  }

  function fullscreen() {
    const frame = frameRef.current;
    const video = videoRef.current as
      (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (frame?.requestFullscreen) void frame.requestFullscreen();
    // iOS Safari has no element fullscreen, only the video's own player.
    else video?.webkitEnterFullscreen?.();
  }

  // Shortcuts while focus is in the player. A focused button owns Space and
  // Enter, and the seek slider owns the arrows, so those stay native.
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    // Leave browser and OS shortcuts (Cmd/Ctrl+F find, Cmd/Ctrl+C copy) alone.
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    const onControl = target.closest("button, input");
    const key = event.key.toLowerCase();
    if ((key === " " || key === "k") && !onControl) toggle();
    else if (key === "arrowleft" && !onControl) seekBy(-5);
    else if (key === "arrowright" && !onControl) seekBy(5);
    else if (key === "f") fullscreen();
    else if (key === "m" && cut.hasAudio) setMuted((value) => !value);
    else if (key === "c") setShowText((value) => !value);
    else return;
    event.preventDefault();
  }

  return (
    <figure className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <div
        ref={frameRef}
        className="relative bg-black"
        onKeyDown={onKeyDown}
        aria-keyshortcuts="Space K ArrowLeft ArrowRight F M C"
      >
        <video
          key={cut.id}
          ref={videoRef}
          className="aspect-video w-full object-cover"
          poster={cut.poster}
          muted={muted}
          playsInline
          preload="metadata"
          aria-label={`Quesar film, ${cut.title}`}
          onTimeUpdate={(event) => {
            if (event.currentTarget === videoRef.current) setTime(event.currentTarget.currentTime);
          }}
          onLoadedMetadata={(event) => {
            if (event.currentTarget === videoRef.current) setDuration(event.currentTarget.duration);
          }}
          onDurationChange={(event) => {
            if (event.currentTarget === videoRef.current) setDuration(event.currentTarget.duration);
          }}
          onPlay={(event) => {
            if (event.currentTarget === videoRef.current) setPlaying(true);
          }}
          onPause={(event) => {
            if (event.currentTarget === videoRef.current) setPlaying(false);
          }}
          onError={(event) => mediaError(event.currentTarget)}
          onLoadedData={(event) => {
            if (event.currentTarget !== videoRef.current) return;
            if (!resume.current) return;
            resume.current = false;
            play(event.currentTarget);
          }}
          onEnded={(event) => {
            if (event.currentTarget !== videoRef.current) return;
            playRequest.current++;
            setPlaying(false);
            if (index < cuts.length - 1) {
              resume.current = true;
              goTo(index + 1);
            } else setPlaying(false);
          }}
        >
          {cut.sources.map((source) => (
            <source key={source.src} src={source.src} type={source.type} />
          ))}
          <track kind="descriptions" srcLang="en" label="English descriptions" src={cut.track} />
        </video>
        {showText && cue ? (
          <p className="pointer-events-none absolute inset-x-4 bottom-16 z-10 mx-auto max-w-[40ch] rounded-md bg-black/70 px-3 py-1.5 text-center text-sm text-white sm:bottom-20 sm:text-base">
            {cue}
          </p>
        ) : null}
        <button
          type="button"
          onClick={toggle}
          className="group absolute inset-0 grid place-items-center text-white"
          aria-label={playing ? "Pause trailer" : "Play trailer"}
        >
          <span
            className={cn(
              "grid size-12 place-items-center rounded-full bg-black/55 backdrop-blur-sm sm:size-16",
              playing &&
                "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
            )}
          >
            {playing ? <Pause className="size-6" /> : <Play className="size-6 translate-x-0.5" />}
          </span>
        </button>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-2 bg-gradient-to-t from-black/80 to-transparent px-2 py-2 text-white sm:gap-3 sm:px-3 sm:py-3 [&>button]:pointer-events-auto [&>input]:pointer-events-auto">
          <span className="text-xs tabular-nums">
            {clock(time)} / {clock(duration)}
          </span>
          <input
            aria-label="Seek"
            type="range"
            min={0}
            max={seekable ? duration : 0}
            step={0.1}
            value={seekable && Number.isFinite(time) ? Math.min(time, duration) : 0}
            disabled={!seekable}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (!seekable) return;
              if (videoRef.current) videoRef.current.currentTime = next;
              setTime(next);
            }}
            className="h-1 flex-1 accent-white"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className={onFilm}
            aria-label="Show descriptions"
            aria-pressed={showText}
            onClick={() => setShowText((value) => !value)}
          >
            {showText ? <Captions /> : <CaptionsOff />}
          </Button>
          {cut.hasAudio ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className={onFilm}
              aria-label="Mute trailer"
              aria-pressed={muted}
              onClick={() => setMuted((value) => !value)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className={onFilm}
            aria-label="Full screen"
            onClick={fullscreen}
          >
            <Maximize />
          </Button>
        </div>
      </div>
      <figcaption className="flex flex-col gap-5 p-4 sm:p-6">
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error}</AlertTitle>
            <AlertAction className="top-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  resume.current = false;
                  video.load();
                  play(video);
                }}
              >
                Retry playback
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-1">
          <p className="text-lg font-semibold tracking-tight">{cut.title}</p>
          <p className="max-w-[66ch] text-muted-foreground">{cut.caption}</p>
        </div>
        {cuts.length > 1 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Trailer chapters">
            {cuts.map((item, itemIndex) => (
              <Button
                key={item.id}
                type="button"
                variant={itemIndex === index ? "secondary" : "ghost"}
                aria-current={itemIndex === index ? "true" : undefined}
                onClick={() => choose(itemIndex)}
              >
                {itemIndex + 1}. {item.title}
              </Button>
            ))}
          </div>
        ) : (
          <Button asChild variant="outline" className="self-start">
            <Link to="/showcase">Watch all three cuts</Link>
          </Button>
        )}
      </figcaption>
    </figure>
  );
}
