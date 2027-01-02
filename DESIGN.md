# RepHold design system

Dark only. Mobile-first at 390px; on desktop the phone column (max 430px) sits centred.
Apple's Liquid Glass is the visual reference, reproduced in CSS. Tokens live in
[app/globals.css](app/globals.css).

## Landing page

`/welcome` (`components/landing`) is the one page wider than the phone column: up to 1120px, with
the same tokens, materials and voice. Root layout no longer holds the column; the `(app)` and
`(auth)` layouts do. A glass capsule at the top holds the name, Sign in and the one white button.

- **Hero.** The headline on the left, `PhoneDemo` on the right (under it on a phone). The demo is
  the Today screen drawn at 390px and scaled, with an example day. It plays once when it comes into
  view (two habits, a scanned meal, the day counts at 80%), then it is the visitor's to tap. A touch
  stops the script for good; "Play again" restarts it. With reduced motion the finished day is simply there.
- **Sections.** Three facts, what gets in the way, one answer for each (a card in that part's colour:
  the old line is struck through and one small piece of the app plays once), questions, and the email form.
- **Motion.** The page rises in under the splash like the first screen of the app. Each block rises
  28px once as it is scrolled to. The phone and the two chips beside it drift at different speeds
  while the hero leaves. Nothing loops.
- **Email.** `joinWaitlist` (a server action) adds the address to `waitlist`, which takes inserts
  from anyone and can be read by nobody through the API.

Every figure on it is a rule of the app or an example on an example screen. No reviews, no statistics.

## Two surface tiers

| Tier | Class | Used for | Recipe |
|---|---|---|---|
| Content | `.material`, `.pane` | Cards, lists, tiles | Liquid Glass optics without blur: `--lg-sheen` across the face, `--lg-rim` lit upper-left edge, soft lift, 28px radius. `.pane` (Today, onboarding) sits over the glow and does blur |
| Functional | `.glass`, `.glass-sheet` | Tab bar, bottom action bar, sheets, toasts | The same sheen and rim over a 26px blur with 180% saturation, and a drop shadow |

Cards carry no backdrop blur on purpose: behind them is only the page's smooth glow, and a blur on
every card of a long list costs frames on a phone.

Glass is only for controls that float above content. Never put glass on glass: anything
sitting on either tier uses plain fills (`bg-fill`, `bg-fill-strong`).

## Colour

Graphite. Neutral near-black surfaces, a warm white for tapping and for the day, and one colour for
each part of the app. The rule is one colour, one job, on every page.

| Token | Value | Use |
|---|---|---|
| `base` | `#09090B` | Page background, with a fixed light behind the top of the page (`.ambient`) in the page's colour: an even wash across the whole top edge over a wide, shallow arc that cools toward indigo, both with eased falloff and a fine grain against banding. Inside the app only Running shows it: every other screen has the same warm sky (`.today-sky`, placed once by the app shell), and setup has its photos |
| `raised` / `raised-2` / `sheet` | `#141415` / `#1E1E20` / `#202022` | Solid surfaces and pop-ups |
| `ink` / `ink-2` / `ink-3` | `#F4F6F8` at 100 / 72 / 56% | Primary, secondary, tertiary text |
| `cta` / `on-cta` | `#F0F0EA` / `#0B0B0C` | The one main button on a page, and its text |
| `day` | `#F0F0EA` | The day and the week: done days, the ring, the streak |
| `food` | `#E5A76A` | Food. Protein is the same shade, carbs `#F0D2AC`, fat `#B27E42` |
| `train` | `#93A4F0` | Workouts. The muscle map runs `#373C50`, `#454F86`, `#6C7BC9`, `#93A4F0`, `#D6DEFF` |
| `habit` | `#88D4C3` | Habits, all of them |
| `weight` | `#D46F9B` | Body weight |
| `run` | `#62B6FF` | Running: the run card, a run under way, its route and its bars |
| `glow` | `#8C8F96` | A neutral light. Onboarding used it before it took `signal` |
| `accent` / `accent-dim` | the page's own colour | Ticks, rings, bars, chosen answers |
| `line` / `line-strong` | white hairlines | Borders |
| `danger` | `#FF6B5E` | Destructive actions only, never for missed days |

Body text stays at 72% or above for contrast on the dark base.

### Colour by area

| Where | Colour |
|---|---|
| Main button, everywhere | white (`cta`) |
| Today's week rings, streak | white (`day`) |
| Diet, and the food card on Today | apricot (`food`) |
| Training, a live workout, and the workout card on Today | periwinkle (`train`) |
| Habits, and every habit tile | seafoam (`habit`) |
| Body weight | rose (`weight`) |
| Running, a run under way, and the run card on Today | sky blue (`run`) |

- `accent` is never written by hand. `data-area` on the document (set in `AppShell`) picks the
  page's colour, and `accent`, `accent-dim` and the light behind the page follow it. With no area
  (sign-in, settings) the accent is white. Onboarding takes the vermilion `signal`.
- `lib/habitLook.ts`: `inHue(hue)` swaps the accent for everything inside a card, so its ticks, dots,
  bars and squares follow, and `tint(hue)` with `.tint` lights one corner. `habitLook(name)` gives a
  habit its icon. Habits share one colour, so the icon and the name tell them apart.
- Colour never stands alone: a done habit also shows a tick.
- Checked for colour-blind eyes: the colours stay apart for protan and deutan vision. Dark text on
  any of them is 6.2:1 or better (rose is the lowest), and each is 5.8:1 or better on a card.
- No colour is written as a number outside `app/globals.css`, apart from `public/offline.html`, the
  manifest and the browser theme colour, which cannot read the tokens.

## Type

System sans for text. **Barlow Condensed** 600/700 (`.num`) for numerals: streaks, grams,
weights, reps.

| Token | Size | Use |
|---|---|---|
| `display` | 56 | Hero numbers |
| `title1` | 34 | Screen titles |
| `title2` | 24 | Card titles |
| `headline` | 18 | Row titles |
| `body` | 17 | Default |
| `callout` | 15 | Supporting text |
| `caption` | 13 | Labels, metadata |

## Shape

Concentric radii: inner = outer − inset. Sheet 32, hero card 32, card 28, tile 20, control 12, row
highlight 22 (card 28 − 6px inset). Pills are fully round.

## Layout

- 24px screen gutters, 12px between cards.
- Text is Inter. Numbers are Barlow Semi Condensed at 600 (`.num`), and each page leads with one big one.
- Cards are 4% white with an inset ring, a top highlight and a 170° wash of their colour (`.material.tint`).
  Small actions are 44px circles (`.round`); the one main action is a 58px white pill.
- Minimum tap target 44px; daily actions are 58px or taller.
- Floating glass capsule tab bar with four tabs (Today, Training, Diet, Habits). The active pill and icon
  answer the tap itself, before the page swaps: the pill slides in 180ms as a CSS transform, so a
  page being drawn never holds it up. No spring, no waiting on the route.
  Sub-pages swap it for a glass action bar holding the one primary action.
- You (`/progress`) is not a tab. The photo on Today opens it, and the chart button on Training, Diet and
  Habits opens it at that part. It holds the profile, one range picker (W, M, 3M, Y), a card for the gym,
  calories, protein, weight and habits, and Settings behind the cog. Its back button returns to where it was opened.
- The gym detail leads with the muscle map: the body front and back, each muscle brighter the more sets it had
  (the brightest is five sets a week), traps included on both sides. Tapping a muscle or its row shows its number.
- `GrowSheet`: the solid grey pop-up (`--color-sheet`) behind each card on You. It opens
  at about four fifths of the screen, scrolling raises it to full screen, pulling down at the top closes it.
- `HabitTiles` on Today: two across, the same glass as every other card with the habit colour in
  one corner. Done, a see-through wash of that colour crosses the tile and the border lights; it is
  never a solid fill. The whole tile is the tap. A counted habit washes across a step at a time and
  has a minus.
- Habit rows on the Habits page slide left to show a red Delete that comes in from the right edge.
  Delete never acts by itself: a sheet says what goes (every tick, the streak, the history) and
  offers pausing instead. Only one row is open at a time and a tap puts it away. Deleting is also
  in Edit, for anyone who can't swipe.
- Adding a habit needs a name and nothing else. Suggestions add with one tap and the sheet stays
  open for the next; days, time and counting sit folded under one row.
- The food camera: one full-screen viewfinder and one button, nothing to choose. The photo stays
  while it is worked out; a tick lands on it, then the result sheet rises over it and its numbers
  count up from nothing, once (about 1.1s, calories first). Touching a number ends the count.
- `DaySquares`: habit days as small squares, one hue from dim to full. A row for a week, a
  calendar for a month, week columns for three months and a year.
- Weight is always the smooth line (`WeightLine`). It passes through every weigh-in and never
  overshoots one. Calories and protein are separate bar rows, never two scales on one chart.

## Motion

| Moment | Duration |
|---|---|
| Press feedback | 90ms down, 280ms release with a little spring |
| Page arrives | blocks rise 12px in turn, 420ms each, 30ms apart, 135ms at most |
| Tick | ~220ms, plus one ring that fades out when it was just tapped |
| Numbers | glide to the new value in 600ms, only when something was logged |
| Progress ring / bars | fill from empty on arrival (600–700ms), 350–500ms on a change |
| Chart bars / weight line | stand up or draw left to right, 480–800ms |
| Rows added or removed | make room, or close the gap, in 280ms |
| Segmented control, switch | the pill slides, 300ms |
| Pop-up | spring up; pull the top down to close |
| Day complete | ~900ms, auto-closes after 3.4s |
| Workout complete | each number counts in under a second, holds 250ms, flies to its slot in 500ms; a tap skips to the end |
| Onboarding step change | 440ms, both steps slide together and neither ever fades |
| Tutorial | the light moves to the next part in 460ms |
| Onboarding reveal | chart line ~900ms, numbers count up ~600ms, once |

Motion answers something: a page arriving, a tap, a number that changed. Nothing loops while the
page is at rest, with one exception: the dot on the live workout bar pulses, because a clock is running. The CSS pieces are in `app/globals.css` (`enter`, `fill-in`, `grow-up`, `draw-in`,
`pop-in`, `step-in`) and the rest in `components/ui/motion.tsx` (`RollingNumber`, `GrowRow`, `Unfold`).
Pop-ups go outside cards: a moving or blurred parent would trap their fixed layer.

Ease-out-quint throughout. `prefers-reduced-motion`, `prefers-reduced-transparency` and
`prefers-contrast` are all honoured (Framer Motion `reducedMotion="user"` plus CSS fallbacks
that swap blur for solid fills and strengthen borders).

## Onboarding and paywall

The one Persuade surface, in the app's own theme: blue-black base, warm white ink, the vermilion
`signal` as its accent and `.pane` dark glass for cards. One question a screen, a five-part progress
bar (You, So far, The turn, Day 90, Your plan), and one white button in the glass action bar.
Questions and choices sit on plain fills; a chosen answer takes the accent border and dim accent fill.
Eight screens have a photo fixed behind them (`Backdrop`, art in `components/onboarding/art`): a
figure on a ridge for the welcome and Day 1, fog for the truth, an empty gym for the money, a dim
bedroom for next year, first light for the turn, a summit for Day 90 and a path for the paywall.
Photos fade between screens while the steps slide, are shaded into the base so text keeps its
contrast, and never carry meaning. Three have a five-second loop over the still
(`public/onboarding`), which does not play with reduced motion. The programme card
(`ProgrammeCard`) is the object the flow is about: "90 days / The Rebuild", 90 squares, both dates
and their name. Reveal screens without a photo lift a soft vermilion pool behind them; the cost uses
a 124px numeral over a wall of weeks, one square each, lit only where they trained. The record chart
draws their goes so far as grey teeth, then this one as a single vermilion line through the marked
day. The building screen fills a bar over 2.6s, ticks its lines and moves on by itself.
The promise is a 216px ring that fills over 1.5s while held and empties on letting
go; it has no button, and one press is enough from a keyboard, a screen reader or with reduced motion.
The plan (`PlanReveal`) is the one screen that plays itself and the one place in onboarding where all
four area colours appear, each on its own number: the date counts up on a full curtain, 90 squares
fill in, then each number is counted at 148px on a half curtain and flown to its tinted tile. After
that the page scrolls itself, until the person scrolls, through the zeros counting down, each picked
line struck through with its opposite rising under it, and four stops on a line that draws as each
comes into view. Confetti twice: a small pop when the numbers have landed, cannons at the last stop.
The button to the paywall arrives with the first. Skip, or reduced motion, lands on the finished
page. Its curtains and Skip are portalled to the body, since a step sits inside a moving parent. Age, height and weight use `Ruler`: a 104px numeral over a strip of marks that slides
under an accent needle and fades out at both edges. The number can also be tapped and typed. Blocks
spring into place in turn (`Rise`), and the phone taps in time (`useBeats`): `selection` for each
mark, `light` for long marks and timeline stops, `medium` for a choice or Continue, `success` when a
reveal lands. With reduced motion nothing moves by itself and the timed taps are off. The paywall opens under
its photo on a 40px headline, the cost of starting again struck through over the price, and a wall of days, one square each, with training days in full accent. Its action
bar is `PlanDock`: both prices on one glass panel, yearly in accent. Both are shown as a price a
month so they compare at a glance; yearly says "Billed annually" and the full amount in small type
beneath, so what is charged is always on the screen. Quotes slide on every 4.8s while they can be read and stop for good at
the first touch, the one exception to nothing looping at rest. Glass stays on the action bar only.
The paywall has no close button.

## Live workout

- **Running totals.** Time, weight lifted and sets ticked sit in a glass strip that stays at the
  top of the session while the list scrolls under it. The clock runs off the start time.
- **Sets.** A set slides left to show Remove (`SetRow`), the way a habit does, and the sets after
  it move up a number. "Remove set" under the list takes the last one, for anyone who can't swipe.
  Added and removed rows are kept on the session (`rows` on its plan), so they survive leaving it.
- **Order.** "Reorder" opens a sheet of the exercises: drag by the handle, or step with the arrows.
  Only the session changes; the workout keeps its own order.
- **Records.** Orange (`--color-record`) with the flame is for a personal record and nothing else:
  the set's row and tick while logging, the record card and that set afterwards.
- **Finishing asks first**, in a sheet that says how many sets are ticked and how many are not.
- **The bar.** A workout that is still open shows on every other page as a glass bar
  (`LiveWorkoutBar`): name, clock (or the rest counting down), sets, Open, and a bin that asks
  before discarding. It sits above the tab bar or a page's own action bar, on the bottom edge
  otherwise, and pages and toasts make room for it (`html[data-live]`).
- **Completion.** Played over the summary itself (`WorkoutComplete`). The tick lands with a small
  burst of paper, then each number comes up big in the middle of the screen, is counted, and flies
  to its slot in the card at the top: time, sets, exercises, reps, weight lifted, records. A slot
  stays empty and faint until its number arrives. Every step of a count is a selection tick, the
  count stops on a heavier tap and the landing is a light one; a record lands in orange with its
  own sparks. When the last one is home, paper fires in from both bottom corners (`Confetti`, one
  canvas, the area colours) on the success pattern, and the rest of the page rises in under the
  numbers, one part at a time. A tap anywhere skips to that. With reduced motion there is no
  count and no paper: the finished page is simply there. If finishing also made the day count,
  that celebration waits until the session screen is left (`lib/moments.ts`), so the two never stack.
- **Sharing.** Under a finished workout's numbers, once the count is over, sit two tiles
  (`AfterWorkout`): Share, and Progress photo straight after finishing. Share opens a sheet
  (`ShareWorkout`) with the picture that will be sent, drawn on a canvas on the phone
  (`lib/shareCard.ts`) in the app's own fonts and colours. The looks are picked from a
  row of chips. Card is a whole 1080 by 1920 story; the rest are PNGs with nothing behind them,
  sized to what is on them and shown on grey squares: Stats (three numbers stacked), Strip (one
  band), Receipt (a till receipt of every exercise), Outline (the weight as a hollow number),
  Barbell (the weight over a loaded bar, with the gain on last time), the weight as elephants,
  cars, pianos or buses (offered from a piano's worth up), Record (a stamp in the record colour,
  offered when there is a record) and Tape (a measuring tape up the edge, story-sized). A photo can go behind any of them, which makes a
  whole story. Share opens the phone's share sheet; Copy puts a see-through one on the clipboard
  to paste into a story. In the phone shell both go through `mobile/App.tsx`.
- **Progress photos.** Kept in a private storage bucket with a small thumbnail on the row
  (`lib/photos.ts`). Progress has a card with the latest four; its pop-up sets the first beside
  the latest, then lists them all, and a photo opens full size with Delete, which asks first.
  They wear no area colour and are never shown to a group.
- **Afterwards.** A finished workout can be moved to another day or deleted, from its own page
  (the three dots) or from its row in History (`SessionActions`). Moving lists the last two weeks
  and takes any earlier date; it offers Undo. Deleting asks first and says how many sets go with it.

## Opening the app

A fresh load, which is what opening the app from the home screen is, starts with the splash:
`Splash` in the root layout, plain HTML over everything on the bare base colour. The mark draws
itself (ring 560ms, tick 280ms) with the name under it. `lib/launch.ts` lets it go once the mark
has drawn and the first screen has its data, and never holds it past six seconds. It fades with
the mark swelling slightly while the first screen loads in under it: the same `.enter` rise as a
change of tab, but from 28px lower, slower (760ms) and more spread out (80ms apart), with bars
filling after their card lands and the tab bar following a beat behind. The page stays hidden
under the splash until then, so nothing plays unseen. `<html data-launch>` carries the step:
unset, `in`, then `done`. A change of tab never sees any of it. With reduced motion the mark is
simply there and the splash fades.

The phone shell (`mobile/App.tsx`) shows the mark's empty ring on the same colour, in the same
place, until the page says its own splash is on screen, so the two read as one.

## Tutorial

`Tour` (`components/Tour.tsx`, mounted by `AppShell`) runs over the real pages once, straight after
setup, and again from Settings. Ten stops across the four tabs and You: on Today the day, food, habits and
the workout; on Training the week and the day's workout; on Diet the day against its goals; on
Habits the list; on You the gym card and the weight card. Each stop opens its own tab, lights
one part (`data-tour`) and dims the rest, with a card naming the tab, one heading and one or two
short sentences. A part too tall to sit beside the card keeps its top in the light. Skip is always
there and ends on Today. Nothing under it can be tapped. `lib/tour.ts` remembers whether it is due,
on the device.

**Example data.** On an account with nothing logged, the pages show nine weeks of example history
while the tutorial runs, built from the person's own plan, habits and targets (`lib/example.ts`).
The card says so on every stop. It exists only in the store's output: it is never saved, kept on
the phone or sent, saving is switched off while it shows, and it is gone when the tutorial ends.

## Interaction rules

- Every daily action is one tap with an optimistic update; a failed save rolls back quietly
  with a toast.
- Every screen has a skeleton, an empty state that teaches the next step, and an error state
  with retry.
- Destructive actions confirm inline; adding protein offers Undo instead. Finishing or discarding
  a workout confirms in a sheet, since either ends something that took an hour.

## Social

Two sides behind one switch: Partner and Groups (`components/social`).

- **Partner.** One person, invited with a code of their own. Partners see each other's day, streak,
  food, training and body weight from the moment they pair up, and the invite, the code sheet and the
  empty page all say so. Groups still show only name, photo, streak, days counted and workouts.
- **One colour a person.** You are the vermilion, your partner the cream, on every card. Each card is
  two halves under a small face and name.
- **Levels, not rings.** Today is two glasses standing side by side, filled as far as the day has got.
  Food is three smaller ones a person: kcal, protein and fat against their own goals, empty without a goal.
- **Training** is the week as seven tiles (filled with a dumbbell when done, dashed when planned, dim
  otherwise), today's workout with Done or To do, and the weight lifted. **Weight** is the 30-day line
  over a wash of the person's colour, with the latest weigh-in and the change.
