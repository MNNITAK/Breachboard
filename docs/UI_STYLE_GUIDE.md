# InsightX UI style guide

A refined dark "pro tool" look: neutral surfaces, hairline borders, one indigo accent, and colour used
only to carry meaning (severity, outcome, component category). Tokens live in
`client/src/my-next-app/app/globals.css` (`@theme`).

## Tokens (Tailwind classes)

| Use | Class |
|---|---|
| Page / canvas background | `bg-canvas` |
| App chrome, modal body | `bg-surface` |
| Cards, inputs | `bg-surface-2` |
| Hover, raised | `bg-surface-3` or `hover:bg-white/[0.04]` |
| Borders | `border-line` (default), `border-line-strong` (inputs, modal edge) |
| Accent | `bg-accent`, `hover:bg-accent-hover`, `text-indigo-300`, `bg-accent-soft` |
| Text | `text-zinc-50` titles, `text-zinc-200` body emphasis, `text-zinc-400` body, `text-zinc-500` meta |

Severity colours (badges, bars): critical red, high orange, medium amber, low sky, info zinc.
Use `SeverityBadge` / `Badge` from `components/ui/badge.tsx` and `SEVERITY_COLORS` for bars and SVG.
Outcomes: success emerald, warning amber, danger red.

## Type scale

- Modal title 15px semibold (built into `Modal`). Section heading: `text-sm font-semibold text-zinc-100`.
- Body `text-[13px]` or `text-sm`, `leading-relaxed` for prose.
- Overline labels: `text-[11px] font-medium uppercase tracking-wider text-zinc-500`.
- Numbers / ids: `font-mono tabular-nums`. Big stats: `text-2xl font-semibold tabular-nums`.

## Building blocks

- **Dialogs**: always `Modal` from `components/ui/modal.tsx` (icon + tone, title, description, optional
  `subheader` for tabs, `footer` for actions). Its close button has `aria-label="Close"`.
- **Buttons**: `Button` from `components/ui/button.tsx`. `primary` for the one main action of a view,
  `secondary` for others, `ghost` for toolbar/icon actions, `danger` for destructive. Sizes `sm` / `md`.
- **Cards**: `rounded-xl border border-line bg-surface-2 p-4`. Interactive cards add
  `transition-colors hover:border-line-strong hover:bg-surface-3`; selected adds
  `border-indigo-400/50 bg-accent-soft ring-1 ring-indigo-400/30`.
- **Inputs/selects/textarea**: `h-9 w-full rounded-lg border border-line-strong bg-surface-2 px-3 text-sm
  text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2
  focus:ring-indigo-500/25` (textarea: no fixed height, `py-2`).
- **Tabs**: underline style. Row `flex gap-1 px-6`; tab `relative h-10 px-3 text-[13px] font-medium
  text-zinc-400 hover:text-zinc-100`; active `text-zinc-50` with a 2px `bg-indigo-400` bar at the bottom;
  counts as `Badge tone="neutral"`.
- **Callouts**: `rounded-lg border px-3.5 py-3 text-[13px]` with tone `border-amber-400/25 bg-amber-500/[0.07]
  text-amber-200` (warning), red for errors (`role="alert"`), indigo for info.
- **Empty states**: centred lucide icon in a `h-10 w-10 rounded-xl bg-white/[0.04]` tile, one line of
  `text-zinc-300`, one line of `text-zinc-500`.
- **Progress / bars**: track `h-1.5 rounded-full bg-white/[0.06]`, fill coloured by meaning.
- **Spinner**: lucide `Loader2` with `animate-spin`.

## Rules

- Icons: `lucide-react` only, `h-4 w-4` inline (strokeWidth default). No emoji in UI chrome (titles,
  buttons, labels). Component icons come from `utils/componentVisuals.ts`.
- No gradients on surfaces or text; no glows; no `animate-pulse`/`animate-bounce` decoration.
- Show component names, never raw ids, wherever a name is available.
- Never show `NaN`, `undefined` or `null`; hide the field instead.
