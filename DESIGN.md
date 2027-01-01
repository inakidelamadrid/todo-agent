---
name: todo-agent
description: A personal planner drawn as a midnight transit network; each category a coloured line, each item a station.
colors:
  midnight-enamel: "#0B1230"
  midnight-panel: "#08102A"
  midnight-popover: "#132050"
  midnight-muted: "#1A2858"
  midnight-input: "#2C417C"
  porcelain-ink: "#F2F4F7"
  midnight-muted-ink: "#A9B6DA"
  midnight-border: "rgb(242 244 247 / 0.22)"
  porcelain-ground: "#EEF1F6"
  porcelain-card: "#FFFFFF"
  porcelain-muted: "#E3E8F1"
  porcelain-border: "#D3D9E6"
  porcelain-input: "#C3CBDC"
  slate-muted-ink: "#4A5675"
  signal-scarlet: "#E21D2D"
  signal-scarlet-light: "#D01A29"
  focus-cobalt: "#6E95FF"
  focus-cobalt-light: "#1E5BFF"
  line-utilities-amber: "#FFC20E"
  line-utilities-amber-light: "#C28400"
  line-telecom-cobalt: "#3B74FF"
  line-telecom-cobalt-light: "#1E5BFF"
  line-streaming-scarlet: "#F0323F"
  line-streaming-scarlet-light: "#E21D2D"
  line-software-green: "#2BB65A"
  line-software-green-light: "#1E9E45"
  state-overdue: "#FF7A80"
  state-overdue-light: "#B3141F"
  state-due-soon: "#FFC20E"
  state-due-soon-light: "#8A5A00"
  state-paid: "#5DD98A"
  state-paid-light: "#17803A"
  destructive: "#FF6B72"
  destructive-light: "#B3141F"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.025em"
    fontFeature: "\"tnum\" 1"
  title:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  body-strong:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0.08em"
  button:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
    letterSpacing: "0.06em"
  station:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  sm: "6.4px"
  md: "8px"
  lg: "11.2px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "16px"
  gutter: "20px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.signal-scarlet}"
    textColor: "{colors.porcelain-card}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  button-primary-sm:
    backgroundColor: "{colors.signal-scarlet}"
    textColor: "{colors.porcelain-card}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    height: "28px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain-ink}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    height: "32px"
  panel:
    backgroundColor: "{colors.midnight-panel}"
    textColor: "{colors.porcelain-ink}"
    rounded: "{rounded.lg}"
  rail:
    backgroundColor: "{colors.midnight-panel}"
    textColor: "{colors.porcelain-ink}"
    width: "240px"
  line-chip:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  line-chip-active:
    backgroundColor: "{colors.midnight-muted}"
    textColor: "{colors.porcelain-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
---

# Design System: todo-agent

<!-- impeccable:design-map -->
Name: todo-agent
Colors: primary: signal-scarlet #E21D2D; secondary: line-utilities-amber #FFC20E; tertiary: focus-cobalt #6E95FF; neutral: midnight-enamel #0B1230; primary: signal-scarlet-light #D01A29 (+29 more in the sidecar)
Fonts: Barlow Condensed (display, headline, title, label, button, station); Barlow (body, body-strong)
Type sizes: display 3rem, headline 2.25rem, title 1.125rem, body 0.875rem, body-strong 1rem, label 0.75rem, button 0.875rem, station 14px
Spacing: xs 6px, sm 12px, md 16px, gutter 20px, lg 24px, xl 32px
Radius: sm 6.4px, md 8px, lg 11.2px, full 9999px
North Star: "The Midnight Transit Diagram"
Rules:
- The Line Ink Rule. A line ink means its category and nothing else.
- The One Scarlet Rule. Scarlet fill is the action.
- The Two Inks Rule. Every colour token exists as a dark/light pair; a new colour is not added until both values pass contrast on their own ground.
- The Signage Rule. Condensed uppercase is reserved for things a transit sign would print: names of lines, stations, columns, groups, currencies and actions.
- The Aligned Figures Rule. Every amount, date and day number uses tabular figures; the global default is proportional, so apply `tabular` explicitly.
- The Flat Plate Rule. Anything on the page itself (panels, rows, chips, buttons) has no shadow.
Elevation:
- Popover: shadow-md
- Sheet: shadow-lg
- Floating Quick add: shadow-md
Don't:
- Don't fill more than one action scarlet at the same level; row actions are outlined unless the row is overdue.
- Don't use a line ink for status, warning or decoration.
- Don't add shadows, gradients or glows to anything that sits on the page.
- Don't set sentences in condensed uppercase.
- Don't convert or merge currencies in a total; each currency gets its own figure.
Do:
- Do give every new category a dark/light line-ink pair and use it only for that category (The Line Ink Rule).
- Do set every heading, label, button and station name in Barlow Condensed 600, uppercase and tracked (0.06 to 0.08em) when it is a label, tight (-0.025em) when it is a figure.
- Do apply tabular figures to every amount, date and day scale.
- Do keep page surfaces flat: card token, 1px hairline, 11.2px radius.
- Do keep the rail midnight in both themes.
- Do show status as icon plus coloured text, and as ring treatment on the map.
Components (14): Buttons, Chips (line legend), Navigation, Status tags, Network Map (signature), Motion, Primary Button, Outline Button, Ghost Button, Amount Input, Rail Navigation, Line Legend Chip, Currency Summary Panel, Status Tag
Full: .impeccable/design-full.md (read a section when you need its detail)
