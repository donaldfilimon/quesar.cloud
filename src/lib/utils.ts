export { cn } from "cn";

/** The anchor id a heading gets; shared by article bodies and the doc outline. */
export function headingId(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
