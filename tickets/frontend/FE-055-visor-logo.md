# FE-055: Visor logo in the navigation, the browser tab and the capture dialog

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-012: App embellishments](../../Epics/EPIC-012-app-embellishments.md) §5.1
- **Assigned agent / harness / model:** Claude only / Claude Code / any Claude model
- **Depends on:** none
- **Can run in parallel with:** FE-054
- **Review size:** ~330 lines, 8 files plus tests and `DESIGN.md`, ~20 min. About 250 of those lines are copied unchanged from `Epics/assets/EPIC-012/`. This is over the usual limit because Ignacio asked for the logo as one ticket. Commit the three parts below separately, so each can be reviewed alone.

> **Claude only.** Ignacio decided on 2026-12-26 that only Claude, running in Claude Code, may work on this ticket. If you are any other agent or model (Gemini, pi, Ollama or another), stop here: don't create a branch, change its status or edit any file for it. Tell Ignacio that it is reserved for Claude.

## Goal

The Visor logo is the app's mark in the navigation and the browser tab, and its face turns into a check when a brain dump is saved.

## Why this ticket exists

The app still shows a placeholder mark in the rail and the default Vite icon in the tab. The logo is designed and approved. This ticket puts it in the three places where it is seen most. It is the first ticket of the epic.

## Read first

- `Epics/assets/EPIC-012/`: the approved source files. Copy them; don't redraw the logo.
- `web/src/components/AppShell.tsx`: `BrandMark`, which `SignInScreen`, `NotAllowedScreen` and `AuthGate` also use.
- `web/src/features/inbox/QuickAddContainer.tsx`, `components/QuickAdd.tsx` and `model/quickAdd.ts`: the capture flow.
- `DESIGN.md`: Navigation, Motion and The Line Ink Rule.

## Design

- **Pattern:** a pure function at the core with one effect at the edge. `visorFrame(t)` turns a number from 0 (face) to 1 (check) into shapes. `VisorMark` only moves `t` when its `pose` prop changes.
- **Data flow:** save → `QuickAddContainer` status `sending` → API answers → status `saved` → `visorPose(status)` returns `check` → `VisorMark` morphs → the dialog closes.

## Packages

None new. The morph is hand-written because it is one shape with one motion, and an animation library would be far larger than the logo.

## Details

### Part 1: the component and the navigation

| File | Change |
|---|---|
| `web/src/components/visor/visorFrame.ts` | new, copied from the assets folder |
| `web/src/components/visor/VisorMark.tsx` | new, copied |
| `web/src/components/visor/visor.css` | new, copied |
| `web/src/components/AppShell.tsx` | changed |

- `BrandMark` keeps its name and export, and returns `<VisorMark className="size-8" />`. The sign-in, not-allowed and loading screens then get the logo with no edits.
- Add the class `visor-on-midnight` to the `<aside>`. The rail is midnight in both themes, so its logo always uses the dark colours. The auth screens sit on the page background and follow the theme.
- The `todo-agent` text beside the mark stays as it is. The mark has no `title`, so screen readers skip it. Its text is hidden only visually on the narrowest phones.

### Part 2: the browser tab

- Replace `web/public/favicon.svg` with `Epics/assets/EPIC-012/favicon.svg`. `web/index.html` already points to it.
- It is a separate drawing for 16 pixels, not the big logo scaled down. It switches to the dark colours by itself, following the browser's colour scheme and not the app's `data-theme`.

### Part 3: the capture animation

| File | Change |
|---|---|
| `web/src/features/inbox/model/quickAdd.ts` | changed: the status type, `visorPose`, `SAVED_HOLD_MS` |
| `web/src/features/inbox/components/QuickAdd.tsx` | changed: the logo in the header and the `saved` state |
| `web/src/features/inbox/QuickAddContainer.tsx` | changed: hold, then close |

**Model** (pure):

- `type QuickAddStatus = 'idle' | 'sending' | 'saved' | 'error'`, used by `QuickAddProps`.
- `visorPose(status: QuickAddStatus): VisorPose` returns `check` for `saved` and `face` for everything else.
- `SAVED_HOLD_MS = 1300`: 900 ms of morph plus 400 ms to see the check.

**Dialog**: `VisorMark` at 40px (`size-10`) sits to the left of the "Capture" title. It is there from the moment the dialog opens, so nothing shifts when it moves.

| Status | Logo | Field | Button |
|---|---|---|---|
| `idle` | face, still | editable | Save |
| `sending` | face, breathing (`animate-pulse motion-reduce:animate-none`) | read-only, 70% opacity | Saving, disabled. Remove the spinner; the logo now shows progress |
| `saved` | morphs to the check | read-only, 70% opacity | Saved, disabled |
| `error` | face, still | editable, text kept, message as today | Save |

**Container**:

- When `postDump` succeeds: set `saved`, and at once show the toast and reload the inbox as today. The animation never delays either.
- An effect closes the dialog `SAVED_HOLD_MS` after `saved` and clears its timer on cleanup.
- `Esc` or a click outside during `saved` closes the dialog immediately. The dump is already stored.
- Clear the text when the dialog closes, whichever way it closes after `saved`.
- Return `saved` to `idle` when the dialog is next opened, not while it closes. Otherwise the check flips back to the face during the fade-out.
- A dump saved without parsing ("Saved to your inbox as is.") also gets the check, because it was saved.

### `DESIGN.md`

- **Navigation:** describe the Visor mark in place of the three line inks meeting at a station.
- **Colors:** add the logo's light and dark pairs. Say they belong to the logo only.
- **The Line Ink Rule** and the **Line inks** entry: remove "brand mark" from where line inks may appear.
- **Motion:** add the 900 ms logo morph, used only when something has been saved.

## Steps

1. Copy the three component files and swap `BrandMark`. Check the rail and the sign-in screen, then commit.
2. Replace the favicon, then commit.
3. Add the model functions and tests, then the dialog, then the container. Commit.
4. Update `DESIGN.md`.

## Tests

`web/src/components/visor/visorFrame.test.ts`

- `the face has a wide center and untouched rows`: at `t = 0`, center height 34, rows at y 10 and 72, tint 0.
- `the check is a full circle`: at `t = 1`, center height 84, radius 42, tint 1.
- `the rows end inside the circle`: at `t = 1`, both rows lie within the center's top and bottom.
- `the snap only changes the scale`: `t = 1.05` equals `t = 1` except for `scale`.
- `easeSnap starts at 0 and ends at 1`.

`web/src/features/inbox/model/quickAdd.test.ts`

- `only a saved dump shows the check`: `visorPose` for all four statuses.

## Acceptance criteria

- [ ] The rail shows the Visor face in light and dark, and the sign-in screen shows it in the colours of the current theme
- [ ] The browser tab shows the small Visor face
- [ ] Saving a dump morphs the face into the check, then the dialog closes by itself
- [ ] The work was done by Claude, and the commits say so
- [ ] A failed save never shows the check and keeps the text
- [ ] `Esc` during the check closes at once, and the next Quick add opens empty with the face
- [ ] With reduced motion on, the check appears without the morph and nothing breathes
- [ ] Tests pass (`npm --prefix web test`), the build passes (`npm --prefix web run build`), and it is checked in the browser at desktop and mobile widths

## How to verify by hand

1. `make help` lists how to start the API and the web app. Open the app: the logo is in the rail and the tab.
2. Switch the system between light and dark. The rail logo stays the same; the tab icon changes.
3. Press `/`, write "call the dentist" and save. The face breathes, becomes the check, and the dialog closes. The toast appears as soon as it is saved.
4. Stop the API and save again. The face stays, the error shows and your text is still there.
5. In the browser's developer tools, emulate `prefers-reduced-motion: reduce` and save. The check appears at once.

## Review guide

1. `web/src/components/visor/*`: do they match `Epics/assets/EPIC-012/` exactly? `git diff --no-index Epics/assets/EPIC-012/VisorMark.tsx web/src/components/visor/VisorMark.tsx` prints nothing. Repeat for the other two.
2. `AppShell.tsx`: is `BrandMark` still the only export the other screens need?
3. `quickAdd.ts`: is `saved` the only status that gives the check?
4. `QuickAddContainer.tsx`: is `saved` set only after `postDump` resolves, and is the timer always cleared?

Things that should *not* be in the diff: a new package, API changes, a changed `todo-agent` name, or a redrawn logo.

## Out of scope

- The marketing page.
- The logo in toasts, empty states or other screens → a new ticket under EPIC-012.
- Home-screen icons and a web app manifest.

## Assumptions

- The morph plays inside the capture dialog, not in the toast (EPIC-012, open question 2). If that changes, only Part 3 changes.

## Notes / log
