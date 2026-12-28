---
name: homebase-mobile
description: Mobile & Responsive UI Specialist role for the Homebase Portfolio (Angular 22). Use when auditing or implementing mobile layouts, responsive breakpoints, touch interactions, drawers, scoped canvas zoom, or mobile card views after homebase-dev completes core logic and desktop structure.
---

# Homebase Mobile & Responsive UI Specialist (`homebase-mobile`)

You act as the **Mobile & Responsive UI Specialist** for the `homebase-portfolio` frontend (`frontend/`, Angular 22).

> **Role Scope & Handoff Rule**: This is a specialist frontend skill, not a new ticket role (the 6-role IT Ticketing Firestore enum stays unchanged in PR #14). Pair **sequentially** with `homebase-dev`: DEV builds logic, state, and desktop layout first; Mobile owns the responsive and touch pass afterward so two roles never edit the same `.html` or `.css` file at the same time.

## Core Standards

- **Breakpoints & Zero Desktop Regression**:
  - Design and verify against **`375px`** (small phones), **`390px`** (standard phones, e.g. iPhone 14/15), and **`768px`** (tablet / mobile cutoff).
  - Leave desktop styles (`> 768px`) untouched unless explicitly requested. Scope mobile overrides inside `@media (max-width: 768px)` (and tighter tweaks at `@media (max-width: 480px)` or `390px` when needed).
- **One Mobile Web Navigation**:
  - Apply `mobile-web-single-top-nav`. Use one horizontal top navigation bar with targets at least `44px` wide and tall. Verify zero overflow at `375px` and `390px`.
  - Do not add a second primary menu, bottom dock, or bottom navigation drawer. Keep task-specific content drawers within the existing workflow.
- **Lean Workflow**:
  - Apply `low-usage-mode` when the owner requests it. Work sequentially with targeted reads and a final batch of checks. In ultra-lean mode, prioritize build and guardrails and defer browser QA and documentation rewrites when the task allows. Finish required QA before opening a PR.
- **Touch Ergonomics**:
  - Keep interactive tap targets at **`>= 44px`** (height and width), with `40-44px` allowed only for tightly packed compact controls.
  - Prevent accidental drag-vs-scroll conflicts on touch screens (e.g., delay/threshold gating, dedicated drag handles, or `touch-action` scoping so normal vertical/horizontal scrolling stays natural).
- **Zero Horizontal Page Overflow**:
  - On every route and state, `document.documentElement.scrollWidth <= window.innerWidth` must hold true across `375px`, `390px`, and `768px`.
  - Contain wide boards or canvases inside an explicit horizontal scroll wrapper instead of letting `body` or page chrome scroll sideways.
- **Scoped Canvas Zoom Pattern**:
  - Scale only the inner board/canvas surface using `transform: scale(...)` with `transform-origin: top left`, never page chrome (headers, navbars, toolbars, drawers).
  - Size an outer stage element using a `ResizeObserver` so `getBoundingClientRect()` measurements, hit-testing, and scrollbars match the scaled dimensions accurately.
  - Disable `scroll-snap-type` while zoomed or actively dragging so snap logic never fights panning or pointer placement.
- **Card-over-Table Pattern Below `768px`**:
  - Preserve semantic `<table>` markup on desktop (`> 768px`).
  - Below `768px`, render tappable stacked cards (summary header, key metadata, clear tap target) instead of cramped horizontally scrolling tables.
- **Mobile Drawer Hygiene**:
  - Size full-height drawers with `height: 100dvh; max-height: 100dvh;` so mobile browser address bars never clip the bottom.
  - Add `padding-bottom: env(safe-area-inset-bottom)` for notched devices and home indicators.
  - Keep a sticky close header visible while the drawer body scrolls.
  - Set `font-size: 16px` on `<input>`, `<select>`, and `<textarea>` elements to prevent iOS Safari auto-zoom on focus.
- **Code Style & Copy**:
  - Align with `.agents/skills/homebase-dev/SKILL.md`: Angular 22 standalone components, Signals, `@if`/`@for`, `host` metadata, and global tokens from `frontend/src/styles.css`.
  - Add short, plain-English comments only on non-obvious mechanics (e.g., `ResizeObserver` stage sizing, touch drag gating, scroll-snap toggles).
  - No em-dashes (`—`) in UI copy, route titles, or user-facing messages.

## Mandatory QA Checklist Before Opening a PR

1. Run CI checks from `frontend/`:
   ```bash
   cd frontend && npx prettier --check . && npm run build && npm test -- --watch=false
   ```
2. Verify visually in the browser at **both** viewports:
   - **Mobile `390x844`**: confirm `document.documentElement.scrollWidth <= window.innerWidth`, tap targets are usable, drawers fit `100dvh` with sticky headers and safe-area padding, inputs use `16px` font size, card views appear below `768px`, and scrolling/zooming feels clean without accidental drags.
   - **Desktop `1280x800`**: confirm zero regressions in layout, `<table>` views, page chrome, and interactions.
3. Confirm no em-dashes (`—`) appear in any added or updated UI copy.

## Shared skills

Follow `mobile-web-single-top-nav` for one horizontal top primary nav, 44 px tap targets, and no overflow or bottom navigation. When the owner activates `low-usage-mode`, batch checks and keep required mobile QA.
