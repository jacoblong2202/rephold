# RepHold

**Track every rep. Hold your streak.**

A consistency app for people who lift. Training and food live on one Home screen and get
logged in under 30 seconds a day. Habits were removed on 2 January 2027: the app tracks gym,
food, body weight and runs. The habit tables and their rows are still in the database.

## Who it's for

Gym-goers who already know what to do and want help doing it every day. They open the app
standing in a kitchen or between sets, one-handed, for a few seconds at a time.

## The core loop

1. Open Today. See the ring, the streak, and what's left.
2. Log a meal or start the session.
3. The first thing logged makes the day count and the streak steps up. The ring fills as the
   plan gets done, and is there to finish, not required.

## Rules

- **A day counts** when a workout or a run is finished, or any food is logged. Showing up is enough, so a
  streak is easy to start and keep. The ring is separate: the average of training (done or not)
  and food (protein as a share of the target), with training left out on a rest day. The rule
  lives in `computeDay` (`lib/day.ts`) and `recompute_day` (SQL); change both together.
- **A workout stays open until it is finished or discarded.** Leaving the session doesn't end it:
  a bar on every other page shows it running and opens it again. Finishing always asks first.
- **A run lives on the phone until it is finished.** Distance, time, pace and each kilometre are
  worked out from the phone's location in `lib/runTracker.ts`; nothing is sent while running, and a
  run closed half-way comes back paused. Finishing asks first, and under 100 metres there is nothing
  to save. Location is asked for only on the way into a run, after a screen that says why, and a run
  logged by hand needs none. The route is the owner's alone: groups may see distance and time,
  never the line. It is drawn as a shape on squared paper, so no map service learns where it was.
  The screen stays on during a run, because a locked phone stops reporting where it is.
- **A finished workout can still be put right.** It can be edited, moved to the day it was really
  done, or deleted. Both days are counted again, so the streak follows what actually happened.
- **Moving a workout** to another day, or skipping it, changes that one day and never the plan.
- **Streak** = consecutive days that counted. Today doesn't break it until it's over.
- **Streak freezes**: two per Monday–Sunday week, each covering a missed day. A frozen day
  bridges the streak but doesn't add to the count.
- **The tutorial** walks every tab once after setup. Settings can show it again. A new account has
  nothing logged, so it shows example history while it runs, says so, and clears it at the end.
  Example data is never saved.
- **Food targets live in Diet**, under Goals. Settings does not repeat them.
- **Progress** is the "You" page, opened from the photo at the top of Today. The tab bar has four
  tabs: Today, Training, Diet, Habits. Week, Month, 3 months and Year sit at the top and set
  every card: gym, calories and protein, weight. Each card opens a pop-up with the detail.
  Ranges are rolling (the last 7 days, the last 30), so a Monday never looks empty.
- **Name, photo and streak** live at the top of Settings.
- **Body weight** is on Today with its goal and date. The date is the plan's until there are
  enough weigh-ins, then it follows their trend. It never counts towards the day.
- "Ate well today" is a private yes/no note. It never counts toward completion.
- Past days are never re-judged. Changing a target applies from today.

## Voice

Plain, brief, British English. No guilt: a missed day offers a freeze, never a "you failed"
state. No exclamation marks, no streak-shaming, no cheerleading beyond the day-complete moment.

## Surface mode

Operate. Every screen is a tool: scanability, one-tap actions and large targets outrank
expression. Brand lives in the graphite and white, one colour per part of the app, the condensed numerals and the day-complete moment.

One exception: onboarding and the paywall (`/onboarding`) are Persuade. They sell one thing with a
name and an end date: **The 90-Day Rebuild** (`PROGRAMME`). Day 90 arrives whatever the person does,
so every screen asks who meets it. The order:

1. **Welcome**: "Day 90 is coming either way", with the date.
2. **You**: the programme card with their name on it as they type, what they are here for, age and sex.
3. **So far, and what it has cost.** "First, the truth" sets the terms: honest answers, kept on the
   phone. Then how long they have been trying, how many restarts, how long a go lasts, and their own
   sum played back: weeks spent starting again over a wall of weeks lit where they trained, and where
   that leaves them if nothing changes. Adults who paid for a gym see what the unused months cost.
   Then the line they say when they stop, what quitting has cost them (up to three), and the
   diagnosis made of those answers: not a fitness problem, a finishing problem. Then the same day
   next year with nothing changed, in their own numbers.
4. **The turn**: where it breaks, asked straight out. Then the blame comes off them ("It was never
   discipline") with three rules that hold them here: 30 seconds a day, one log and the day counts, two
   freezes a week, and an example of the part that answers their struggle. Then the three stretches
   (Show up, Build, Hold) and, for anyone with a record inside the 90 days, a chart of their goes so
   far against this one, with the day they usually stop marked.
5. **Day 90**: what is different on that date, who notices first, and the day itself said as if it
   has happened.
6. **Your plan**: training days, kit, their week, then height, weight and goal weight slid on a
   ruler. A short building
   screen says what was made from which answer, then their numbers.
7. **Two ways it goes**: the same date, unchanged and rebuilt. Then they press and hold to promise
   themselves: "No more Mondays."
8. **The plan**, played like the end of a workout: 90 days to what they chose, every day filling in,
   then what they will have done, what they won't have, what changes (each line they picked, struck
   through, with its opposite) and four stages, one of them the day they pass their record.
9. **The paywall**: the date turns up either way, what starting again has cost against the price,
   every day between now and then, quotes, and what is different. Both prices stay on screen.
10. **Day 1 of 90**: it has started, and one thing logged today makes it count. This button saves
    the plan and opens the app.

Every number on these screens is worked out from the person's own answers or from their plan
(`historyOf`, `moneyOf`, `outlookAt` in `lib/onboarding.ts`), rounded, and said as "about". None is
a statistic about other people. Anyone under a year in, or who mostly kept going, skips the sums and
is told they are early. Nobody under 18 is asked about money. No health scares.

The voice here is blunt, and harsher than anywhere else in the app: one person telling another what
their own answers add up to. The pain is named plainly ("a gym you weren't in", "a finishing
problem"), but it is always built from what they picked, the blame lands on the pattern and never on
the person, and the turn always answers it. The photos are generated scenes with no recognisable
person in them and carry no information. No invented statistics, no before-and-after stories, and no
review passed off as real: until customers have written some, the quotes in
`lib/testimonials.ts` are marked "Example", and they disappear once payments are on. Example screens are marked "Example". The struggle, the wish and every answer about the past stay on the device and
are never saved to the account.
Calorie targets there are an estimate from fixed rules (`lib/targets.ts`) with safety limits, and
say so. Protein is 1.6 g for each kilogram when losing or holding weight and 1.8 g when gaining,
worked out on a healthy weight for the person's height so extra body fat doesn't inflate it. Fat is
30% of calories and carbohydrate is the rest. The sources are in that file.

## Not in this version

Exercise demo videos, AI coaching, social features,
taking payments. The paywall is a screen only for now (`PAYMENTS_LIVE` in
`lib/purchases.ts`): either price lets everyone in and nothing is charged. RevenueCat goes in
`purchase` in the same file.
