/** Turns a sign-in service error into something worth reading. */
export function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match. Try again.";
  if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox for the link.";
  if (m.includes("already registered")) return "That email already has an account. Sign in instead.";
  if (m.includes("password should be different")) return "That's your current password. Choose a different one.";
  if (m.includes("password should be")) return "Use a password with at least 8 characters.";
  if (m.includes("rate limit") || m.includes("only request this after")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("session missing")) return "That reset link has run out. Ask for a new one from the sign-in page.";
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("abort") || m.includes("load failed"))
    return "Couldn't reach the server. Check your connection.";
  return message;
}
