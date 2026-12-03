# Design System: AI Photo Upscale Studio

Synthesized from **Google Stitch (`taste-design`)** semantic design directives and **UI/UX Pro Max** accessibility, contrast, and motion guidelines.

## 1. Visual Theme & Atmosphere
An anodized **Obsidian Optical Darkroom** calibrated for serious photography inspection. Layered charcoal-obsidian surfaces catch subtle 1px top specular light, recessed instrument wells hold tactile controls, and a single warm amber-gold accent guides the eye directly to the active optical stage and primary action. Zero neon glow, zero pure black (`#000000`), zero generic AI purple gradients.

- **Density:** 5/10 (Daily Studio Balanced)
- **Variance:** 7/10 (Asymmetric Workbench & Editorial Splits)
- **Motion:** 6/10 (Fluid Hardware-Accelerated CSS Springs)

## 2. Color Palette & Roles
- **Obsidian Canvas** (`oklch(12.5% 0.008 255)` / `#13151B`) — Primary background surface
- **Anodized Surface** (`oklch(16.2% 0.01 255)` / `#1B1E26`) — Console & stage panels
- **Machined Control** (`oklch(20.5% 0.011 255)` / `#252934`) — Interactive controls & raised pills
- **Optical Well** (`oklch(9.8% 0.007 255)` / `#0E1015`) — Recessed photo stage & segmented tracks
- **Champagne Ivory Ink** (`oklch(96.8% 0.005 80)` / `#F6F5F2`) — Primary high-contrast typography (>14:1)
- **Warm Slate Ink** (`oklch(79% 0.009 250)` / `#B8BCC6`) — Secondary body & descriptions (>8:1)
- **Muted Pewter** (`oklch(63% 0.01 250)` / `#8B909C`) — Labels, hints, captions (>4.8:1)
- **Specular Rim** (`oklch(98% 0.003 255 / 0.09)`) — 1px top light catch & structural borders
- **Optical Amber Gold** (`oklch(79% 0.14 74)` / `#E5A94C`) — Singular signature accent (sat < 80%) for primary CTA, active optical hairline, focus rings

## 3. Typography Rules
- **Display:** `Plus Jakarta Sans` + `Pretendard Variable` — Tight tracking (`-0.036em`), controlled fluid `clamp()` scale, weight-driven hierarchy
- **Body:** `Pretendard Variable` + `DM Sans` — Relaxed `1.55` leading, `keep-all` for Korean, max `65ch` measure
- **Mono:** `JetBrains Mono` (`tabular-nums`) — Pixel resolutions, zoom percentages, scale factors, and timing specs
- **Banned:** `Inter`, generic system serifs, emoji icons

## 4. Component Stylings
- **Sticky Glass Topbar:** Frosted obsidian (`blur(20px) saturate(140%)`) with 1px specular bottom hairline and subtle live emerald status dot
- **Primary CTA:** Sculpted warm amber-gold vertical sheen with 1px inner top highlight, dark obsidian ink, tactile `-1px` hover lift and `scale(0.99)` press physics — no outer neon glow
- **Engine Radio Cards:** Recessed wells with precision radio ring indicator, smooth border/surface elevation on hover, amber-tinted active state
- **Viewfinder Dropzone:** Optical corner bracket motif (`┌ ┐ └ ┘`) that illuminates and expands slightly on hover/dragover
- **Compare Stage:** Subtle studio dot-matrix optical mat, frosted glass Before/After pills, precision amber hairline divider with circular machined dial handle
- **Toolbar:** Grouped segmented zoom pill (`− | 100% | +`) inside a recessed track, 44px minimum touch targets

## 5. Layout & Responsive Principles
- Asymmetric `396px` / `1fr` studio workbench above the fold on desktop (`1280×800`)
- Asymmetric `1.18fr` / `1fr` engine comparison editorial cards and `360px` / `1fr` FAQ layout
- Strict single-column collapse below `1024px` (`64rem`), zero horizontal overflow at `390px` mobile

## 6. Motion & Interaction
- Hardware-accelerated `transform` and `opacity` only (`cubic-bezier(0.16, 1, 0.3, 1)` & spring `cubic-bezier(0.22, 1, 0.36, 1)`)
- Subtle staggered entrance on hero & workbench panels
- Strict `@media (prefers-reduced-motion: reduce)` fallback

## 7. Anti-Patterns (Banned)
- No pure black (`#000000`), no purple/pink neon gradients, no outer neon glows
- No `Inter` font, no emojis as UI icons
- No 3-column equal card grids, no fabricated performance metrics, no sentence-ending periods in UI copy
