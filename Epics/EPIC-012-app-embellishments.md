# EPIC-012: App embellishments

- **Status:** draft (logo in tickets)
- **Type:** feature (look and feel)
- **Owner:** Ignacio
- **Depends on:** none. FE-055 builds on Quick add (FE-036, FE-037, done).

## 1. Summary

Small finishing touches that give the app its own character: a logo, moments of motion, and details that make it feel made on purpose. Each one ships alone and changes how the app looks or feels, never what it does.

The first is the **Visor** logo, a friendly face made of three list rows, which turns into a check when something is captured.

## 2. Goals

- The app is recognisable at a glance: in the navigation, in the browser tab and in the moment of capture.
- Capturing a thought feels acknowledged. You see that it landed.
- No embellishment makes the app slower to use.

## 3. Rules for every embellishment

- **It never blocks.** Motion runs beside the work. Any wait it adds is under 1.5 seconds and can be skipped with `Esc`.
- **It tells the truth.** A check appears only after the API has saved. A failure never shows one.
- **It respects reduced motion.** With `prefers-reduced-motion`, the end state appears without the animation.
- **It stays calm.** No streaks, scores, confetti or sounds.
- **It follows `DESIGN.md`.** Colours are tokens with a light and dark pair, with no gradients or glows. A change to the design language updates `DESIGN.md` in the same ticket.
- **It adds no dependency** unless its ticket says why.

## 4. User stories

1. As the owner, I see the Visor logo in the navigation, so the app has an identity.
2. As the owner, I can find the app among my browser tabs by its icon.
3. As the owner, when I save a brain dump, the logo's face turns into a check, so I know it landed and can let it go.

## 5. Scope

### 5.1 The Visor logo

| Idea | How the logo shows it |
|---|---|
| Agent | A face looking out from a visor |
| Order | Three stacked rows, like a tidy list |
| Connection | The eyes are two linked stops |

It has two poses. **Face** is the logo at rest. **Check** is a full purple circle with a white check. In the morph, the top and bottom rows sink into the center as it grows into the circle, and the two eyes become the two ends of the check.

| Part | Light | Dark |
|---|---|---|
| Top row | `#9A7BEA` | `#B9A2FF` |
| Center | `#5A35C8` | `#7C58F0` |
| Bottom row | `#C06BD0` | `#E39BEB` |
| Eyes and check | `#FFFFFF` | `#FFFFFF` |

Where it appears:

- **Navigation:** the face replaces the current brand mark.
- **Browser tab:** a simpler 16-pixel face replaces the default Vite icon.
- **Capture:** the face sits in the Quick add dialog and becomes the check when the dump is saved.

The approved source files are in [`assets/EPIC-012/`](assets/EPIC-012/). The [Visor logo kit](https://claude.ai/artifact/XRDdXhy3bxhFeT7bEHhpGn) plays the morph (private to Ignacio).

### 5.2 Later embellishments

None chosen yet. Add each one here as its own section before it gets a ticket.

### Out of scope

- The marketing page. It will reuse the same component.
- New features or changes to what the app stores.

## 6. Acceptance criteria

- [ ] The Visor logo is in the navigation and the browser tab, in light and dark.
- [ ] Saving a dump plays face to check, and only after the API has saved it.
- [ ] Every embellishment works with reduced motion on.

## 7. Ticket breakdown

- [FE-055](../tickets/frontend/FE-055-visor-logo.md): Visor logo in the navigation, the browser tab and the capture dialog. **Claude only.** Depends on: none

## 8. Open questions

1. Which embellishments come after the logo?
   - Answer:
2. The dialog stays open about 1.3 seconds after saving so the check can be seen. Is that right, or should it close at once and play the morph in the toast?
   - Recommended: keep it in the dialog, where you are already looking. `Esc` skips it.
   - Answer:
