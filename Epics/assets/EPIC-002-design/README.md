# EPIC-002: the chosen Expenses design

Nacho chose dashboard A, drawer A and the grouped navigation on 2027-01-01. These pictures and notes are the design that the tickets follow, so no account is needed to see it. Nacho's [interactive version](https://claude.ai/artifact/TbZ1AKfK3QCDVqW5X277jJ) is private, and its "Not chosen" page isn't part of the design.

If a picture and a ticket disagree, the ticket wins. All names and amounts are made up.

| Picture | Shows | Built by |
|---|---|---|
| [dashboard-dark](dashboard-dark.png), [dashboard-light](dashboard-light.png) | The screen at 1440px | See the table below |
| [dashboard-phone](dashboard-phone.png) | The screen at 390px. Quick add is hidden here; in the app it floats above the page | Same |
| [drawer-add](drawer-add.png), [drawer-phone](drawer-phone.png) | Add an expense | FE-058 |
| [drawer-edit](drawer-edit.png) | Edit an expense | FE-058; Delete is FE-059 |
| [drawer-from-bill](drawer-from-bill.png) | An expense that came from a bill | FE-058 |
| [nav-rail](nav-rail.png), [nav-phone-320](nav-phone-320.png), [nav-phone-menu](nav-phone-menu.png) | The grouped rail, the phone strip with its Menu button, and the open menu | FE-078 |

## The dashboard, top to bottom

| Part | Ticket |
|---|---|
| Title, count, period controls and filters | FE-057 |
| **Add expense** button | FE-058 |
| MXN and USD totals | FE-057 |
| The comparison line under each total | FE-065 |
| Spending by day | FE-064 |
| Last 6 months, and By category | FE-065 |
| The list | FE-057 |

Parts that a later ticket builds are simply absent until then: no placeholder and no empty panel.

## Shared values

Everything else comes from `DESIGN.md` and the existing components.

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--chart-1` | `#2FB5C9` | `#0B7F92` | Bars, and the underline of the chosen currency |
| `--chart-rest` | `#5068A4` | `#8693B0` | Bars that aren't the chosen period |

- Both pass 3:1 against the card in their theme.
- Panels are 20px apart, with 24px of side padding (16px on phones).
- On phones, every control and every tappable row is at least 44px tall.
