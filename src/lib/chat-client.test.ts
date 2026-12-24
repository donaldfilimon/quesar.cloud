import { describe, expect, it } from "vitest";
import { chatErrorText, conversationMarkdown } from "./chat-client";

describe("chatErrorText", () => {
  it("unwraps a refusal and never shows raw JSON or a page of HTML", () => {
    expect(chatErrorText('{"error":"Accept the policy.","reason":"consent_required"}')).toBe(
      "Accept the policy.",
    );
    expect(chatErrorText("The response was withheld.")).toBe("The response was withheld.");
    for (const raw of ['{"oops":1}', "{broken", "<html>".repeat(100), "", undefined])
      expect(chatErrorText(raw)).toBe("The request failed. Try again in a moment.");
  });
});

it("exports a conversation as Markdown", () => {
  expect(
    conversationMarkdown("T", [
      { role: "user", text: "q " },
      { role: "assistant", text: "a" },
    ]),
  ).toBe("# T\n\n## You\n\nq\n\n## Assistant\n\na\n");
});
