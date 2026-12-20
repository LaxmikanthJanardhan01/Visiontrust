# VISIONTRUST Design System

**Brand:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Visual Direction:** Precise, high-trust security-assurance SaaS dashboard. Crisp light surfaces in Light Mode, deep layered charcoal-slate surfaces in Dark Mode (never pure `#000000` flat black), restrained emerald/forest green accent for primary actions and verified states, semantic amber/red/slate for security dispositions (`ACCEPT` / `REVIEW` / `QUARANTINE`), subtle 1px borders, and zero neon/cyberpunk glow or decorative clutter.

---

## 1. Semantic Theme Tokens (`src/styles/tokens.css`)

| Token | Light Mode Value | Dark Mode Value | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | `#0B0F14` | Main application canvas |
| `--bg-sidebar` | `#FFFFFF` | `#10151D` | Left navigation rail |
| `--bg-topbar` | `#FFFFFF` | `#10151D` | Sticky top bar |
| `--bg-surface` | `#FFFFFF` | `#151B24` | Cards, panels, tables |
| `--bg-surface-subtle` | `#F1F5F9` | `#1B2330` | Table headers, secondary panels, code/hash wells |
| `--bg-surface-hover` | `#EEF2F6` | `#222B3A` | Row/button hover surface |
| `--bg-overlay` | `rgba(15, 23, 42, 0.45)` | `rgba(2, 6, 12, 0.72)` | Modal/dialog backdrop |
| `--text-primary` | `#0F172A` | `#EDF2F7` | Primary headings & values |
| `--text-secondary` | `#334155` | `#B6C2D1` | Body & table cells |
| `--text-muted` | `#64748B` | `#7E8DA2` | Captions, metadata, timestamps |
| `--border-subtle` | `#E2E8F0` | `#232D3D` | Card & table dividers |
| `--border-strong` | `#CBD5E1` | `#334155` | Inputs, interactive controls |
| `--accent-primary` | `#15803D` | `#22C55E` | Primary CTAs, active nav indicator |
| `--accent-primary-hover` | `#166534` | `#16A34A` | Primary CTA hover |
| `--accent-primary-soft` | `#ECFDF5` | `rgba(34, 197, 94, 0.14)` | Active pills, subtle highlight |
| `--accent-primary-text` | `#166534` | `#4ADE80` | Accent text with WCAG AA contrast |
| `--status-accept-bg/fg/border` | `#ECFDF5` / `#166534` / `#A7F3D0` | `rgba(34,197,94,0.14)` / `#4ADE80` / `rgba(34,197,94,0.35)` | `ACCEPT` / `VERIFIED` |
| `--status-review-bg/fg/border` | `#FFFBEB` / `#B45309` / `#FDE68A` | `rgba(245,158,11,0.14)` / `#FBBF24` / `rgba(245,158,11,0.35)` | `REVIEW` / `WARNING` |
| `--status-quarantine-bg/fg/border` | `#FEF2F2` / `#B91C1C` / `#FECACA` | `rgba(239,68,68,0.14)` / `#F87171` / `rgba(239,68,68,0.35)` | `QUARANTINE` / `CRITICAL` |
| `--status-neutral-bg/fg/border` | `#F1F5F9` / `#475569` / `#CBD5E1` | `rgba(148,163,184,0.12)` / `#94A3B8` / `rgba(148,163,184,0.28)` | `UNAVAILABLE` / `DEMO` |
| `--chart-grid` | `#E2E8F0` | `#232D3D` | Recharts gridlines |
| `--chart-axis` | `#64748B` | `#8B9BB0` | Recharts tick labels |
| `--chart-series-1` | `#15803D` | `#22C55E` | Primary series (clean / baseline) |
| `--chart-series-2` | `#0284C7` | `#38BDF8` | Secondary series (observed / model) |
| `--chart-series-3` | `#D97706` | `#FBBF24` | Warning / drift series |
| `--chart-series-4` | `#DC2626` | `#F87171` | Anomaly / quarantine series |
| `--focus-ring` | `0 0 0 2px #FFFFFF, 0 0 0 4px #15803D` | `0 0 0 2px #151B24, 0 0 0 4px #22C55E` | Keyboard focus visibility |

---

## 2. Typography & Spacing Scale
- **Font Stack:** System UI sans (`Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) + monospace (`"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`) for SHA-256 digests, nonces, block hashes, and JSON payloads. Zero external Google Fonts requests (offline-safe).
- **Scale:** Page Title `20px–24px` (`font-semibold tracking-tight`), Section Title `15px–16px` (`font-semibold`), Body `14px`, Dense Table / Meta `12px–13px`, Monospace Digest `12px` (`tabular-nums`).
- **Spacing:** `4px` base grid; card padding `20px`, grid gap `16px–20px`, sidebar width `256px` (collapsible to `72px`), topbar height `56px`.

---

## 3. Chart Theme Synchronization
- `useThemeTokens()` reads resolved CSS custom properties whenever `resolvedTheme` (`light` | `dark`) changes, supplying exact hex values to Recharts `<CartesianGrid stroke>`, `<XAxis tick>`, `<YAxis tick>`, `<Tooltip contentStyle>`, and `<Legend />`.
- Charts remain crisp and high-contrast in both themes without requiring full page remounts.
