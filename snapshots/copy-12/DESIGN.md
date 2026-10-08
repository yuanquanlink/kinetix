# KINETIX / 体序 — Design System

## 1. Visual theme and atmosphere

KINETIX is a precision training instrument, not a gym poster. The product should feel like a quiet performance lab: dark, focused, fast, and trustworthy. The first viewport must communicate three things immediately: the analysis runs on-device, the input is two full-body photos, and the output is an actionable training priority.

Use a near-black green-tinted canvas, crisp neutral type, thin hairlines, and one chromatic accent. Large typography supplies athletic tension. Product UI and measured data are the visual protagonist; decoration stays subordinate.

## 2. Color palette and roles

- `--canvas: #080a09` — page background.
- `--surface-1: #0f1210` — cards and panels.
- `--surface-2: #151916` — lifted or active panels.
- `--surface-3: #1b201c` — controls and nested surfaces.
- `--line: #262c27` — standard hairline.
- `--line-strong: #3a423b` — focused or selected boundary.
- `--ink: #f4f7f2` — primary text.
- `--ink-muted: #b5bdb4` — supporting text.
- `--ink-subtle: #737c74` — metadata and disabled text.
- `--signal: #c9ff38` — brand mark, primary action, focus, selected data.
- `--signal-ink: #101408` — text on signal.
- `--success: #5ce18a`, `--warning: #ffcb66`, `--danger: #ff7b72` — semantic feedback only.

Never use multiple decorative accents or rainbow gradients. Signal green is scarce and consequential.

## 3. Typography

Use Geist/system sans for Chinese and Latin. Use Geist Mono for measurements, timestamps, and taxonomy labels.

- Hero: clamp(52px, 7.6vw, 112px), 650, line-height .88, tracking -.065em.
- Display: clamp(36px, 5vw, 68px), 620, line-height .96, tracking -.045em.
- Section title: 30–42px, 600, line-height 1.05, tracking -.035em.
- Card title: 18–22px, 560, line-height 1.2.
- Body large: 18px, 400, line-height 1.55.
- Body: 15px, 400, line-height 1.6.
- Micro/mono: 11–12px, 500, uppercase Latin, tracking .08em.

Keep Chinese copy short, concrete, and non-judgmental. Avoid medical claims and body-shaming language.

## 4. Components

- Primary buttons: signal background, dark text, 10px radius, 48–54px height. Hover lifts one pixel and brightens; focus uses a 3px translucent signal ring.
- Secondary buttons: surface-2, ink, 1px line border, same radius and height.
- Cards: surface-1, 1px line border, 12px radius. No default drop shadow.
- Inputs: surface-2, 1px line, 10px radius, 48px minimum height. Selected state uses line-strong plus signal inset.
- Tabs/chips: compact 8px radius, not exaggerated pills. Pills are reserved for status.
- Upload zones: full-card targets, strong dashed line, clear camera orientation, and real previews.
- Metrics: large mono number, tiny unit, short plain-language interpretation.
- Progress: segmented rather than a generic spinner; always describe the current analysis stage.

## 5. Layout

- Max content width: 1440px; primary reading width: 1180px.
- Base spacing unit: 4px.
- Section rhythm: 96–144px desktop; 64–88px mobile.
- Hero uses an asymmetric 7/5 split. Data cockpit occupies the right side and remains the visual anchor.
- Assessment flow uses a 280px step rail plus flexible work area on desktop; it collapses to a horizontal progress strip on mobile.
- Card grids: 3-up desktop, 2-up tablet, 1-up mobile.

## 6. Depth and motion

Depth comes from the surface ladder and hairlines. Use soft inner highlights on top edges. Avoid glassmorphism and blurred gradient blobs.

Motion is functional: 160–240ms for controls, 420–650ms for panels. Scanning motion may loop, but it must stop under `prefers-reduced-motion`. Avoid springy or playful easing.

## 7. Responsive behavior

- Breakpoints: 1180, 920, 720, 480.
- Touch targets are at least 44px.
- At 920px, hero and assessment split stack.
- At 720px, navigation reduces, cards become single-column, and bottom actions become sticky only inside the active flow.
- Uploaded photos use aspect-ratio boxes and never crop by default.

## 8. Accessibility and trust

- Maintain WCAG AA contrast.
- All upload inputs require visible labels and keyboard access.
- Do not rely on color alone for score or status.
- Preserve focus outlines.
- Explicitly state that photos stay in the browser and are discarded on refresh; only numeric summaries are saved when the user chooses.
- Results are visual training references, not diagnosis or treatment.

## 9. Guardrails

Do:

- Make the product usable before adding marketing content.
- Keep primary actions obvious and singular.
- Explain uncertainty and input quality.
- Use real metrics, real states, and realistic recommendations.

Do not:

- Use stock fitness photography as the hero.
- Use body-type labels, attractiveness scores, or “perfect ratio” claims.
- Use excessive rounded pills, gradients, glow, glass, or floating decorations.
- Hide privacy details behind legal copy.
