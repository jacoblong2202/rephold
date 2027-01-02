# RepHold

A consistency app for people who lift: training, food and body weight on one screen, logged in under 30 seconds a day. `PRODUCT.md` says what it is for and `DESIGN.md` how it should look.

The app is a Next.js site built for phones. People use it through the phone shell in `mobile/` (an Expo app that shows the site full screen) or added to a home screen. The open web gets a landing page that collects email addresses.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Signed out, the front door leads to the landing page (`/waitlist`); `/login` is the way into the app.

`.env.local` needs three values:

| Name | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project's address |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Its publishable (public) key |
| `ANTHROPIC_API_KEY` | For food estimates. Server only: never give it the `NEXT_PUBLIC_` prefix |

## On a phone

```bash
npm run phone
```

This builds the app and serves it on port 3001, which is far quicker on a phone than the dev server. Then, in `mobile/`:

```bash
npx expo start
```

Scan the code with Expo Go. The shell looks for the app on this computer, port 3001 first and 3000 second. After changing web code, run `npm run phone` again; after changing `mobile/`, reload Expo. `mobile/` is its own git repository.

## Checks

```bash
npm run lint
npm test
npx tsc --noEmit
```

`npm test` runs the unit tests in `tests/`: the record rules, units, dates, the day and streak logic and the offline queue.

## Where things are

| Path | What lives there |
|---|---|
| `app/(app)` | The app's screens, behind sign-in |
| `app/(auth)` | Sign-in, sign-up, password reset, privacy and terms |
| `app/(site)` | The public pages: `/waitlist` (email only) and `/welcome` (the long version) |
| `app/api/food-scan` | Turns a photo or a description of a meal into an estimate |
| `components/` | One folder per area, plus `ui/` for shared parts |
| `lib/store.tsx` | All of a person's data on the client, and every change to it |
| `lib/outbox.ts` | Changes that wait on the phone when there is no signal |
| `public/sw.js` | Keeps the app's pages on the phone so it opens offline |
| `public/demos/v1` | The 3D exercise demos. `scripts/exercise-demos.mjs` rebuilds them |
| `supabase/migrations` | The database, in order. Every table is limited to its owner |
| `proxy.ts` | What a signed-out visitor may see (this Next.js calls middleware "proxy") |

## Going live

Pushing `main` to GitHub deploys to https://www.rephold.app on Vercel. Database changes are separate: apply the new file in `supabase/migrations` to the Supabase project first.

This Next.js version differs from older ones in places. `AGENTS.md` says where to look before writing framework code.
