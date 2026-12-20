# UI Reference & Dependency Decisions

This document records compatibility, licensing, and architectural decisions for the four supplied UI references.

| Reference | Source & License (Verified) | Compatibility Assessment | Decision |
| :--- | :--- | :--- | :--- |
| **Hallmark** | `Nutlope/hallmark` — **MIT License** | Agent design-craft guidelines (anti-generic AI slop: disciplined whitespace, restrained borders, sharp typography, no decorative gradients or neon glow). | **Adopt Design Principles Only.** Zero runtime dependency required. |
| **Astryx** | `meta/astryx` — **MIT License** | Uses Meta's **StyleX** CSS-in-JS engine + semantic token architecture. Mixing StyleX with Tailwind CSS v4 creates redundant styling pipelines. | **Adopt Token & Accessibility Patterns Only.** Replicate its semantic token naming and focus/contrast discipline directly in Tailwind CSS v4 + CSS custom properties. |
| **HeroUI** | `heroui-inc/heroui` — **Apache-2.0 License** | Tailwind v4 + React Aria component suite. Full `@heroui/react` installation pulls Framer Motion + large transitive packages and can introduce peer-dependency friction with React 19 + Vite 8. | **Inspired Only (Do Not Install Competing Library).** Implement clean, lightweight, zero-bloat accessible components (`Dialog`, `ConfirmDialog`, `Dropdown`, `Tabs`, `DataTable`, `Toast`) directly in `src/components/` styled with Tailwind v4 + semantic theme tokens. |
| **21st.dev** | `21st-dev/skill` | UI inspiration catalog/skill. | **Visual Hierarchy Inspiration Only.** No external runtime assets or remote snippets copied. |

---

## Installed Frontend Dependencies (Minimal, Permissive, Offline-Ready)
- `react` & `react-dom` (MIT)
- `react-router-dom` (MIT)
- `lucide-react` (ISC)
- `recharts` (MIT)
- `tailwindcss` + `@tailwindcss/vite` (MIT)
- `typescript`, `vite`, `@vitejs/plugin-react` (Apache-2.0 / MIT)
