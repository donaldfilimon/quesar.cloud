import { BookmarkIcon } from "lucide-react";
import { useState } from "react";
import { unexpected } from "@/components/console/format";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/framework/router";
import { saveStudio } from "@/lib/studio";

/** Keeps one reply as a studio artifact, linked to its conversation. */
export function SaveReply({ text, conversationId }: { text: string; conversationId: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    setError("");
    try {
      const title =
        text
          .replace(/[#*`_>]/g, "")
          .trim()
          .split("\n")[0]
          .slice(0, 80)
          .trim() || "Saved reply";
      const result = await saveStudio({
        data: {
          kind: "artifact",
          content: { title, format: "markdown", body: text, conversationId },
        },
      });
      setState(result.ok ? "saved" : "idle");
      if (!result.ok) setError(result.message);
    } catch (cause) {
      setState("idle");
      setError(unexpected("The reply could not be saved right now.", cause));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      {state === "saved" ? (
        <p role="status">
          Saved.{" "}
          <Link to="/studio" search={{ tab: "artifacts" }} className="underline">
            Open artifacts
          </Link>
        </p>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-0 hover:bg-transparent has-data-[icon=inline-start]:pl-0 dark:hover:bg-transparent"
          disabled={state === "saving"}
          onClick={() => void save()}
        >
          {state === "saving" ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <BookmarkIcon data-icon="inline-start" />
          )}
          Save as artifact
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
