export { cn } from "cn";

/** The anchor id a heading gets; shared by article bodies and the doc outline. */
export function headingId(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** "CORE ARCHITECTURE" as "Core architecture": records keep tags and dates in capitals. */
export function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}
