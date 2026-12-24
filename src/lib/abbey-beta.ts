/**
 * The Abbey AI release facts, in one place: the home page, the app pages and the
 * product record all read them. When the app is on the App Store, change this file
 * and rebuild. Kept apart from `categories/abbey-app.ts` so the home page carries
 * only what it shows.
 *
 * The link, the button's words and the January date are Donald's (2026-12-24).
 */
export const abbeyBeta = {
  name: "Abbey AI",
  href: "https://testflight.apple.com/join/Kqa3KXJR",
  label: "View Abbey AI Beta",
  release: "Open TestFlight beta. Coming out publicly in the first week of January 2027.",
  platforms: "iPhone, iPad and Mac",
  home: {
    title: "Try Abbey AI before it's out.",
    lede: "An AI chat app for iPhone, iPad and Mac. Talk with Abbey, Aviva or Abi, keep the memories you choose, and make things you can use.",
    points: [
      "Answers on your device by default, with Apple Intelligence.",
      "Makes calculators, charts, tables, boards and canvases you can use.",
      "No Abbey account.",
    ],
  },
} as const;

/** Real screenshots of the app in development (2026-12-24), with sample content. */
export const abbeyShots = {
  macToday: {
    src: "/media/abbey-app/mac-today.webp",
    width: 1280,
    height: 800,
    alt: "Abbey on a Mac: the Today page, with an ask box, quick actions, chats, tasks, calendar and projects.",
  },
  iphoneToday: {
    src: "/media/abbey-app/iphone-today.webp",
    width: 603,
    height: 1311,
    alt: "Abbey on an iPhone: the Today page, with an ask box, tasks, calendar and chats.",
  },
} as const;
