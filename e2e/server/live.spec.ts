import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "synthetic-e2e-password-2026";
let accounts = 0;

async function signUp(page: Page, next = "/profile") {
  const email = `e2e-${Date.now()}-${++accounts}@example.com`;
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: "Need an account? Create one" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Synthetic Person");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === next);
  return email;
}

/** Fails the test on any uncaught error or server failure the page meets. */
let clients = 0;
test.beforeEach(async ({ page, context }) => {
  await context.setExtraHTTPHeaders({ "x-real-ip": `198.51.100.${++clients}` });
  page.on("pageerror", (error) => {
    throw error;
  });
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 500)
      throw new Error(`${response.status()} ${response.url()}`);
  });
});

test("a signed-out visitor is asked to sign in and offered only configured methods", async ({
  page,
}) => {
  await page.goto("/console");
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /passkey/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /google|apple|with x/i })).toHaveCount(0);
  await page.getByLabel("Email", { exact: true }).fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password-2026");
  await page.locator("form").getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
});

test("profile: rename, sessions, sign out, sign in again, delete", async ({ page, browser }) => {
  const email = await signUp(page);
  await page.getByLabel("Display name").fill("Renamed Person");
  await page.getByRole("button", { name: /save/i }).click();
  await expect(page.getByRole("button", { name: /Renamed Person/ })).toBeVisible();

  // A second browser signs in and is revoked from the first.
  const other = await browser.newContext();
  const second = await other.newPage();
  await second.goto("/login?next=/profile");
  await second.getByLabel("Email", { exact: true }).fill(email);
  await second.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await second.locator("form").getByRole("button", { name: /sign in/i }).click();
  await expect(second.getByLabel("Display name")).toHaveValue("Renamed Person");
  await page.reload();
  await expect(page.getByRole("listitem").getByText("This device")).toHaveCount(1);
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByRole("button", { name: "Revoke", exact: true })).toHaveCount(0);
  await second.reload();
  await expect(second.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await other.close();

  await page.getByLabel("Type your email to confirm").fill(email);
  await page.locator("#delete-password").fill("wrong-password-2026");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /password/i })).toBeVisible();
  await page.locator("#delete-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
});

test("a passkey added on the profile signs the owner in", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await signUp(page);
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  await context.clearCookies();
  await page.goto("/login?next=/profile");
  await page.getByRole("button", { name: /passkey/i }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Synthetic Person");
});

test("console: notes persist, chat needs consent, audits open and delete", async ({ page }) => {
  await signUp(page, "/console");
  await page.getByLabel("Note", { exact: true }).fill("A synthetic field note.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("A synthetic field note.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("A synthetic field note.")).toBeVisible();

  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  const prompt = page.getByLabel("Prompt", { exact: true });
  await expect(prompt).toBeDisabled();
  await page.getByRole("button", { name: "Accept AI audit policy" }).click();
  await prompt.fill("What is current?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("A scripted reply.")).toBeVisible();
  await prompt.fill("FAIL please");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  // The exchange outlives the page: it is reopened from its sealed audit.
  await page.reload();
  await page.getByRole("button", { name: /What is current\?/ }).first().click();
  await expect(page.getByText("A scripted reply.")).toBeVisible();

  await page.getByRole("tab", { name: "Usage" }).click();
  await expect(page.getByRole("tabpanel", { name: "Usage" })).toContainText("scripted");
  await page.getByRole("tab", { name: "My audits" }).click();
  await expect(page.getByRole("tabpanel", { name: "My audits" })).toContainText("scripted");
});

test("studio: the starter interface saves and shows the owner's own figures", async ({ page }) => {
  await signUp(page, "/studio?tab=interfaces");
  await page.getByRole("button", { name: "Create interface" }).click();
  await expect(page.getByText(/Saved conversations/)).toBeVisible();
  await expect(page.getByText("Shown after you save")).toHaveCount(0);

  await page.goto("/studio?tab=api");
  await page.getByLabel("Key name").fill("reader");
  await page.getByRole("button", { name: /create/i }).click();
  await expect(page.locator("code", { hasText: /^qsr_/ })).toBeVisible();
});

test("studio: agents, an experiment, an artifact and a project are kept", async ({ page }) => {
  // Every tab's panel stays mounted, so fields are found inside their own editor.
  const editor = (noun: string) => page.getByRole("region", { name: `${noun} editor` });
  await signUp(page, "/studio?tab=agents");
  for (const name of ["First agent", "Second agent"]) {
    await page.getByRole("button", { name: "New agent" }).click();
    await editor("agent").getByLabel("Name", { exact: true }).fill(name);
    await editor("agent").getByLabel("Instructions", { exact: true }).fill("Answer in one sentence.");
    await page.getByRole("button", { name: "Create agent" }).click();
    await expect(page.getByRole("region", { name: `Chat with ${name}` })).toBeVisible();
  }

  await page.goto("/studio?tab=lab");
  await page.getByRole("button", { name: "Accept AI audit policy" }).click();
  await editor("experiment").getByLabel("Prompt", { exact: true }).fill("What is current?");
  await editor("experiment").getByLabel("First agent").check();
  await editor("experiment").getByLabel("Second agent").check();
  await page.getByRole("button", { name: "Run experiment" }).click();
  await expect(page.getByText("A scripted reply.")).toHaveCount(2);

  await page.goto("/studio?tab=artifacts");
  await editor("artifact").getByLabel("Title", { exact: true }).fill("A kept artifact");
  await editor("artifact").getByLabel("Body", { exact: true }).fill("Version one.");
  await page.getByRole("button", { name: "Create artifact" }).click();
  await editor("artifact").getByLabel("Body", { exact: true }).fill("Version two.");
  await page.getByRole("button", { name: "Save version" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(editor("artifact").getByLabel("Body", { exact: true })).toHaveValue("Version one.");

  await page.goto("/studio?tab=projects");
  await editor("project").getByLabel("Name", { exact: true }).fill("A kept project");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.reload();
  await expect(page.getByRole("region", { name: "Your projects" })).toContainText("A kept project");
});

test("admin and workspace sources state what is refused or not configured", async ({ page }) => {
  await signUp(page, "/admin");
  await expect(page.getByText(/not .*administrator|administrators only|ADMIN_EMAILS/i).first())
    .toBeVisible();
  await page.goto("/console/workspace");
  await expect(page.getByText(/not configured|no OAuth client/i).first()).toBeVisible();
});

test("a contact inquiry is accepted by the server", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Name", { exact: true }).fill("Synthetic Person");
  await page.getByLabel("Email", { exact: true }).fill("synthetic@example.com");
  await page.getByLabel("Message", { exact: true }).fill("A synthetic inquiry for the e2e suite.");
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("status").filter({ hasText: /\w/ }).first()).toBeVisible();
});

test("a Quasar site page is addressed by query and says when none is chosen", async ({ page }) => {
  await page.goto("/quasar/site");
  await expect(page.getByRole("heading", { name: "No site chosen" })).toBeVisible();
});
