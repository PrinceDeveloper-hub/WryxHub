---
name: WryxHub
description: Tactile midnight clay workspace unifying social hangouts, voice parties, music, and built-in builder zones.
colors:
  midnight-slate: "#0E1225"
  abyssal-well: "#090D1F"
  slate-panel: "#161B2D"
  slate-card: "#1B1F31"
  slate-raised: "#25293C"
  slate-peak: "#303448"
  lavender-mist: "#DEE1FB"
  muted-lilac: "#CCC3D8"
  outline-slate: "#958DA1"
  outline-shadow: "#4A4455"
  electric-violet: "#7C3AED"
  violet-glow: "#D2BBFF"
  violet-ink: "#3F008E"
  violet-tint: "#EDE0FF"
  signal-cyan: "#4CD7F6"
  cyan-core: "#03B5D3"
  navy-action: "#00687A"
  live-mint: "#4EDEA3"
  mint-container: "#007650"
  mint-tint: "#76FFC2"
  online-emerald: "#10B981"
  amber-signal: "#FBBF24"
  coral-error: "#FFB3AD"
  crimson-container: "#930013"
  blush-tint: "#FFDAD7"
  porcelain-canvas: "#F8FAFC"
  porcelain-low: "#FFFFFF"
  porcelain-mid: "#F1F5F9"
  porcelain-high: "#E2E8F0"
  porcelain-highest: "#CBD5E1"
  royal-violet: "#6D28D9"
  error-red: "#DC2626"
typography:
  display:
    fontFamily: "Raleway, sans-serif"
    fontSize: "36px"
    fontWeight: 700
    lineHeight: "44px"
    letterSpacing: "-0.5px"
  display-mobile:
    fontFamily: "Raleway, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: "36px"
    letterSpacing: "-0.25px"
  headline-lg:
    fontFamily: "Raleway, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: "32px"
    letterSpacing: "-0.25px"
  headline-sm:
    fontFamily: "Raleway, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "-0.1px"
  headline-md:
    fontFamily: "Raleway, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: "24px"
    letterSpacing: "-0.1px"
  title-md:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "22px"
    letterSpacing: "0px"
  title-sm:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "0px"
  body-lg:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "22px"
    letterSpacing: "0px"
  body-md:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "0px"
  body-sm:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    letterSpacing: "0.1px"
  label-lg:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "0.1px"
  label-md:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: "16px"
    letterSpacing: "0.2px"
  label-sm:
    fontFamily: "Commissioner, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "14px"
    letterSpacing: "0.3px"
  mono-sm:
    fontFamily: "Reddit Mono, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "14px"
    letterSpacing: "0px"
rounded:
  sm: "6px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  full: "9999px"
spacing:
  gutter-xs: "4px"
  gutter-sm: "8px"
  gutter-md: "12px"
  gutter-lg: "16px"
  gutter-xl: "24px"
  section: "32px"
  page-margin: "20px"
components:
  button-primary:
    backgroundColor: "{colors.electric-violet}"
    textColor: "{colors.violet-tint}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-pill:
    backgroundColor: "{colors.electric-violet}"
    textColor: "{colors.violet-tint}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.full}"
    padding: "11px 20px"
  button-teal:
    backgroundColor: "{colors.navy-action}"
    textColor: "{colors.lavender-mist}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-danger:
    backgroundColor: "{colors.crimson-container}"
    textColor: "{colors.blush-tint}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  clay-pill:
    backgroundColor: "{colors.slate-card}"
    textColor: "{colors.muted-lilac}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xl}"
    padding: "8px 12px"
  clay-card:
    backgroundColor: "{colors.slate-card}"
    textColor: "{colors.lavender-mist}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  clay-panel:
    backgroundColor: "{colors.slate-panel}"
    textColor: "{colors.lavender-mist}"
    rounded: "{rounded.2xl}"
    padding: "24px"
  field-input:
    backgroundColor: "{colors.slate-card}"
    textColor: "{colors.lavender-mist}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
---

# Design System: WryxHub

## Overview

**Creative North Star: "The Tactile Command Lounge"**

WryxHub treats a dark community workspace like sculpted hardware on a warm desk: molded Midnight Slate panels lifted by soft violet-tinted top rims and deep inner counter-shadows, paired with Electric Violet primary actions, Signal Cyan focus indicators, and Live Mint status signals. The app shell stays exclusively in dark mode to keep extended voice, coding, and watch-party sessions comfortable; guest marketing pages and Dev Zone windows carry a paired daylight porcelain mode (`#FAF8FF` through `#DDE1FA`) sharing the same clay geometry.

Movement follows a single motion personality — **Silk** (`src/lib/motion.ts`) — using composed ease-out deceleration (`cubic-bezier(0.22, 1, 0.36, 1)`) and crisp spring layouts wrapped in `<MotionConfig reducedMotion="user">`, so drawers, popovers, and panels settle smoothly without jitter.

**Key Characteristics:**
- Tactile dark claymorphism (`clay-panel`, `clay-card`, `clay-pill`, `clay-inset`) combining hairline translucent borders, grounded outer shadows, and subtle top-left specular rims.
- Five-step Midnight Slate tonal ramp (`#090D1F` to `#303448`) separating wells, shells, cards, and raised controls without stark pure-black or flat-white slabs.
- Single-purpose accent roles: Electric Violet for primary actions, Signal Cyan for focus rings and interactive telemetry, Live Mint / Online Emerald for live presence and success.
- Paired daylight porcelain tokens (`#FAF8FF`–`#DDE1FA`) scoped strictly to guest marketing pages (`.wryx-guest`) and Dev Zone windows.
- Geometric display headlines (`Raleway`) anchored by highly legible humanist UI copy (`Commissioner`) and compact mono telemetry (`Reddit Mono`).
- Silk motion recipes (`src/lib/motion.ts`) with full `prefers-reduced-motion` support across CSS keyframes and Framer Motion.

## Colors

A deep Midnight Slate neutral ramp anchored by cool-violet rim light, lit sparingly by Electric Violet, Signal Cyan, and Live Mint.

### Primary
- **Electric Violet** (`#7C3AED`): Primary action container fill for key CTAs, active guest navigation tabs, brand emblem tiles, and `solidButton`.
- **Violet Glow** (`#D2BBFF`): Dark-mode primary foreground ink, hover accents, focus border highlights, and specular inset rim tint.
- **Violet Tint** (`#EDE0FF`): Text and icon color on Electric Violet containers.
- **Violet Ink** (`#3F008E`): High-contrast dark ink when placed over Violet Glow fills.
- **Royal Violet** (`#6D28D9`): Paired light-theme primary ink/accent used on guest pages and Dev Zone windows (hover state for `#7C3AED` primary buttons).

### Secondary
- **Signal Cyan** (`#4CD7F6`): Focus rings (`focus-visible:ring-dark-secondary`), secondary accents, active metadata cues, and ambient guest canvas gradients.
- **Cyan Core** (`#03B5D3`): Secondary container fill in dark mode.
- **Navy Action** (`#00687A`): Teal clay action button container (`clay-btn-teal`) and light-theme secondary accent.

### Tertiary
- **Live Mint** (`#4EDEA3`): Positive status, success indicators, and tertiary highlights.
- **Mint Container** (`#007650`): Success/tertiary container surface fill.
- **Mint Tint** (`#76FFC2`): Foreground ink over Mint Container surfaces.
- **Online Emerald** (`#10B981`): Live presence indicator dots paired with the 45-second staleness gate (`resolvePresence`).

### Neutral
- **Abyssal Well** (`#090D1F`): Lowest inset surface level, scrollbar tracks, and recessed media frames.
- **Midnight Slate** (`#0E1225`): Global app background and base surface (`html.dark`).
- **Slate Panel** (`#161B2D`): Structural shells including `LeftSidebar`, guest header bar, and large section containers.
- **Slate Card** (`#1B1F31`): Default cards, form inputs, secondary pills, and inactive nav controls.
- **Slate Raised** (`#25293C`): Hover elevations and nested interactive panels.
- **Slate Peak** (`#303448`): Highest dark container tier for active chips and popovers.
- **Lavender Mist** (`#DEE1FB`): Primary readable text and icons on dark surfaces.
- **Muted Lilac** (`#CCC3D8`): Secondary copy, inactive navigation labels, and form labels.
- **Outline Slate** (`#958DA1`): Subtle divider tint, placeholders, and translucent clay rim alpha base.
- **Outline Shadow** (`#4A4455`): Recessed `clay-inset` and form input border color.
- **Porcelain Canvas → Highest** (`#F8FAFC`, `#FFFFFF`, `#F1F5F9`, `#E2E8F0`, `#CBD5E1`): Paired crisp alabaster/slate light theme ramp for guest pages (`.wryx-guest`) and Dev Zone windows.

### Semantic
- **Amber Signal** (`#FBBF24`): Warning indicators.
- **Coral Error** (`#FFB3AD`): Dark-mode error text, danger accents, and invalid field borders.
- **Crimson Container** (`#930013`): Error banner backgrounds and `clay-btn-danger` fills.
- **Blush Tint** (`#FFDAD7`): Foreground text on Crimson Container surfaces.
- **Error Red** (`#BA1A1A`): Light-mode error foreground on guest/Dev Zone surfaces.

**The Tokenized Clay Rule.** Use semantic `@theme` color tokens (`bg-dark-surface-container-low`, `text-dark-on-surface`, `text-dark-secondary`) across all app UI instead of raw hex values; only scoped cinematic stylesheets (`boot.css`, `study.css`) may carry literal colors.

**The Paired Surface Rule.** Keep the workspace shell dark; apply `light-*` / `dark:` pairs only on guest marketing pages (`.wryx-guest`) and Dev Zone windows where light mode is intentionally supported.

## Typography

**Display / Headline Font:** `Raleway` (weights 600, 700, 800, fallback `sans-serif`) for expressive, crisp geometric headlines.
**Title / Body / Label Font:** `Commissioner` (weights 400, 500, 600, 700, fallback `sans-serif`) for high-clarity compact UI reading.
**Mono Font:** `Reddit Mono` (weight 500, fallback `monospace`) for tags, counters, timings, and technical readouts.
**Icon Font:** `Material Symbols Outlined` via `src/components/Icon.tsx` (`FILL 1` available via `material-symbols-filled` on guest pages).

Note that `index.html` also loads `Space Grotesk`, `Ubuntu`, and `Space Mono` for Dev Zone / Study Zone contexts, while core app tokens bind to `Raleway`, `Commissioner`, and `Reddit Mono`.

### Hierarchy
- **Display** (`Raleway`, 700, 36px desktop / 28px mobile, line-height 44px / 36px, tracking -0.5px / -0.25px): Guest hero headlines and primary landmark titles.
- **Headline Large / Small / Medium** (`Raleway`, 700, 24px / 20px / 18px, line-height 32px / 28px / 24px, tracking -0.25px to -0.1px): Section headings, modal headers, and brand wordmark.
- **Title Medium / Small / XS** (`Commissioner`, 600, 15px / 14px / 12px, line-height 22px / 20px / 16px, tracking 0px): Card headings, channel names, and list headers.
- **Body Large / Medium / Small / XS** (`Commissioner`, 400, 15px / 14px / 12px / 11px, line-height 22px / 20px / 16px / 15px, tracking 0px to 0.1px): Prose, messages, descriptions, and metadata.
- **Label Large / Medium / Small** (`Commissioner`, 600, 14px / 12px / 11px, line-height 20px / 16px / 14px, tracking 0.1px to 0.3px): Buttons, navigation items, pills, and form field labels.
- **Mono Small / XS** (`Reddit Mono`, 500, 11px / 10px, line-height 14px): Numeric tags, timestamps, and live telemetry badges (`tabular-nums` where values update).

**The Scaled Root Rule.** The root `html` element sets `font-size: 12.5px`, so Tailwind `rem`-based spacing and sizing utilities scale down proportionally; use the explicit pixel `--text-*` and `--spacing-gutter-*` tokens so typography and gutters stay exact.

## Layout

WryxHub relies on floating rounded clay shells separated by calm gutters rather than full-bleed edge-to-edge split panes.

- **Spacing rhythm:** Micro gaps use `4px` (`gutter-xs`) and `8px` (`gutter-sm`); internal card/control gaps use `12px` (`gutter-md`) and `16px` (`gutter-lg`); shell padding uses `24px` (`gutter-xl`); major section stacks use `32px` (`section`); guest outer horizontal margin uses `20px` (`page-margin`).
- **Guest container:** Centered `max-w-7xl` column with `flex-col gap-section`, responsive 12-column hero grids (`lg:grid-cols-12`) splitting copy (`lg:col-span-7`) and 3D media (`lg:col-span-5`), and wrapping header navigation.
- **Workspace shell:** Full-height panel layout anchored by the rounded `LeftSidebar` (`clay-panel`), scrollable interior rail (`overflow-y-auto overscroll-contain`), and lazy-loaded screen views wrapped in `ScreenErrorBoundary`. Mobile viewports collapse sidebars into slide-over drawers driven by Silk `drawerLeft` / `drawerRight` animations.
- **Safe areas & touch:** `body` honors `env(safe-area-inset-bottom, 0px)`, prevents horizontal overflow (`overflow-x-clip`), and sets `touch-action: manipulation` on interactive controls. Scrollbars are slim (`6px` / `h-1.5 w-1.5`) rounded thumbs tinted softly against Abyssal Well tracks.

## Elevation & Depth

WryxHub uses **tactile sculpted elevation** — not flat borders and not single-pass soft blurs. Every clay tier combines:
1. A subtle translucent border (`rgba(149, 141, 161, 0.14–0.16)` in dark mode; `rgba(123, 116, 135, 0.18–0.20)` in light mode).
2. A deep directional drop shadow grounding the panel above Midnight Slate.
3. An inner top-left specular rim (`inset 1px 1px 0 rgba(210, 187, 255, 0.16–0.18)`) plus an inner bottom-right shade (`inset -2px/-3px -3px/-4px 6–12px rgba(4, 6, 16, 0.6–0.75)`).

### Shadow Vocabulary
- **`clay-panel`** (major shells, sidebars, headers, hero sections): `0 18px 40px rgba(3, 5, 14, 0.72), inset 1px 1px 0 rgba(210, 187, 255, 0.16), inset -3px -4px 12px rgba(4, 6, 16, 0.75)`
- **`clay-card`** (content cards, tiles, feature blocks): `0 10px 24px rgba(3, 5, 14, 0.6), inset 1px 1px 0 rgba(210, 187, 255, 0.18), inset -2px -3px 8px rgba(4, 6, 16, 0.65)`
- **`clay-pill`** (nav chips, secondary buttons, status badges): `0 6px 14px rgba(3, 5, 14, 0.5), inset 1px 1px 0 rgba(255, 255, 255, 0.14), inset -2px -2px 6px rgba(4, 6, 16, 0.6)`
- **`clay-inset`** (media frames, theme switch tracks, recessed wells): `inset 3px 4px 10px rgba(3, 5, 14, 0.85), inset -1px -1px 0 rgba(210, 187, 255, 0.1)`
- **`clay-btn-primary`** (physical pressed-lip primary button): `0 6px 18px rgba(124, 58, 237, 0.42), 0 3px 0 #4C1D95, inset 0 1px 0 rgba(255, 255, 255, 0.35)`
- **`clay-btn-teal`** (teal action button): `0 6px 18px rgba(0, 104, 122, 0.45), 0 3px 0 #003E4A, inset 0 1px 0 rgba(172, 237, 255, 0.35)`
- **`clay-btn-danger`** (destructive action button): `0 6px 18px rgba(147, 0, 19, 0.5), 0 3px 0 #5C000A, inset 0 1px 0 rgba(255, 179, 173, 0.3)`

Guest marketing surfaces (`.wryx-guest`) override these utilities with porcelain daylight shadows in light mode and mirror the midnight shadows when `.dark` is active. Guest hero cards also opt into CSS 3D perspective (`perspective-stage` at `1100px`, `tilt-3d`, `layer-3d-pop`, and `float-3d`).

**The Bottom-Lip Action Rule.** Solid action buttons (`clay-btn-primary`, `clay-btn-teal`, `clay-btn-danger`) carry a crisp `3px` darker underside edge and a bright `1px` top inset highlight so they read as pressable physical keys rather than glowing rectangles.

## Shapes

Generous, pillowy corners keep the dark workspace approachable and cohesive across every scale tier:
- **Small (`6px` / `rounded-sm`):** Tiny badges and micro controls.
- **Medium (`12px` / `rounded-md`):** Form inputs (`fieldInput`), auth error banners, compact brand icon tiles (`w-9 h-9` / `w-10 h-10`), and tight action buttons.
- **Large (`16px` / `rounded-lg`):** Inner segments such as the Light/Dark theme switch buttons.
- **Extra Large (`20px` / `rounded-xl`):** Standard navigation pills, sidebar focus rings, secondary buttons, and recessed imagery inside cards.
- **2XL (`24px` / `rounded-2xl`):** Primary `clay-panel` shells, hero containers, `LeftSidebar`, and `clay-card` modules.
- **Full (`9999px` / `rounded-full`):** Avatars, status dots, human presence badges, scrollbars, and auth `solidButton` CTAs.

## Components

### Buttons
Tactile, pressable keys anchored by physical bottom lips or pill shadows.
- **Primary Clay Button:** Electric Violet fill (`#7C3AED`), Violet Tint ink (`#EDE0FF`), `12px` radius (`rounded-md`) or `20px` (`rounded-xl`) on guest headers, `clay-btn-primary` shadow, `Label Large` (`14px` semibold). Auth forms use `solidButton` (`rounded-full`, `11px 20px` padding, `hover:brightness-110`).
- **Teal Action Button:** Navy Action fill (`#00687A`), `clay-btn-teal` shadow, crisp top cyan rim.
- **Danger Button:** Crimson Container fill (`#930013`), Blush Tint ink (`#FFDAD7`), `clay-btn-danger` shadow.
- **Secondary Pill Button:** Slate Card fill (`#1B1F31`), `clay-pill` elevation, shifts toward Slate Raised on hover.
- **Focus & Motion:** `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary` (or `focus-visible:ring-2 focus-visible:ring-dark-secondary/60` in navigation), paired with Silk `press` (`scale: 0.97`).

### Chips & Pills
Soft raised capsules (`clay-pill`) used for presence strips, guest mode toggles, and inactive navigation buttons.
- **Presence Pill:** `rounded-full`, Slate Card surface, `2px` (`w-2 h-2`) Online Emerald dot, overlapping avatar stack, `Label Medium` text.
- **Status & Metadata:** Keep numeric tags in `Reddit Mono` (`11px`, `tabular-nums`).

### Cards & Panels
Molded containers defining hierarchy through tonal step + clay elevation.
- **Shell Panel (`clay-panel`):** Slate Panel (`#161B2D`), `24px` radius, `24px` padding (`gutter-xl`), holds sidebars, guest header, and hero regions.
- **Content Card (`clay-card`):** Slate Card (`#1B1F31`), `24px` radius, `16px` padding (`gutter-lg`), interactive cards lift slightly with Silk `hover` (`scale: 1.015`).
- **Recessed Well (`clay-inset`):** Abyssal Well (`#090D1F`) or Slate Card background with deep inner shadow, framing 3D imagery, media monitors, and segmented toggles.

### Form Inputs (`src/lib/ui.ts`)
Shared auth and settings inputs stay crisp against raised cards.
- **Anatomy:** `fieldGroup` (`flex-col gap-1.5`), `fieldLabel` (`text-label-md`, Muted Lilac), `fieldInput` (`rounded-md`, `1px` Outline Shadow border, Slate Card background, `10px 14px` padding, `14px` Body Medium ink, Outline Slate placeholder).
- **Focus:** Border shifts to Violet Glow (`#D2BBFF`) with `0 0 0 3px rgba(210, 187, 255, 0.16)` outer halo.
- **Error:** `aria-[invalid=true]` switches border to Coral Error (`#FFB3AD`), paired with `fieldError` (`text-body-sm text-dark-error`) or `authError` container (`bg-dark-error-container text-dark-on-error-container`).

### Navigation
- **Workspace Sidebar (`LeftSidebar`):** Persistent rounded `clay-panel` housing the brand/zone toggle button (`WryxHub` emblem + collapsible zones drawer), navigation links with Silk `navHover` (`x: 2`), unread badges, embedded mini music controller, and upward profile/status popover (`silk.popoverUp`).
- **Guest Header (`GuestLayout`):** Single rounded `clay-panel` bar with brand emblem, wrapping nav pills (`Launchpad`, `Manifesto`, `Arsenal`, `Signal`), recessed Light/Dark segmented switch (`clay-inset`), and auth actions. Active item swaps to Electric Violet (`clay-btn-primary`).

### Signature Component: `UserAvatar` (`src/components/UserAvatar.tsx`)
Dynamic identity renderer backed by `AvatarDirectoryProvider`.
- Always keyed by primary `userId` (never static snapshot URLs), cache-busted with `?t=<avatarUpdatedAt>`, rounded-full, falling back cleanly to initials or the `person` Material Symbol.

### Motion Language: Silk (`src/lib/motion.ts`)
All Framer Motion transitions reuse centralized recipes (`SILK_EASE = [0.22, 1, 0.36, 1]`): `base` (0.28s), `fast` (0.18s), `drawer` (0.32s), `layout` spring (`stiffness: 320, damping: 32, mass: 0.9`). All CSS keyframes (`float-3d`, marquee tracks, `animate-slide-in`, OAuth orbits) pause under `prefers-reduced-motion: reduce`.

## Do's and Don'ts

### Do:
- **Do** reuse `clay-panel`, `clay-card`, `clay-pill`, `clay-inset`, and `clay-btn-{primary,teal,danger}` with `@theme` color tokens (`bg-dark-surface-container-*`, `text-dark-*`).
- **Do** use the shared `Icon` component (`src/components/Icon.tsx`) with Material Symbols Outlined ligatures for UI iconography.
- **Do** render user pictures through `<UserAvatar userId={...} />` so live profile updates propagate everywhere automatically.
- **Do** derive online dots, labels, and counts from `resolvePresence` / `isUserOnline` / `presenceLabel` (the 45-second staleness gate), never raw `friend.status`.
- **Do** spread centralized Silk recipes from `src/lib/motion.ts` instead of inlining ad-hoc curves or durations.
- **Do** keep explicit pixel `--text-*` and `--spacing-gutter-*` tokens in mind because `html { font-size: 12.5px }`.
- **Do** preserve `prefers-reduced-motion` support via `<MotionConfig reducedMotion="user">` and CSS media guards.

### Don't:
- **Don't** introduce raw hex colors or arbitrary spacing values inside app UI components (only scoped `boot.css` and `study.css` may use literal colors).
- **Don't** replace dark-mode workspace panels with light-mode surfaces; paired `light-*` / `dark:` tokens are scoped to guest pages (`.wryx-guest`) and Dev Zone windows.
- **Don't** store or render stale snapshot avatar URLs where a primary `userId` is available.
- **Don't** drop the `3px` physical bottom lip or specular inset rim from clay buttons and panels when styling custom controls.
- **Don't** bypass shared auth form strings (`src/lib/ui.ts`) when adding or editing login/signup fields.
- **Don't** report virtual/demo states (WryxFS browser sandbox or disabled Study AI Tutor) using live Online Emerald indicators.
