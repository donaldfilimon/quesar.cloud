/**
 * Profile data for `/profile`, ported from mlai `views/Profile.tsx` and
 * `app/api/profile/route.ts`.
 *
 * mlai edited WorkOS first/last name (80 characters each), company and use
 * case. An account here has one `name`, so the display name carries mlai's
 * per-field 80-character cap. Company and use case were WorkOS metadata and
 * have no column here; they are not ported. The name edit itself goes through
 * `authClient.updateUser`; `validateDisplayName` tells the person early, and the
 * server applies the same rule to sign-up and updates.
 */
import { serverFn } from "@/lib/api/client";

export { DISPLAY_NAME_MAX, validateDisplayName, type NameCheck } from "./profile-name";

/** Human label for a linked account's provider id. */
export function providerLabel(providerId: string): string {
  switch (providerId) {
    case "google":
      return "Google";
    case "apple":
      return "Apple";
    case "twitter":
      return "X";
    case "credential":
      return "Email and password";
    default:
      return providerId;
  }
}

/** Honest wording: email/password sign-up here sends no verification mail, so "pending" would mislead. */
export function verificationCopy(
  emailVerified: boolean | null,
  providers: string[] | null,
): string {
  if (emailVerified === null) return "Unknown";
  if (emailVerified) return "Verified";
  if (providers?.includes("credential")) {
    return "Not verified (email/password sign-up sends no verification mail)";
  }
  return "Not verified";
}

export type { ProfileRecord } from "@/lib/api/generated";

/** The caller's own profile and linked sign-in methods. */
export const getProfile = serverFn("profile.getProfile");
