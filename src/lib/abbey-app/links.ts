/** Checks and tidies an address, by the app's rules for the Links page. */
export type Address =
  { ok: true; url: string; name: string; host: string } | { ok: false; why: string };

export const knownSites: { name: string; host: string }[] = [
  { name: "GitHub", host: "github.com" },
  { name: "Stack Overflow", host: "stackoverflow.com" },
  { name: "Hacker News", host: "news.ycombinator.com" },
  { name: "Hugging Face", host: "huggingface.co" },
  { name: "Figma", host: "www.figma.com" },
  { name: "Linear", host: "linear.app" },
  { name: "Notion", host: "www.notion.so" },
  { name: "Trello", host: "trello.com" },
];

const wrong = (why: string): Address => ({ ok: false, why });

export function readAddress(typed: string): Address {
  const text = typed.trim().replace(/^link (?:my )?/i, "");
  const known = knownSites.find((site) => site.name.toLowerCase() === text.toLowerCase());
  if (known) return { ok: true, url: `https://${known.host}`, name: known.name, host: known.host };
  if (text.length > 2000) return wrong("That address is too long.");
  const scheme = text.match(/^([a-z][a-z0-9+.-]*):(?!\d+(?:\/|$))/i)?.[1]?.toLowerCase();
  if (scheme && scheme !== "https" && scheme !== "http")
    return wrong(`Abbey can’t open “${scheme}” addresses here.`);
  let url: URL;
  try {
    url = new URL(scheme ? text : `https://${text}`);
  } catch {
    return wrong("That isn’t an address. Use one like github.com.");
  }
  if (/\s/.test(text) || !url.hostname.includes("."))
    return wrong("That isn’t an address. Use one like github.com.");
  if (url.username || url.password)
    return wrong("That address has a name or password in it. Leave those out.");
  if (url.protocol === "http:")
    return wrong("Only servers on your own network can be opened without https.");
  const host = url.host.replace(/^www\./, "");
  const site = knownSites.find((one) => one.host.replace(/^www\./, "") === host);
  const parts = url.hostname.replace(/^www\./, "").split(".");
  const word = parts[Math.max(0, parts.length - 2)] ?? host;
  return {
    ok: true,
    url: url.href,
    name: site?.name ?? word.charAt(0).toUpperCase() + word.slice(1),
    host,
  };
}
