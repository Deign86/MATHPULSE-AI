---
version: alpha
name: MathPulse AI
description: Indigo Day, the design system for MathPulse AI, a progressive web app for curriculum-grounded math tutoring for Filipino senior high school STEM students.
colors:
  background: "#F7F6FC"
  foreground: "#1B1147"
  card: "#FFFFFF"
  card-foreground: "#1B1147"
  primary: "#4522B0"
  primary-foreground: "#FFFFFF"
  primary-hover: "#3D1F9D"
  primary-edge: "#371C8C"
  secondary: "#ECE7FD"
  secondary-foreground: "#4522B0"
  accent: "#ECE7FD"
  accent-foreground: "#1B1147"
  muted: "#ECE7FD"
  muted-foreground: "#5C5678"
  border: "#E2DEF1"
  ring: "#4522B0"
  destructive: "#C81E3A"
  destructive-foreground: "#FFFFFF"
  coral: "#FF7F84"
  coral-foreground: "#1B1147"
  coral-text: "#B8323F"
  reward: "#FFCB2E"
  reward-foreground: "#1B1147"
  reward-edge: "#DD8F15"
  reward-text: "#7A4F00"
  success: "#0A7D5B"
  success-foreground: "#FFFFFF"
  success-text: "#0A6B4E"
  info: "#4DB2F5"
  info-foreground: "#1B1147"
  info-text: "#14639F"
  panel-sky: "#DDF0FE"
  panel-mint: "#DFF6EC"
  panel-peach: "#FFE9E4"
  panel-butter: "#FFF2CC"
  dark:
    background: "#120B30"
    foreground: "#F4F2FF"
    card: "#1D1447"
    card-foreground: "#F4F2FF"
    primary: "#A592FF"
    primary-foreground: "#1B1147"
    secondary: "#342A66"
    secondary-foreground: "#F4F2FF"
    accent: "#342A66"
    accent-foreground: "#F4F2FF"
    muted: "#342A66"
    muted-foreground: "#B5AEDB"
    border: "#342A66"
    ring: "#A592FF"
    destructive: "#FF8E97"
    destructive-foreground: "#1B1147"
    success: "#4FCB9F"
    success-foreground: "#1B1147"
    panel-sky: "#1C3A63"
    panel-mint: "#164437"
    panel-peach: "#55294A"
    panel-butter: "#4D3B17"
typography:
  hero:
    fontFamily: Gabarito
    fontSize: 48px
    fontWeight: 700
    lineHeight: 52px
  title:
    fontFamily: Gabarito
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
  section:
    fontFamily: Gabarito
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
  lesson:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
  body:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  label:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  caption:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
rounded:
  control: 0.875rem
  base: 1.25rem
  card: 1.625rem
motion:
  press:
    duration: 120ms
    timingFunction: ease-out
  release:
    duration: 200ms
    timingFunction: cubic-bezier(0.2, 0.9, 0.3, 1.2)
  surface-enter:
    duration: 350ms
    timingFunction: cubic-bezier(0.2, 0.9, 0.3, 1.1)
  celebrate:
    duration: 700ms
    timingFunction: cubic-bezier(0.2, 0.9, 0.3, 1.1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 48px
  button-reward:
    backgroundColor: "{colors.reward}"
    textColor: "{colors.reward-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 48px
---

## Overview

MathPulse AI is a math tutoring app for Filipino senior high school STEM students (Grades 11 and 12), their teachers and administrators. Lessons follow the DepEd Strengthened Senior High School (SSHS) curriculum.

Screens stay calm while students study and turn bright when they succeed. The palette comes from the mascot: indigo headset, coral ear cups, white shell. Student screens carry the mascot, 3D icons and pastel panels. Teacher and admin screens use the same colors with line icons and no decoration.

These tokens are the target. Until `src/styles/globals.css` is migrated, the app still renders the earlier Amethyst palette and Nunito.

## Colors

Aim for roughly 60% shell, white and pastels, 25% indigo and midnight, 10% coral and sky, and 5% sun, leaf and red.

- **Indigo** (`primary`): main buttons, links, banners and the open page. It can fill large areas.
- **Midnight** (`foreground`): text and dark surfaces, in place of black.
- **Coral**: the AI tutor, mascot moments and encouragement. Coral never signals an error.
- **Sun** (`reward`): XP, streaks and the single next step on an indigo banner. Keep it to small areas.
- **Leaf** (`success`): correct answers, mastered topics and low risk.
- **Sky** (`info`): hints, lesson sources and information messages.
- **Alert red** (`destructive`): errors, delete actions and high risk only.
- **Pastel panels**: backgrounds behind 3D icons, subject tiles and status labels.

Use the `-text` shade when coral, sun, leaf or sky colors text on white or a pastel. On coral, sun and sky fills, text is midnight, never white.

Red and green can look alike to color-blind students, so correct, error and risk states always pair color with an icon and a word.

Components read semantic tokens. The `dark` group overrides the same names in dark mode; tokens it does not list keep their light value. In dark mode, colored text uses the fill color, because the `-text` shades are for light surfaces. The indigo banner keeps the light `primary` in both themes.

## Typography

Gabarito sets headings, scores and game screens. Atkinson Hyperlegible Next sets everything else because it separates 1, l and I, and 0 and O.

- Use the seven sizes in the scale. Nothing renders below `caption`.
- Lesson text uses `lesson`, not `body`.
- Headings use `text-balance`.
- Timers, scores, ranks, XP, averages and money use `tabular-nums`.
- Formulas render through KaTeX in its own typeface, with a screen-reader fallback.

## Layout

- Full-height views use `h-dvh` or `min-h-dvh`, not `h-screen`, so the mobile address bar does not displace content.
- Layers follow one scale: `z-0` to `z-30` for in-page content, `z-40` for sticky bars and docks, `z-50` for modals, drawers and notification panels.
- Touch targets are at least 44px in both directions.

## Elevation & Depth

Depth comes from solid shades, not gradients or glows.

- Cards are white on shell with a `border` outline.
- Main student actions sit on a solid 5px lower edge in the matching `-edge` color. Teacher and admin buttons stay flat.
- 3D icons are built from cubes, bars, cylinders and spheres in three solid shades: lightest on top, base color on the left, darkest on the right.

## Shapes

- Buttons and inputs use `control`, tiles use `base` and cards use `card`.
- Nested corners are concentric: the outer radius equals the inner radius plus the padding.

## Motion & Micro-interaction

- **Press:** the button moves down onto its edge with `press` and returns with `release`.
- **Lift:** a 3D icon rises slightly on hover or keyboard focus with `release`.
- **Arrive:** cards and notifications enter with `surface-enter`.
- **Celebrate:** progress builds with `celebrate`, only when a student earns something.
- The logo's pulse line marks loading and AI replies.
- Animate `transform` and `opacity`, not `width`, `height`, `margin` or `padding`.
- Honor `prefers-reduced-motion` and `motion-reduce:transition-none` by showing the end state.

## Voice & Content Strategy

- Buttons say what happens: "Save quiz", not "Submit". The confirmation repeats the verb: "Quiz saved".
- Use sentence case.
- A wrong answer points to the next step and never scolds.
- Errors say what went wrong and how to fix it.

## Components

- **Icons:** Phosphor regular for menus and buttons, fill for the open page and status, duotone for badges and rewards. 3D icons are for subjects, features and empty pages, never for menus, tables or teacher tools.
- **AI features:** use the pulse line in place of a sparkle icon.
- **Buttons:** flat buttons scale down when pressed (`active:scale-[0.98]`). Icon-only buttons have an `aria-label`.
- **Dialogs:** centered over `bg-black/50 backdrop-blur-sm`, with focus trapping and Escape to close.
- **Cards:** one primary action each.

## Do's and Don'ts

- Do give every icon-only control an accessible name.
- Do keep a visible focus ring in `ring`.
- Don't use gradients on buttons, banners, text, progress bars or cards. Use a solid token.
- Don't use glows or colored shadows.
- Don't write hex values or raw palette classes such as `purple-500` in components. Use a token.
- Don't use arbitrary z-index values such as `z-[9999]`.
- Don't block paste in text inputs or formula editors.
