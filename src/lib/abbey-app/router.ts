import { personaOrder, personas, type OwnPersona, type PersonaId } from "./personas";

/**
 * Who answers a message. Ported from the app's PersonaRouter.swift and PersonaTeam.swift: a name
 * wins, then the persona pinned to the chat, then whoever a follow-up is following, then keywords
 * scored on top of a starting weight. Ties go to Abbey, Aviva, Abi.
 */
export type Why = "named" | "pinned" | "followUp" | "keywords";
export type Route = { persona: PersonaId; why: Why; own?: OwnPersona };

export type Asked = {
  own?: OwnPersona[];
  pinned?: PersonaId;
  /** Who spoke last in this chat. */
  previous?: Route;
};

const starting: Record<PersonaId, number> = { abbey: 0.4, aviva: 0.3, abi: 0.3 };

const keywords: Record<PersonaId, Record<string, number>> = {
  aviva: {
    urgent: 0.5,
    asap: 0.5,
    quick: 0.3,
    fix: 0.4,
    error: 0.3,
    crash: 0.4,
    broken: 0.4,
    tldr: 0.5,
    short: 0.3,
    exact: 0.3,
    command: 0.3,
    now: 0.2,
  },
  abi: {
    plan: 0.4,
    route: 0.5,
    routing: 0.5,
    policy: 0.5,
    risk: 0.5,
    govern: 0.5,
    orchestrat: 0.6,
    tradeoff: 0.4,
    "trade-off": 0.4,
    decide: 0.3,
    strategy: 0.4,
    compliance: 0.5,
  },
  abbey: { explain: 0.3, teach: 0.4, learn: 0.3, help: 0.2, why: 0.2, feel: 0.3, idea: 0.2 },
};

const handoffs = [
  /^(?:(?:hey|ok|okay)[, ]+)?(?:(?:can|could|would) you |please |let's |let’s )?(?:ask|get|let|hand (?:this|it|that)(?: over| off)? to|pass (?:this|it|that)(?: on| over)? to|switch to) @?(abbey|aviva|abi)\b/i,
  /^(?:and )?what (?:would|does|do you think) (abbey|aviva|abi) (?:think|say)\b/i,
  /[.!?,;:]\s+(?:please )?(?:ask|hand (?:this|it|that) to) (abbey|aviva|abi)(?: (?:instead|too|please))?[.!?]*$/i,
];

const tokensOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter(Boolean);

const openers = [
  "and",
  "but",
  "or",
  "also",
  "then",
  "what about",
  "how about",
  "what else",
  "anything else",
  "go on",
  "continue",
  "more",
  "another",
  "again",
  "tell me more",
];

/** True for words that only make sense after the reply above, such as "and in the evening?". */
export function goesOn(text: string): boolean {
  const tokens = tokensOf(text);
  if (!tokens.length || tokens.length > 8) return false;
  const pointed = tokens.some((token) =>
    personaOrder.some((id) => Object.keys(keywords[id]).some((prefix) => token.startsWith(prefix))),
  );
  return !pointed && openers.some((opener) => `${tokens.join(" ")} `.startsWith(`${opener} `));
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function route(message: string, { own = [], pinned, previous }: Asked = {}): Route {
  const text = message.trim();
  const mine = [...own]
    .sort((a, b) => b.name.length - a.name.length)
    .find(({ name }) => new RegExp(`^@?${escaped(name)}(?![\\p{L}\\p{N}])`, "iu").test(text));
  if (mine) return { persona: "abbey", why: "named", own: mine };
  const called =
    text.match(/^@?(abbey|aviva|abi)(?![\p{L}\p{N}])/iu) ??
    handoffs.map((rule) => text.match(rule)).find(Boolean);
  if (called?.[1]) return { persona: called[1].toLowerCase() as PersonaId, why: "named" };
  if (pinned) return { persona: pinned, why: "pinned" };
  if (previous && !previous.own && goesOn(text))
    return { persona: previous.persona, why: "followUp" };

  const tokens = tokensOf(text);
  const score = { ...starting };
  for (const id of personaOrder) {
    for (const [prefix, weight] of Object.entries(keywords[id])) {
      if (tokens.some((token) => token.startsWith(prefix))) score[id] += weight;
    }
  }
  let persona: PersonaId = "abbey";
  for (const id of personaOrder) if (score[id] > score[persona]) persona = id;
  return { persona, why: "keywords" };
}

export const nameOf = ({ persona, own }: Route) => own?.name ?? personas[persona].name;

/** Why they answered, in the app's words. */
export function reason(route: Route, message = "x"): string {
  if (!message.trim()) return "Abbey is the default";
  const name = nameOf(route);
  switch (route.why) {
    case "named":
      return `You asked for ${name} by name`;
    case "pinned":
      return `This chat is set to ${name}`;
    case "followUp":
      return `Your message followed on from ${name}`;
    case "keywords":
      return "Picked by a rule, from the words you used";
  }
}
