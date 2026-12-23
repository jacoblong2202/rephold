# RepHold

**Track every rep. Hold every habit.**

A consistency app for people who lift. Training, protein and habits live on one Today
screen and get ticked off in under 30 seconds a day.

## Who it's for

Gym-goers who already know what to do and want help doing it every day. They open the app
standing in a kitchen or between sets, one-handed, for a few seconds at a time.

## The core loop

1. Open Today. See the ring, the streak, and what's left.
2. Tap to tick: habits (a supplement is just a habit), protein quick-adds, start the session.
3. At 80% the day counts and the streak steps up. The rest is there to finish, not required.

## Rules

- **A day counts** at 80%: the average of training (done or not), food (protein as a share of
  the target) and habits (share of those due). Training is left out on a rest day, habits on a
  day with none due. The rule lives in `computeDay` (`lib/day.ts`) and `recompute_day` (SQL);
  change both together.
- **The first day** counts with one thing logged, so nobody starts on a miss.
- **A workout stays open until it is finished or discarded.** Leaving the session doesn't end it:
  a bar on every other page shows it running and opens it again. Finishing always asks first.
- **A finished workout can still be put right.** It can be edited, moved to the day it was really
  done, or deleted. Both days are counted again, so the streak follows what actually happened.
- **Moving a workout** to another day, or skipping it, changes that one day and never the plan.
- **Streak** = consecutive days that counted. Today doesn't break it until it's over.
- **Streak freezes**: two per Monday–Sunday week, each covering a missed day. A frozen day
  bridges the streak but doesn't add to the count.
- **Today's order**: week, food, habits, then workout beside body weight. Food and habits are used
  most, so they fit on the first screen without scrolling.
- **The tutorial** walks every tab once after setup. Settings can show it again. A new account has
  nothing logged, so it shows example history while it runs, says so, and clears it at the end.
  Example data is never saved.
- **Food targets live in Diet**, under Goals. Settings does not repeat them.
- **Supplements are habits.** One list, one form. An amount ("5 g") is optional on any habit.
- **Progress** is the fifth tab, far right. Week, Month, 3 months and Year sit at the top and set
  every card: gym, calories and protein, weight, habits. Each card opens a pop-up with the detail.
  Ranges are rolling (the last 7 days, the last 30), so a Monday never looks empty.
- **Name, photo and streak** live at the top of Settings.
- **Body weight** is on Today with its goal and date. The date is the plan's until there are
  enough weigh-ins, then it follows their trend. It never counts towards the day.
- "Ate well today" is a private yes/no note. It never counts toward completion.
- Past days are never re-judged. Changing a target or pausing a habit applies from today.

## Voice

Plain, brief, British English. No guilt: a missed day offers a freeze, never a "you failed"
state. No exclamation marks, no streak-shaming, no cheerleading beyond the day-complete moment.

## Surface mode

Operate. Every screen is a tool: scanability, one-tap actions and large targets outrank
expression. Brand lives in the graphite and white, one colour per part of the app, the condensed numerals and the day-complete moment.

One exception: onboarding and the paywall (`/onboarding`) are Persuade. They sell who the person
becomes, not what the app does, in this order:

1. **You**: name, what they want, age and sex, and what else they keep starting and dropping
   (sleep, steps, supplements). RepHold is for all of it, and those answers become the habits offered.
2. **So far, and what it has cost.** How long they have been trying, how many restarts, how long a
   go usually lasts. Then their own sum played back: weeks actually trained against weeks spent
   starting again, and where that leaves them if nothing changes. Adults who paid for a gym see what
   the unused months cost. Then the line they say when they stop, what it has cost them (up to
   three), those lines read back, and the same day next year with nothing changed.
3. **Why it falls apart**, asked straight out, and **the turn**: takes the blame off them, then shows
   the one part of RepHold that deals with it.
4. **Day 90**: where they want to be on that date, and who notices first.
5. **Their week and numbers.** Age, height and weight are slid on a ruler, never typed into a form.
6. **Two ways it goes**: the same date as before and held, side by side. Then they press and hold
   to promise themselves: "No more Mondays."
7. **The plan**, played like the end of a workout: 90 days to what they chose, every day filling in,
   then what they will have done (workouts, weight, habits, protein), what they won't have (restarts,
   weeks lost), what changes (each line they picked, struck through, with its opposite) and four
   stages, one of them the day they pass their usual record.
8. **The paywall**: the date, their wish as if it has happened, who noticed, what starting again has
   cost against the price, every day between now and then, customer quotes, and what is different.
   Both prices stay on screen, and tapping one is the choice.

Every number on these screens is worked out from the person's own answers or from their plan
(`historyOf`, `moneyOf`, `outlookAt` in `lib/onboarding.ts`), rounded, and said as "about". None is
a statistic about other people. Anyone under a year in, or who mostly kept going, skips the sums and
is told they are early. Nobody under 18 is asked about money. No health scares.

The voice here is blunter than in the app: one person talking to another, about what has gone wrong
before and who they become. One short line a screen. The pain is always theirs to pick, never an
accusation, and the next screen always answers it. No stock photos, no invented
statistics, and no review passed off as real: until customers have written some, the quotes in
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
