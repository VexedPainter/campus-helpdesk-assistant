# Design System — Campus Helpdesk Assistant (`helpdesk-web`)

## 1. Art Direction ("Trust Layer")
- **Concept:** `glass-dark` in the family of Linear, with a low-saturation Vercel-style mesh in the hero only.
- **Tone:** Dark, precise, calm authority for a multi-agent academic policy helpdesk (fictional demo institution: *Greenfield Institute of Technology*).
- **Strict Exclusions:** No emoji, no stock photography, no purple-pink gradients, no bouncy springs, no glow on body text, no border-radius above `16px`.

## 2. Tokens
- **Palette (`color-scheme: dark`):**
  - Background `--bg`: `#07090f`
  - Surfaces: `#0d111a` (`--surface-1`), `#121826` (`--card`), `#182033` (`--surface-3`)
  - Hairline borders: `rgba(255, 255, 255, 0.08)` and `#222b42` (`--border`)
  - Primary text `--fg`: `#e8ecf6`; muted `#9aa5be`
  - Single accent `--accent`: `#7dd3fc` (used on < 5% of pixels)
  - Status colours (`>= 4.5:1` contrast): `ok` (`#6ee7b7`), `warn` (`#fcd34d`), `danger` (`#fca5a5`), `info` (`#7dd3fc`) — reserved for status chips, conflict panels, and status charts.
- **Typography (self-hosted, no Google Fonts):**
  - Display & Body: `Manrope` (display weight `500`, tracking `-0.02em`)
  - Monospace: `JetBrains Mono` with `tabular-nums` for ticket IDs, citation chips, clause numbers, and keyboard shortcut chips.
- **Shape:** `6px` chips, `8px` buttons/inputs, `12px` cards, `16px` large panels. `1px` hairline borders, near-zero shadows.

## 3. Motion Rules
- **Curve & Timing:** `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out expo); `150–200ms` hovers; `500–800ms` scroll reveals.
- **Adapters:** `gsap` (pinned/scrubbed `#pipeline` on `>= 1024px`), `blurText`, `lenis`, `scrollfx` (reveal, parallax, progress), `tilt.card`, `marquee.ticker` (with WCAG 2.2.2 pause buttons), `cursor` (fine pointer only), `loader.intro` (max `1.2s`, skippable, once per session), `shader.aurora` (hero only, CSS fallback), `gesture.drawer`.
- **Accessibility:** `prefers-reduced-motion: reduce` collapses animations to final static state; low-tier devices fall back to native scroll and CSS gradients.
