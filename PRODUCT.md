# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite, React and TypeScript, built as a static single-page app with no backend. All pace calculations run in the browser. Every push to `main` runs all the tests and, if they pass, publishes it to https://run.macbride.me with GitHub Pages.

## Users

One user: the owner, a runner who wants to know the pace a goal finish time needs. There is no secondary audience, so the app does not need to explain running terms or onboard newcomers.

## Product Purpose

Shows the running pace needed to finish a road race in a given time. The user picks a distance, scans the finish times, and reads the pace beside the one they want. Opening a row shows what that run is worth at other distances. The same table can show treadmill speeds instead of paces.

It succeeds when the user can open it and read the right pace straight away, without typing anything.

## Positioning

A pace chart that opens straight to the answer: no ads and no form to fill in before it is useful.

## Operating Context

The core lookup runs from goal time to pace: "I want a 1:45 half marathon. What pace is that?"

Read mostly on a phone. Desktop is secondary but supported.

## Capabilities and Constraints

Confirmed:

- Distances on by default: 5K, 10K, half marathon (21.0975 km) and marathon (42.195 km).
- Distances off by default: 1 mile, 3K, 15K, 10 miles and 50K. A settings page turns each distance on or off, and at least one stays on.
- The table has one row for every 1 sec/km of pace, with the finish time that pace gives. In min/mile it is every 1 sec/mile, and in km/h or mph every 0.1, as treadmills are set.
- Opening a row shows the other distances two ways: at the same pace, and as an equivalent PB from a known prediction formula.
- Rounding must be obvious, and the exact decimal figures must be viewable.
- The unit switches between min/km, min/mile, km/h and mph, one at a time. An opened row shows its exact pace and speed in all four, and the treadmill setting that makes the time.
- The app remembers the distance, unit, open row and scroll position between visits. Switching unit and back always returns to the same row, even after closing the app.
- What the user is looking at stays on screen when the unit, the distances, the size of the screen or the version of the app changes.
- An opened row can be shared as a link that opens the app on that exact row.
- It can be added to a phone's home screen and works without a connection. It opens from a saved copy, updates itself when there is a connection, and never reloads while in use.
- Light and dark modes are both fully supported and follow the device. There is no switch in the app.
- Finding a finish time must not take long scrolling.

Out of scope unless the owner adds them:

- Track distances and custom distances.
- Race splits.
- Accounts.

Undecided:

- The product's name.

## Evidence on Hand

Finish times and paces are calculated from distance and time. Equivalent PBs are estimates from a published formula and must be labelled as estimates. There are no testimonials, usage figures or personal race results on hand, so none should be shown or invented.

## Product Principles

1. The answer comes first. The chart is the opening screen, not something a form produces.
2. Reading beats typing. Scanning to a finish time should be enough to get its pace.
3. Do one lookup well. Goal time to pace leads, and additions must not slow it down.
4. Built for one person. Leave out onboarding, and any explanation or setting the owner did not ask for.
