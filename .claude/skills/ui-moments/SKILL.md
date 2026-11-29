---
name: ui-moments
description: "Index of the UI Moments interaction gallery (guanmo-ai/ui-moments, MIT): 36 original micro-interaction controls plus 18 loaders, as dependency-free HTML/CSS/JS. Use when a screen needs motion or interaction feedback — a confirm that resists a slip, a progress or loading state for a long job, a copy or download affordance, a rating, slider, stepper, tab or toggle — and when choosing which interaction fits a wait or an action. Fetches the one component needed on demand; nothing is vendored."
---

# UI Moments — interaction reference

A gallery of interactive UI and motion by 观默 (Guanmo). MIT licensed.

- Source: `https://github.com/guanmo-ai/ui-moments`
- Live: `https://guanmo-ai.github.io/ui-moments/`

## Why this one, for this project

Checked against this repo's stack, not assumed:

- `dependencies` in its `package.json` is empty — esbuild and playwright are dev-only.
- No Tailwind anywhere in the tree (grepped; zero hits), no shadcn, no Radix.
- The original controls are self-contained HTML with their own `<style>` and `<script>`.

So a control is copied as markup plus CSS and translated into a React component
and a block in `src/App.css`. That is the whole integration. Nothing here asks
the project to adopt a CSS framework, and nothing is fetched at runtime, which
the offline-first build would not tolerate anyway.

## Working rule

Fetch one component when a screen needs it. Do not vendor the gallery: it is
~3.1 MB and the controls are independent of each other.

```bash
# the one file that holds every original control, by category
curl -sL https://raw.githubusercontent.com/guanmo-ai/ui-moments/main/gallery/originals/<page>.html
```

Pages: `index` (core controls), `actions`, `gestures`, `inputs`, `visual`, `color`.

Each page holds several controls; take the one needed with its styles and
script, and leave the rest. Port the colours to this project's tokens in
`src/App.css` (`--brand`, `--line`, `--muted`, …) rather than keeping the
gallery's own palette, or the control will not follow dark mode.

## What is in it

| Page | Controls |
| --- | --- |
| `index.html` | Ink Switch · Detent Dial · **Hold to Confirm** · Odometer Stepper · Leaf Tabs · **Tide Progress** |
| `actions.html` | **Copy Button** · Like Burst · Paper Plane · **Download Ring** · Code Shake · Bell Toggle |
| `gestures.html` | **Swipe to Confirm** · Pull to Refresh · Elastic String · Domino Row · Rocker Switch · Scrub Wave · Snap Grid · Radial Menu · Step Track · Breath Orb |
| `inputs.html` | Stroke Checklist · Pebble Rating · **Notch Slider** · Strength Meter · Chip Input · Plan Picker |
| `visual.html` | Magnet Grid · Jelly Cube · Merge Drops · Ripple Pad · Bloom Toggle |
| `color.html` | Hue Orbit · Pull Cord Lamp · Flip Coin |

Plus 18 original loaders with adjustable parameters and HTML or JSX export
(Paper Fold, Signal Return, and others), and ~270 third-party component demos
under the gallery's Featured and Other sections, which carry their own licences.

Bold entries are the ones that match a wait or an action this app actually has:
file parsing and OCR take seconds, the report downloads, and the figures are
corrected by hand.

## Before using a control here

- Keep the focus ring. `src/App.css` sets `--focus` to a value measured against
  every surface; a pasted control that draws its own outline undoes that.
- Respect `prefers-reduced-motion`. The sheet has a block that flattens
  transitions; a control with its own `animation` must not opt out of it.
- The page is RTL (`<html dir="rtl">`). Use `inset-inline-*` and
  `margin-inline-*`, never `left`/`right`, and check any control that moves
  horizontally — a swipe or a progress bar runs the other way here.
- Numbers use `font-variant-numeric: tabular-nums` so they do not jitter.

## Counts

The repo's README states 144 featured works plus 181 more under Other. The
"880+" figure circulating in social posts about this gallery is not supported by
anything in the repo.
