# Design system

Light theme only. Brand is blue. Define all tokens once as CSS variables in `apps/web/src/styles/tokens.css`, map them in the Tailwind config and the shadcn theme, and reuse the same values in the PDF builders. **Never hardcode a hex value in a component.**

```css
:root {
  --color-primary: #0063ff;       /* buttons, links, active, chart main */
  --color-primary-dark: #0f4cbb;  /* hover, pressed, table header text, focus ring */
  --color-primary-50: #eef4ff;    /* selected row, active sidebar bg */
  --color-primary-100: #dbe8ff;   /* soft badges, hover bg */
  --color-bg: #ffffff;            /* cards, modals */
  --color-surface: #f6f8fb;       /* page background */
  --color-border: #e3e8ef;
  --color-text: #101828;
  --color-text-muted: #667085;
  --color-success: #12b76a;       /* chart/icon fill only */
  --color-warning: #f79009;       /* chart/icon fill only */
  --color-danger: #f04438;        /* chart/icon fill, destructive button bg */
  /* badge pairs: dark text on soft bg, so text passes WCAG AA */
  --badge-success-bg: #ecfdf3;  --badge-success-text: #067647;
  --badge-warning-bg: #fffaeb;  --badge-warning-text: #93370d;
  --badge-danger-bg:  #fef3f2;  --badge-danger-text:  #b42318;
  --badge-grey-bg:    #f2f4f7;  --badge-grey-text:    #344054;
  --radius: 8px;
  --font-sans: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
}
```

## Typography
Inter weights 400/500/600/700, bundled locally (`@fontsource/inter`, no CDN at render time; the same TTF files feed the PDF generator). Tabular numerals (`font-variant-numeric: tabular-nums`) on every money or quantity column. Sizes: page title 24/600, section title 18/600, body and table 14/400, helper 12.

## Layout and components
- Fixed left sidebar (white, 240px), active item primary-50 background and primary text. Top bar with page title, global search, user menu.
- Page background = surface. Content in white cards, 1px border, 8px radius.
- Primary button: primary bg, white text, primary-dark on hover. Secondary: white with border. Destructive: danger bg with white text (check contrast; use a darker danger if it fails AA).
- 4px spacing scale. Desktop first, usable on a tablet.
- Shared components: `DataTable` (server pagination, sort, filters), `MoneyInput` (string value, rupee prefix, 2 decimals), `StatusBadge`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `PageSkeleton`.
- Every list has loading, empty and error states. Toasts (sonner) for success and errors. Confirmation dialogs for irreversible actions.
- Accessibility: every input labelled, focus ring primary-dark, WCAG AA contrast for all text including badges.

## Status badges
| Status | Badge pair |
|---|---|
| Draft | grey |
| Pending approval | warning |
| Approved | primary (text primary-dark on primary-100) |
| Sent | primary (soft) |
| Won, Paid, Issued | success |
| Partially paid | warning |
| Lost, Overdue, Rejected, Cancelled | danger |
| Expired, Superseded | grey |

Charts (Recharts): primary blue for the main series, status colours for semantic series.
