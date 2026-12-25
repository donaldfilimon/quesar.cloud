import { site } from "@/lib/site-identity";

/**
 * The Abbey AI app pages (/abbey-app and its privacy and support pages). Sources: the
 * app repository's README, `PrivacyView.swift`, `ProblemReport.swift`, privacy manifest
 * and `docs/TESTFLIGHT.md`, and the public TestFlight page, read 2026-12-24. Hosted
 * plans and points are not in version 1.0.0, so they are not described here.
 */
export const ABBEY_APP_UPDATED = "December 24, 2026";

export const abbeyApp = {
  title: "Abbey AI, for iPhone, iPad and Mac.",
  lede: "Chat with three personas, keep the memories you choose, and make things you can use. You decide what answers you.",
  features: [
    {
      title: "Three personas",
      body: "Abbey, Aviva and Abi answer in different ways. Pick one, or name one in your message.",
    },
    {
      title: "Memories you choose",
      body: "See every saved fact and where it came from. Edit it, let it expire, export it or delete it.",
    },
    {
      title: "Things you can use",
      body: "Ask for a calculator, chart, table, board or canvas. It's saved, and you can change it by asking.",
    },
    {
      title: "Today",
      body: "One page for your chats, tasks, projects and calendar. Your calendar is read on the device and never sent to a model.",
    },
    {
      title: "Chats that go away",
      body: "A Temporary Chat is never saved. A deleted chat can be brought back for 30 days.",
    },
    {
      title: "Built for Apple devices",
      body: "A native SwiftUI app with widgets, Siri and Shortcuts, and voice.",
    },
  ],
  models: [
    {
      title: "Apple Intelligence",
      body: "The default. It runs on your device and works offline. It needs a device with Apple Intelligence.",
    },
    {
      title: "Abbey's own engine",
      body: "An open Qwen model that runs inside the app, on your device. You add it, or download it once from Hugging Face.",
    },
    {
      title: "Your own model server",
      body: "Any OpenAI-compatible server you set up, such as one on your own network.",
    },
    {
      title: "Claude, with your key",
      body: "Uses Anthropic's API under your own account and its charges. Your key stays in the Keychain on your device.",
    },
  ],
  join: [
    {
      title: "Get TestFlight",
      body: "Install Apple's free TestFlight app on your iPhone, iPad or Mac.",
    },
    {
      title: "Open the beta link",
      body: "On that device, open the link and choose View in TestFlight.",
    },
    {
      title: "Install Abbey AI",
      body: "Accept the invitation and install. TestFlight tells you when there's a new build.",
    },
    {
      title: "Tell us what breaks",
      body: "Send feedback from TestFlight, or write to us from the support page.",
    },
  ],
  limits: [
    "This is an early beta. Things will change, and some may not work.",
    "iCloud sync may not work yet. Export anything you want to keep.",
    "It needs iOS 27, iPadOS 27 or macOS 27.",
    "A model can be wrong. Check anything that matters.",
  ],
  shots: [
    {
      src: "/media/abbey-app/mac-chat.webp",
      width: 1280,
      height: 800,
      alt: "Abbey on a Mac: a short chat answered on the device with three ideas for a relaxed Saturday.",
    },
    {
      src: "/media/abbey-app/mac-board.webp",
      width: 1280,
      height: 800,
      alt: "A planning board made in Abbey, with To Do, Doing and Done columns and a box to ask for changes.",
    },
  ],
  phoneShots: [
    {
      src: "/media/abbey-app/iphone-calculator.webp",
      width: 603,
      height: 1311,
      alt: "A calculator made in Abbey on an iPhone, with a box to ask for changes.",
    },
    {
      src: "/media/abbey-app/iphone-privacy.webp",
      width: 603,
      height: 1311,
      alt: "Abbey's Privacy page on an iPhone, showing where messages go and what is stored.",
    },
  ],
} as const;

export const abbeyAppPrivacy = [
  {
    title: "What we collect",
    body: "Nothing, through the app. Abbey has no account server, no ads, no analytics and no tracking. We can't see your chats, memories, files or keys.",
  },
  {
    title: "What stays with you",
    body: "Chats, memories, projects and the things you make are stored on your device. iCloud sync is on unless you turn it off in Settings. While it works, they are also kept in your own iCloud. Keys and tokens stay in the Keychain on your device and don't sync.",
  },
  {
    title: "Where your messages go",
    body: "That depends on the model you choose. Apple Intelligence on your device and Abbey's own engine answer without sending your messages to a model service. If you choose Claude, a relay, a model server or another of your devices, your message goes there, with the chat so far, its attachments, your saved facts, and the instructions, files and open tasks of the chat's project. If you turn on Second Opinions, each model you pick there gets the same. Passages from your other chats go to an outside model only if you set Remember Other Chats to Any Model I Choose. In a voice chat with the camera or screen sharing on, a picture of what it shows goes with what you say. On a Mac, the Code page sends the model or agent you choose there what you ask and what it reads in your project. What you send from the share sheet can go to the main model you chose, even if a persona has its own. Each service's own privacy policy applies to what it receives.",
  },
  {
    title: "Web search and downloads",
    body: "When you ask Abbey to look something up in a chat, or turn on Web Search there, the search words go to a search service, even if the model runs on your device. That is Wikipedia unless you choose another. In a chat, Claude does its own searching. Deep Search asks several services at once, at first Wikipedia and OpenAlex, and you can choose which. On a Mac, the Code page can look things up by itself, whichever model answers, unless you turn Web off in that session. It asks before the first search in each folder. Unless you choose another search service, it uses Stack Overflow, GitHub and Wikipedia. Sites that Abbey opens see your device's internet address. If you download a model or a voice into the app, it comes from Hugging Face.",
  },
  {
    title: "Asking first",
    body: "Abbey asks before the first message to each outside model service, and again if its address changes. It doesn't ask this for a model server on your own network, or for another of your devices, which you pair or allow first. A relay passes your message on to Anthropic, and another device may pass it to a server it uses. A connector you turn on in a chat receives what the model asks of it. The app's Privacy page lists each service that may receive your messages, and you can turn each one off there. Turning one off doesn't delete what it already has.",
  },
  {
    title: "Voice, calendar and photos",
    body: "Your voice is turned into text on your device. Your calendar never leaves it. Abbey asks before it uses the microphone, camera, calendar or photos. Nothing in Photos, or in the folders you add in Files & Photos, changes until you approve it. On a Mac, the Code page can change a project's files without asking each time if you choose Accept Edits.",
  },
  {
    title: "Sign in with Apple",
    body: "It's optional. It stores a display name and an Apple user identifier on your device only, and unlocks nothing.",
  },
  {
    title: "Problem reports and TestFlight",
    body: "Report a Problem opens an email that you can read and change; nothing is sent until you send it. When you write to us, we receive what you send. If you test the beta, Apple collects crash logs, usage information, feedback, and personal information such as your name and email address through TestFlight, and shares them with us under Apple's terms. If you join by the public link, we don't see your name or email address unless you give them to us.",
  },
  {
    title: "Deleting and exporting",
    body: "You can export your data, delete it by kind, or have older chats deleted automatically, all on the app's Privacy page. A chat you delete stays in Recently Deleted for 30 days. Delete All Chats, and the setting that deletes older chats, remove them at once. We hold no copy, apart from anything you sent us by email or TestFlight.",
  },
  {
    title: "Copies that can stay behind",
    body: "If you use Claude with your own key or through a relay, a picture or PDF of 64 KB or more in a chat that isn't temporary is uploaded to the Anthropic account that key or relay uses. That includes pictures from the camera or screen sharing in a voice chat. Deleting the message, the chat or the app doesn't delete that upload, and Abbey has no way to delete it; it stays until it is deleted in that account. After Clear Chat, Abbey may still recall words from the chat until you write in it again or quit and reopen Abbey. An answer you marked as a Good Answer stays longer, with your question, until you forget it in Teach ABI or the chat is deleted for good. Turning off iCloud sync doesn't remove what is already in your iCloud. To delete that, delete it in Abbey while sync is on and working.",
  },
  {
    title: "Which version this describes",
    body: "Version 1.0.0, build 7 or later. Earlier beta builds don't ask before the first message to an outside service, and don't have Report a Problem.",
  },
  {
    title: "Contact",
    body: `Questions about privacy in the app: ${site.contact.email}. We'll update this page, and its date, when the app changes what it does with your data.`,
  },
] as const;

export const abbeyAppSupport = [
  {
    q: "How do I join the beta?",
    a: "Install Apple's TestFlight app, then open the Abbey AI beta link on your iPhone, iPad or Mac. You need iOS 27, iPadOS 27 or macOS 27.",
  },
  {
    q: "Abbey says no model is available. What can I do?",
    a: "The default needs Apple Intelligence, on a device that supports it and with it turned on in the system's settings. Otherwise choose another source in Abbey's settings: Abbey's own engine, your own model server, or Claude with your key.",
  },
  {
    q: "My chats aren't on my other device.",
    a: "iCloud sync may not work yet in the beta. Until it does, use Export Your Data on the Privacy page, then import the file on the other device. Attached files, keys and downloaded models aren't in the export.",
  },
  {
    q: "How do I get a deleted chat back?",
    a: "Look in Recently Deleted within 30 days. Temporary Chats are never saved, so they can't be brought back.",
  },
  {
    q: "How do I report a bad answer or picture?",
    a: "In build 7 or later, use Report a Problem. It opens an email you can read before you send it. In earlier builds, send feedback from TestFlight or write to us.",
  },
  {
    q: "How do I delete my data?",
    a: "Open Privacy in Abbey's settings. You can delete chats, memory, links, artifacts, connections and keys there. We hold no copy, apart from anything you sent us.",
  },
  {
    q: "Does it cost anything?",
    a: "The beta is free. If you use Claude with your own key, Anthropic charges you for it.",
  },
] as const;
