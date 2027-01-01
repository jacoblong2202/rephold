import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Routes a signed-out visitor may see. Everything else redirects to /login. */
const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot",
  "/auth",
  "/privacy",
  "/terms",
  "/credits",
  "/waitlist",
  "/welcome",
  // What search engines and link previews ask for.
  "/robots.txt",
  "/sitemap.xml",
  "/opengraph-image",
];

/**
 * Where the front door leads someone who isn't signed in: the landing page. The app is
 * for phones, and the site's own address is where people come to hear about it. The landing
 * page sends the phone app, or the app on a home screen, on to /login itself.
 */
const LANDING = "/waitlist";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims(). getClaims()
  // refreshes the session cookies when the token is about to expire, then
  // verifies the token's signature against the project's public signing keys.
  // That check is local (the keys are cached), where getUser() costs a network
  // round trip to Supabase on every single page switch.
  const { data, error } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  // Supabase not answering is not the same as being signed out. Someone who carries a
  // session is let through: the pages hold no data of their own, every request for data
  // is still checked, and the app shows what it has on the phone until it can load.
  const unanswered =
    !user &&
    error !== null &&
    (error.name === "AuthRetryableFetchError" || error.status === 429 || (error.status ?? 0) >= 500) &&
    request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name));

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // Carry any refreshed session cookies onto the redirect.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  // If the project's redirect allow-list doesn't include /auth/confirm, Supabase
  // sends the confirmation link to the Site URL instead. Forward it on, so the
  // code is exchanged rather than dropped by the sign-in redirect below.
  const { searchParams } = request.nextUrl;
  if (!user && !pathname.startsWith("/auth") && (searchParams.has("code") || searchParams.has("token_hash"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    return NextResponse.redirect(url);
  }

  if (!user && !isPublic && !unanswered) return redirectTo(pathname === "/" ? LANDING : "/login");
  if (user && (pathname === "/login" || pathname === "/signup")) return redirectTo("/");

  return response;
}
