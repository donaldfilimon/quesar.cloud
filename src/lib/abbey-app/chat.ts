import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";
import { parseArtifact, type ArtifactSpec } from "./artifacts";
import { nameOf, route, type Route } from "./router";

export type AbbeyMessage = UIMessage<never, { route: Route; artifact: ArtifactSpec; note: string }>;

/** Sent along with a message: who answers it, and with which model. */
export type Sending = { route: Route; model: string };

const words = (text: string) => text.match(/\S+\s*/g) ?? [];

export function textOf(message: AbbeyMessage | undefined): string {
  return message?.parts.map((part) => (part.type === "text" ? part.text : "")).join("") ?? "";
}

export const routeOf = (message: AbbeyMessage | undefined): Route | undefined =>
  message?.parts.find((part) => part.type === "data-route")?.data;

function reply(text: string, { route: chosen, model }: Sending) {
  const artifact = parseArtifact(text);
  return {
    artifact,
    says: artifact
      ? `Here’s “${artifact.title}”. In the app, the model you chose writes it. This page has no model, so it drew a simple one itself.`
      : `In the app, ${nameOf(chosen)} would answer this with ${model}. This page has no model, so it can’t.`,
  };
}

/**
 * An AI SDK transport that answers in the browser. A static site has no server to call, and
 * nothing typed here leaves the page. For real replies, swap this for DefaultChatTransport
 * from "ai" and point it at your own API route.
 */
export class LocalTransport implements ChatTransport<AbbeyMessage> {
  constructor(private readonly delay = 22) {}

  async sendMessages({
    messages,
    abortSignal,
    body,
  }: Parameters<ChatTransport<AbbeyMessage>["sendMessages"]>[0]) {
    const text = textOf([...messages].reverse().find((message) => message.role === "user"));
    const sending: Sending = {
      route: route(text),
      model: "Apple On-Device",
      ...(body as Partial<Sending> | undefined),
    };
    const { artifact, says } = reply(text, sending);
    const wait = () =>
      this.delay ? new Promise((done) => setTimeout(done, this.delay)) : undefined;

    async function* chunks(): AsyncGenerator<UIMessageChunk> {
      yield { type: "start" };
      yield { type: "data-route", id: "route", data: sending.route };
      yield { type: "text-start", id: "says" };
      for (const delta of words(says)) {
        if (abortSignal?.aborted) {
          yield { type: "abort" };
          return;
        }
        yield { type: "text-delta", id: "says", delta };
        await wait();
      }
      yield { type: "text-end", id: "says" };
      if (artifact) yield { type: "data-artifact", id: "artifact", data: artifact };
      yield { type: "finish" };
    }

    const source = chunks();
    return new ReadableStream<UIMessageChunk>({
      async pull(controller) {
        const { done, value } = await source.next();
        if (done) controller.close();
        else controller.enqueue(value);
      },
    });
  }

  async reconnectToStream() {
    return null;
  }
}

/** The exchange that is on the page when it opens. */
export const opening: AbbeyMessage[] = [
  { id: "opening-ask", role: "user", parts: [{ type: "text", text: "make a planning board" }] },
  {
    id: "opening-reply",
    role: "assistant",
    parts: [
      { type: "data-route", id: "route", data: { persona: "abbey", why: "keywords" } },
      {
        type: "text",
        text: "Here’s “Planning Board”, with a few sample cards. Press one to move it along, or add your own.",
      },
      {
        type: "data-artifact",
        id: "artifact",
        data: {
          kind: "board",
          title: "Planning Board",
          columns: ["To Do", "Doing", "Done"],
          cards: [["Book the hall", "Pick a menu"], ["Send invitations"], ["Set the date"]],
        },
      },
    ],
  },
];
