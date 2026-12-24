import { useState } from "react";
import { cn } from "@/lib/utils";

/** Portrait with an initials fallback if the image fails to load. Ported from mlai Team/FounderProfile. */
export function ProfilePhoto({
  name,
  image,
  className,
}: {
  name: string;
  image: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");

  return (
    <div className={cn("relative overflow-hidden rounded-xl bg-muted", className)}>
      {failed ? (
        <div className="flex size-full items-center justify-center" role="img" aria-label={name}>
          <span className="text-4xl text-muted-foreground">{initials}</span>
        </div>
      ) : (
        <img
          src={image}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      )}
    </div>
  );
}
