import { describe, expect, test } from "vitest";
import { AbstractChat, type ChatState, type ChatStatus } from "ai";
import { change, kinds, parseArtifact, start } from "./artifacts";
import { press, squareRoot, startCalc, type CalcKey } from "./calculator";
import { LocalTransport, textOf, type AbbeyMessage } from "./chat";
import { commands, parseCommand } from "./commands";
import { features, search } from "./content";
import { readAddress } from "./links";
import { catalog, fits, goes, sourceNamed, sources } from "./models";
import { paneIds, placeNamed, places } from "./places";
import { goesOn, reason, route } from "./router";
import { release, site } from "./site";

describe("who answers", () => {
  const cases: [string, string, boolean][] = [
    ["What are the risks of moving our data next week?", "abi", false],
    ["Explain compound interest to me", "abbey", false],
    ["Fix this crash, quick", "aviva", false],
    ["Ask Aviva what’s wrong with this plan", "aviva", true],
    ["Abi, what are the risks of this migration?", "abi", true],
    ["@aviva hi", "aviva", true],
    ["That broke. Ask Abi instead.", "abi", true],
    ["What would Aviva say?", "aviva", true],
    ["Abbeyville is nice", "abbey", false],
    ["", "abbey", false],
  ];
  for (const [text, persona, named] of cases) {
    test(text || "(nothing typed)", () =>
      expect(route(text)).toEqual({ persona, why: named ? "named" : "keywords" } as never),
    );
  }
  test("the reason matches", () => {
    expect(reason(route("Aviva, hi"), "Aviva, hi")).toBe("You asked for Aviva by name");
    expect(reason(route(" "), " ")).toBe("Abbey is the default");
  });
  test("a pin beats the words, and a name beats a pin", () => {
    expect(route("Fix this crash", { pinned: "abi" })).toEqual({ persona: "abi", why: "pinned" });
    expect(route("Aviva, fix this", { pinned: "abi" })).toEqual({ persona: "aviva", why: "named" });
  });
  test("a follow-up stays with whoever spoke", () => {
    const previous = route("Abi, hi");
    expect(route("and in the evening?", { previous })).toEqual({ persona: "abi", why: "followUp" });
    expect(route("and explain why", { previous }).why).toBe("keywords");
    expect(goesOn("another thing entirely that goes on for many more words")).toBe(false);
  });
  test("one of your own answers to its name only", () => {
    const own = [{ name: "Nova (2)", instructions: "", color: "#000" }];
    expect(route("nova (2), hi", { own }).own?.name).toBe("Nova (2)");
    expect(
      route("Novation", { own: [{ name: "Nova", instructions: "", color: "#000" }] }).own,
    ).toBeUndefined();
  });
});

describe("what a request makes", () => {
  test("a table with named columns", () => {
    const made = parseArtifact(
      "make a table called Trip Costs with columns Item, Cost and Paid by",
    );
    expect(made).toMatchObject({
      kind: "table",
      title: "Trip Costs",
      columns: ["Item", "Cost", "Paid By"],
    });
    expect(made?.kind === "table" && made.rows.length).toBe(3);
  });
  test("a board with its own columns", () =>
    expect(parseArtifact("make a board called Move with columns Pack, Load, Done")).toMatchObject({
      kind: "board",
      title: "Move",
      columns: ["Pack", "Load", "Done"],
    }));
  test("a chart", () =>
    expect(parseArtifact("make a bar chart of monthly sales")).toMatchObject({
      kind: "chart",
      title: "Monthly Sales",
    }));
  test("a calculator", () =>
    expect(parseArtifact("make a calculator")).toEqual({
      kind: "calculator",
      title: "Calculator",
    }));
  test("a checklist with things in it", () =>
    expect(
      parseArtifact("make a checklist called Packing with items passport, charger and raincoat"),
    ).toMatchObject({
      kind: "checklist",
      title: "Packing",
      items: [{ text: "Passport" }, { text: "Charger" }, { text: "Raincoat" }],
    }));
  for (const { kind, name } of kinds)
    test(`${name}, by its own name`, () =>
      expect(parseArtifact(`make a ${name.toLowerCase()}`)?.kind).toBe(kind));
  test("asking adds and renames, and nothing else", () => {
    const list = start("checklist", "Shopping");
    expect(change(list, "add eggs, bread and tea")).toMatchObject({
      items: [{ text: "Eggs" }, { text: "Bread" }, { text: "Tea" }],
    });
    expect(change(list, "rename it to Saturday")?.title).toBe("Saturday");
    expect(change(list, "make it prettier")).toBeNull();
    expect(change(start("calculator"), "add eggs")).toBeNull();
  });
  test("a question makes nothing", () =>
    expect(parseArtifact("How do I make a table?")).toBeNull());
});

describe("the calculator", () => {
  const run = (keys: string) =>
    [...keys].reduce((calc, key) => press(calc, key as CalcKey), startCalc).shown;
  for (const [keys, shown] of [
    ["12+7×2=", "38"],
    [".1+.2=", "0.3"],
    ["9−12=", "-3"],
    ["6÷4=", "1.5"],
    ["5÷0=", "Can’t divide by 0"],
    ["5+=", "5"],
    ["1..5=", "1.5"],
  ] as const) {
    test(keys, () => expect(run(keys)).toBe(shown));
  }
});

test("square roots", () => {
  expect(squareRoot({ ...startCalc, shown: "81" }).shown).toBe("9");
  expect(squareRoot({ ...startCalc, shown: "-4" }).shown).toBe("Can’t take that root");
  expect(press(squareRoot({ shown: "16", held: 9, op: "+", fresh: false }), "=").shown).toBe("13");
});

describe("slash commands", () => {
  test("an ordinary message isn't one", () =>
    expect(parseCommand("what is /etc/hosts?")).toBeNull());
  test("reads its words", () =>
    expect(parseCommand("/remember I like tea")).toEqual({
      does: "remember",
      words: "I like tea",
    }));
  test("knows other words for the same thing", () =>
    expect(parseCommand("/todo buy milk")).toEqual({ does: "task", words: "buy milk" }));
  test("asks for what's missing", () =>
    expect(parseCommand("/remember")).toEqual({ does: "say", words: "Usage: /remember <fact>" }));
  test("says when there's no such command", () =>
    expect(parseCommand("/dance")).toEqual({
      does: "say",
      words: "Unknown command /dance. Try /help.",
    }));
  test("opens pages", () => {
    expect(parseCommand("/open memory")).toEqual({ does: "open", pane: "memory" });
    expect(parseCommand("/open settings")).toEqual({ does: "open", pane: "privacy" });
    expect(parseCommand("/open narnia")?.does).toBe("say");
  });
  test("pins and unpins a persona", () => {
    expect(parseCommand("/persona Aviva")).toEqual({ does: "persona", persona: "aviva" });
    expect(parseCommand("/persona auto")).toEqual({ does: "persona", persona: null });
    expect(parseCommand("/forget two")?.does).toBe("say");
  });
  test("every command on the list does something", () => {
    for (const { name, takes } of commands)
      expect(parseCommand(`/${name}${takes ? " 1" : ""}`)).not.toMatchObject({
        words: expect.stringMatching(/^(Unknown|Usage)/),
      });
  });
});

describe("links", () => {
  const cases: [string, string | null][] = [
    ["github.com", "https://github.com/"],
    ["link my GitHub", "https://github.com"],
    ["https://www.example.co/a?b=1", "https://www.example.co/a?b=1"],
    ["javascript:alert(1)", null],
    ["data:text/html,hi", null],
    ["https://me:secret@example.com", null],
    ["http://example.com", null],
    ["two words", null],
    ["nothing", null],
  ];
  for (const [typed, url] of cases)
    test(typed, () => {
      const read = readAddress(typed);
      expect(read.ok ? read.url : null).toBe(url);
    });
});

describe("the AI SDK chat", () => {
  class State implements ChatState<AbbeyMessage> {
    status: ChatStatus = "ready";
    error: Error | undefined;
    messages: AbbeyMessage[] = [];
    pushMessage = (message: AbbeyMessage) => void this.messages.push(message);
    popMessage = () => void this.messages.pop();
    replaceMessage = (index: number, message: AbbeyMessage) =>
      void (this.messages[index] = message);
    snapshot = <T>(value: T) => structuredClone(value);
  }
  class TestChat extends AbstractChat<AbbeyMessage> {
    constructor() {
      super({ state: new State(), transport: new LocalTransport(0) });
    }
  }
  test("streams a route, words and a tool, with no network", async () => {
    const chat = new TestChat();
    await chat.sendMessage({ text: "Aviva, make a calculator" });
    const [asked, answered] = chat.messages;
    expect(textOf(asked)).toBe("Aviva, make a calculator");
    expect(answered?.parts.map((part) => part.type)).toEqual([
      "data-route",
      "text",
      "data-artifact",
    ]);
    expect(answered?.parts[0]).toMatchObject({ data: { persona: "aviva", why: "named" } });
    expect(chat.status).toBe("ready");
  });
  test("says plainly that there is no model", async () => {
    const chat = new TestChat();
    await chat.sendMessage({ text: "What are the risks?" });
    expect(textOf(chat.messages[1])).toContain("Abi would answer this with Apple On-Device");
    expect(textOf(chat.messages[1])).toContain("This page has no model");
  });
});

test("the chat says which model and persona were chosen", async () => {
  const stream = await new LocalTransport(0).sendMessages({
    trigger: "submit-message",
    chatId: "a",
    messageId: undefined,
    abortSignal: undefined,
    messages: [{ id: "1", role: "user", parts: [{ type: "text", text: "hi" }] }],
    body: { route: { persona: "abi", why: "pinned" }, model: "Claude" },
  });
  const reader = stream.getReader();
  let says = "";
  for (let next = await reader.read(); !next.done; next = await reader.read())
    if (next.value.type === "text-delta") says += next.value.delta;
  expect(says).toContain("Abi would answer this with Claude");
});

describe("the search field", () => {
  test("lists every feature when it is empty", () => {
    expect(search("  ").features).toEqual(features);
    expect(search("").elsewhere).toEqual([]);
  });
  test("finds things on other pages, and says which", () => {
    expect(search("ollama").elsewhere).toContainEqual(
      expect.objectContaining({ title: "llama3.2:3b", pane: "models" }),
    );
    expect(search("macos 27").elsewhere).toMatchObject([{ title: "Mac", pane: "beta" }]);
    expect(search("face id").features.map((feature) => feature.title)).toEqual(["App lock"]);
  });
  test("finds nothing for nonsense", () =>
    expect(search("zzzz")).toEqual({ features: [], elsewhere: [] }));
});

describe("models", () => {
  test("each says where a message goes", () => {
    expect(sources.length).toBe(7);
    for (const source of [...sources, sourceNamed("provider:Mistral")])
      expect(goes(source)).toMatch(/^Your message (stays|goes|leaves|would go)/);
  });
  test("only the on-device ones say nothing leaves", () =>
    expect(
      sources
        .filter((source) => source.stays === "Nothing leaves this device")
        .map((source) => source.id),
    ).toEqual(["own", "device"]));
  test("Private Cloud Compute can't be turned on", () =>
    expect(sourceNamed("cloud").waiting).toBeTruthy());
  test("the catalog fits the memory", () => {
    expect(catalog.length).toBe(14);
    expect(fits(8).length).toBe(5);
    expect(fits(64).length).toBe(14);
  });
});

test("every place is on the page once, and /open finds it", () => {
  expect(new Set(paneIds).size).toBe(paneIds.length);
  for (const place of places) expect(placeNamed(place.name)).toBe(place.id);
});

test("page names are safe in an address", () => {
  for (const id of paneIds) expect(id).toMatch(/^[a-z]+$/);
});

test("the app's own policy is linked", () => expect(site.privacyUrl).toBe("/abbey-app/privacy"));
test("the beta button points at TestFlight", () =>
  expect(release.href).toBe("https://testflight.apple.com/join/Kqa3KXJR"));
