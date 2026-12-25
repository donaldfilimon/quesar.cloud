import type { OwnPersona, PersonaId } from "@/lib/abbey-app/personas";
import { Mark } from "./mark";

/** A persona's picture beside what they say: the app's mark on their color. */
export function Avatar({
  persona,
  own,
  large = false,
}: {
  persona: PersonaId;
  own?: OwnPersona;
  large?: boolean;
}) {
  return (
    <span
      className={large ? "avatar large" : "avatar"}
      data-persona={persona}
      style={own && { background: own.color }}
      aria-hidden="true"
    >
      {own ? own.name.charAt(0).toUpperCase() : <Mark />}
    </span>
  );
}
