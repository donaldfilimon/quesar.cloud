import { Link } from "@/framework/router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { showcaseProgram, showcaseReels, showcaseVoice } from "@/lib/mlai/pages";
import { SpecList } from "./lab";

/** The rooms of the showcase. Each poster is a real frame of its room, captured from the built site. */
export function ShowcaseWall() {
  return (
    <div className="flex flex-col gap-10">
      <SpecList rows={showcaseProgram} />
      <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {showcaseReels.map((reel) => (
          <li key={reel.href} className="flex">
            <Link
              to={reel.href}
              className="group flex w-full rounded-xl focus-visible:outline-offset-4"
            >
              <Card className="w-full pt-0 transition-colors group-hover:bg-muted">
                <img
                  src={`/media/rooms/${reel.href.replace("/showcase/", "")}.webp`}
                  alt=""
                  width={960}
                  height={540}
                  loading="lazy"
                  decoding="async"
                  className="aspect-video w-full bg-black object-cover"
                />
                <CardHeader>
                  <CardTitle>
                    <h2 className="text-lg">{reel.title}</h2>
                  </CardTitle>
                  <CardDescription>
                    Reel {reel.reel} · {reel.duration}
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-muted-foreground">{reel.body}</CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex max-w-3xl flex-col gap-3">
        <h2 className="text-2xl">{showcaseVoice.title}</h2>
        <p className="text-muted-foreground">{showcaseVoice.body}</p>
        <p className="text-sm text-muted-foreground">{showcaseVoice.keys}</p>
      </div>
    </div>
  );
}
