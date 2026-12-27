---
name: Pace chart
description: A running pace table drawn as track lanes, with goal times painted across it.
colors:
  ground: "#ffffff"
  ground-dark: "#15171a"
  ink: "#17191c"
  ink-dark: "#f0f2f4"
  soft: "#565c64"
  soft-dark: "#a7adb5"
  line: "#d3d7dc"
  line-dark: "#363b41"
  raised: "#f4f5f7"
  raised-dark: "#1f2226"
  edge: "#858c95"
  edge-dark: "#7d858e"
  lane: "#b0382a"
  lane-dark: "#bd4030"
  on-lane: "#ffffff"
  mark: "#b0382a"
  mark-dark: "#ee7a64"
typography:
  pace:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.5625rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 112"
  finish:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 112"
  title:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 112"
  section:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.4
  setting:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.4
  figure:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.6
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 112"
  tab:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  control:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
  goal:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
  label:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
  note:
    fontFamily: "'Archivo Variable', sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  control: "6px"
  switch: "1rem"
spacing:
  gutter: "1.25rem"
  row: "2.875rem"
components:
  lane:
    textColor: "{colors.ink}"
    typography: "{typography.pace}"
    height: "{spacing.row}"
    padding: "0 1.25rem"
  lane-hover:
    backgroundColor: "{colors.raised}"
  lane-active:
    backgroundColor: "{colors.line}"
  lane-open:
    backgroundColor: "{colors.lane}"
    textColor: "{colors.on-lane}"
  goal-line:
    textColor: "{colors.mark}"
    typography: "{typography.goal}"
    height: "2rem"
    padding: "0.125rem 3.25rem 0.125rem 1.25rem"
  details:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    padding: "0.75rem 1.25rem 1rem"
  jump-button:
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: "2.75rem"
    padding: "0 0.625rem"
  jump-button-current:
    textColor: "{colors.mark}"
  tab:
    textColor: "{colors.soft}"
    typography: "{typography.tab}"
    rounded: "{rounded.control}"
    height: "2.875rem"
    padding: "0 0.75rem"
  tab-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  unit-switch:
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  unit-switch-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  share-button:
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: "2.75rem"
    padding: "0 0.875rem 0 0.625rem"
  icon-button:
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    size: "2.75rem"
  settings-switch:
    rounded: "{rounded.switch}"
    width: "3.25rem"
    height: "2rem"
  settings-switch-on:
    backgroundColor: "{colors.ink}"
---

# Design System: Pace chart

## Overview

**Creative North Star: "The Painted Lane"**

A pace table drawn like a running track. Each second of pace, or 0.1 of speed, is a full-width lane, separated by wide painted lines. Round finish times are thick red lines painted across the lanes, each sitting between the last pace that makes the time and the first that misses it.

The ground is plain white or near-black, and almost everything on it is neutral ink. The owner rejected an all-red screen, so red is kept for the goal. Light and dark are equal versions of the same design. They follow the device, and the app has no switch for them.

Motion is short and tied to an action. The one authored moment is the goal line painting from left to right after a jump. The other movements only show a state change: details unroll, the chevron turns, a switch slides, a tapped time or distance glides to the middle of its strip. With reduced motion on, all of them are removed and scrolling is instant.

**Key Characteristics:**

- Full-width lanes with 2px lines, finish time on the left and pace on the right.
- Pace is the largest text on the screen.
- One typeface, with tabular figures everywhere and slightly expanded numbers in the table.
- Red for the goal only; neutral ink for every other selected state.
- Flat surfaces, with no shadows.
- The interface states how each figure is rounded, next to the figure.

## Colors

Neutral greys with a slight blue cast, and one track red. Each name without a suffix is the light value; its `-dark` partner replaces it when the device is in dark mode. Component tokens name the light value.

### Primary

- **Track Red, lane** (`lane`): fill of the opened lane, with white text (`on-lane`) in both modes.
- **Track Red, mark** (`mark`): goal lines and their text, and the border and text of the current jump time. It equals `lane` in light mode. In dark mode it is lighter, so red text stays readable on near-black.

### Neutral

- **Ground** (`ground`): the page, and text on ink fills. It is also set as the browser theme colour in `index.html`.
- **Ink** (`ink`): main text, focus outlines, and the fill of selected tabs, the pressed unit and switches that are on.
- **Soft Ink** (`soft`): column labels, notes, units, decimals, chevrons and unselected tabs.
- **Lane Line** (`line`): lines between lanes, borders of the jump buttons and the pressed background. It is decorative and too faint to be the only sign of a control or state.
- **Raised** (`raised`): the opened lane's details, and hover backgrounds.
- **Edge** (`edge`): switches that are off, the share button border, the hovered jump button border and the scrollbar.

### Named Rules

**The Goal Red Rule.** Red means the goal: the opened lane, the goal lines and the current jump time. Selected tabs, the unit switch and settings switches use ink. If something red does not answer "which time am I after?", it should be ink.

**The Two Reds Rule.** Use `lane` for fills under white text, and `mark` for lines and text on the ground. They differ in dark mode, so they are not interchangeable.

**The Both Modes Rule.** A colour that needs a different value in dark mode gets one at the same time as its light value. Check both before calling a change done.

## Typography

**Font:** Archivo Variable with its width axis, self-hosted, falling back to `sans-serif`.

One family does everything. Hierarchy comes from size, weight and width. Figures are tabular across the whole app, so digits line up down the lanes.

### Hierarchy

- **Pace** (700, 1.5625rem, line height 1, width 112%): the answer in each lane.
- **Finish** (500, 1.3125rem, line height 1, width 112%): the finish time in each lane. It goes to 700 when the lane is open.
- **Title** (700, 1.3125rem, line height 1.15, width 112%, -0.01em): the distance name, or "Settings".
- **Section** (700, 1.125rem): headings within settings. **Setting** (500, 1.125rem) is a row label below it.
- **Figure** (600, 1.0625rem, width 112%): exact figures in the details. Comparison table figures use the same weight and width at 1rem.
- **Tab** (600, 1rem) and **Control** (600, 0.9375rem): distance tabs, and the jump and share buttons. The unit switch is 600 at 0.8125rem.
- **Goal** (600, 0.875rem): goal line text. The time itself is 700 at width 112%.
- **Label** (500, 0.8125rem): column labels, table headings and units.
- **Note** (400, 0.8125rem): explanations in the details. The settings introduction is 0.9375rem.

### Named Rules

**The Wide Figures Rule.** Width 112% is for the title and for times and paces in the lanes, goal lines and details. Labels, notes, tabs, jump buttons and settings rows stay at normal width.

**The Dimmed Decimals Rule.** Exact figures show two decimals, set at 0.8em, weight 500 and soft ink. The whole seconds stay dominant and the decimals line up.

## Layout

The app fills the screen height and only the lanes scroll. From top to bottom: title with unit switch and settings, column labels, lanes, jump strip, distance tabs. The two controls used most sit at the bottom, within reach of a thumb.

- **Gutter:** 1.25rem on both sides. Lanes and lines run the full width, and their text sits inside the gutter.
- **Pace column:** the unit switch, column labels and goal line text end 2rem short of the right gutter, so they line up with the paces and not the chevrons. The unit switch stays there however long the title is.
- **Row heights:** 2.875rem for lanes and tabs, at least 2rem for goal lines, which grow if their text wraps, 2.75rem for jump buttons and icon buttons, 3.5rem for settings rows.
- **Gaps:** 0.25rem between tabs, 0.375rem between jump buttons, 0.5rem in the header, but none before the settings icon, which has space of its own.
- **Wide screens:** one centred column, at most 34rem. From 36rem wide it gets a 2px line down each side.
- **Phone on its side** (at least 36rem wide and at most 30rem high): the jump strip and tabs share one line, and the column can grow to 60rem.
- **Mouse:** tabs sit in a grid of equal columns, at least 6rem wide, so all of them show, and the jump strip shows a thin scrollbar.
- **Narrow phones and large text:** the title wraps to two lines first, then the unit switch and settings move below it together, still at the right. In the details, a second figure that does not fit goes under the first.
- **Phone edges:** safe-area insets are added on all sides.
- **Home screen app:** the header is sticky with a solid `ground` background. Without that, iOS blurs the top of it under the status bar.

A jump puts the goal line 40% of the way down the lanes. Opening a lane holds it still while another one closes, then scrolls only as far as needed to show the details.

When the lanes change, because of a new unit, a phone turned on its side or a refresh, one thing stays in place: the goal line last jumped to; or, once the user has moved, the open lane if it is on screen; or else the lane 40% of the way down.

## Elevation & Depth

The system is flat and has no shadows. Depth is one tonal step: opened details sit on `raised`. Everything else is separated by lines.

## Shapes

Lanes, goal lines and details are square and run edge to edge, like paint. Controls have gently rounded corners (6px). Only the settings switch is a pill, with a round thumb.

Line weight carries meaning: 4px for a goal line, 2px for lane lines, control borders and section edges, 1px inside the comparison table. Icons are plain line drawings with a 2px stroke, round ends and the current text colour.

## Components

Focus is a 3px ink outline, 2px outside the control. In lanes, jump buttons, tabs and icon buttons it moves 5px inside, so neighbours and scrolling edges do not cut it off. On a filled lane or tab it takes the fill's text colour. Hover styles apply only on devices that can hover.

### Lanes

The whole lane is one button: finish time, pace or speed, chevron. Speeds have one decimal, such as "12.9".

- **Hover and press:** `raised`, then `line`.
- **Open:** filled with `lane`, white text, finish time in bold, chevron turned over 180ms. One lane is open at a time.

### Goal line (signature)

A 4px red line across the full width, directly under the last lane that makes the time. Below it, on the left, is the round time; on the right, the pace it needs, for example "needs 4:58.6, rounded down". For speeds it reads "needs 12.06, rounded up". When there is nothing to round it says so, as in "needs 2:56.0 exactly". Two round times can fall between speeds, and then each gets its own line. If the pace text wraps, it stays right-aligned and the line grows.

After a jump, the line and its text are revealed from left to right (420ms, `cubic-bezier(0.16, 1, 0.3, 1)`). It does not animate while scrolling or on load.

### Opened details

A `raised` panel attached to the open lane, unrolling downward in 200ms. It lists the exact finish, then the exact pace and exact speed, each on one line in km and in miles. The measure and unit on screen come first. Below are a note on rounding, the treadmill setting, and a table comparing other distances at the same pace and as a PB estimate. The estimate's pace sits under its time in soft ink, and the formula is named below the table. With no other distance on, a link to settings takes the table's place. The share button comes last.

### Share button

An outlined button with an icon, at the end of the details. It opens the phone's share sheet with one piece of text: the row in words, then its link on a new line. Where there is no share sheet it copies the link and says "Link copied" beside the button, or shows the link if copying is blocked.

### Jump strip

A sideways-scrolling row of round finish times in outlined buttons (at least 3.75rem wide). The current one has a red border and red text, with no fill. It is the last time jumped to or, once the user has moved, the one closest to the finish time 40% of the way down the lanes. The strip keeps it centred. A time you tap turns red at once and then glides to the middle, which shows that it was the one you tapped. The glide is the browser's own smooth scrolling, about 0.3 seconds on an iPhone. It never holds you up: touch the strip and it is yours, tap something else and that happens straight away. While you scroll the lanes, the strip keeps up without gliding.

### Distance tabs

Text buttons in soft ink. The current tab is filled with ink. A tab you tap glides to the middle, as the times do. If more tabs lie past an edge, that edge fades out under a small ink chevron pointing that way. The fade is as wide as what lies beyond, up to 3rem, so it comes and goes smoothly as the tabs move, and the chevron shows once it is half that. The chevron is a hint and cannot be tapped. With only one distance on, the tabs are not shown.

### Unit switch

Four joined buttons, each at least 2.25rem wide, inside a 2px ink border, with the pressed one filled with ink: /km, /mi, km/h, mph. The column label below gives the unit in words.

### App icon

The goal line in miniature: one thick red line between two lane lines, on ink. The lines run off both sides, as they do in the app. `favicon.svg` is the original, and the PNG files are the same drawing without rounded corners, because phones round them.

### Icon buttons

A 1.5rem icon in a 2.75rem square with no border, and a `raised` background on hover. Used for settings and back.

### Settings rows

Full-width rows with 2px lines, like the lanes. The whole row toggles its switch.

- **Off:** `edge` outline and thumb, no fill.
- **On:** ink fill with a ground-coloured thumb that slides across in 180ms.
- **Disabled:** half opacity. This is the last distance still on.

### Rounding language

- Finish times and estimated times round up to the next second.
- Needed and estimated paces round down to a tenth, and speeds up to the next 0.01, so running the figure shown meets the time.
- Treadmill settings round up to the next 0.1.
- Paces and speeds in the lanes are exact, as each lane is a whole second or 0.1.
- Exact finish times and paces are given to 0.01 sec. They round up too, so the time in the lane always follows from the exact one, and the pace per mile is the same as the time for 1 mile.
- Exact speeds are given to the nearest 0.01.

**The Say How It's Rounded Rule.** Each rounded figure is explained beside it or in the same view: in the column label, on the goal line or in the note below the figures.

## Do's and Don'ts

### Do:

- **Do** keep pace the largest text on the screen (1.5625rem, 700).
- **Do** keep the ground plain and let the goal carry the colour.
- **Do** use ink fills for selected states that are not the goal.
- **Do** design light and dark together, and follow the device setting.
- **Do** keep text at 4.5:1 or better against its background in both modes.
- **Do** say how a figure is rounded wherever it appears.
- **Do** keep the 2px lane line and the 4px goal line clearly different.

### Don't:

- **Don't** use red for tabs, switches, links, focus or decoration.
- **Don't** fill large areas with red. The opened lane is the largest red area.
- **Don't** add a theme switch.
- **Don't** add shadows or turn lanes into rounded cards.
- **Don't** use `line` as the only sign that something is a control or is selected.
- **Don't** add further authored motion. The goal line painting after a jump is the only one.
