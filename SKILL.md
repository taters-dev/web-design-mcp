---
name: web-design
description: Design and ship a simple, specific website without AI-slop tells. Use when building a landing page or small site, choosing a visual direction, or reviewing HTML for generic AI design, weak type, or broken mobile layout.
---

# Web design

Design one specific page. A reader should be able to say what the thing is, who it is for, and what to do next without scrolling past a slogan.

If the Web Design MCP server is connected, use it. The tools are the same no matter which model is calling them.

## Workflow

1. Call `get_design_principles` with topic `all`.
2. Call `create_design_system` with a brief and explicit axes: `layout`, `typography`, and `color_temperature`. The five theme ids are shortcuts. Pass one as `shortcut` only to seed axes you omit, then change at least one axis so the next site is not the same preset again.
3. If a reference site exists, call `extract_inspiration` first (public `url`, or `previewId` for a page this server saved) and pass `reference_tokens`. Use the vibe. Do not copy sentences, images, or the layout. Private, loopback, and metadata URLs are rejected.
4. Write a full HTML document: doctype, charset, viewport, title, and the returned `:root` tokens. No framework is required.
5. Call `publish_preview` with the HTML. Read the score, the verdict, and every finding.
6. Fix every high finding. Publish again until the verdict is `ship` (85 or higher, and no high findings).
7. Call `screenshot_page` and look at the desktop (1440×900) and mobile (390×844) images before you decide the page is done.
8. Call `record_walkthrough` when the page scrolls or has something to open. Models that cannot watch the mp4 still get 4–6 keyframe PNGs.

Resources `webdesign://guidelines` and `webdesign://principles`, and the prompt `design-a-page`, carry the same rules.

## Design principles

### Typography

- Set body copy to 55–75 characters per line. `max-width: 66ch` is a reliable default. Lines past about 80 characters make the eye lose its place. The audit flags a body paragraph wider than 80ch at 1440px.
- Use at most two font families. One for display and one for text, or one family in two sizes. A third family looks like a font menu. The audit counts families actually used on text.
- Pick one type scale and stay with it: 1.25 (minor third) for dense UI, 1.333 (perfect fourth) for most sites, 1.5 (perfect fifth) for editorial. Body text sits at 16–20px. The H1 is usually 2–4× the body, and at least 1.8×. The audit divides computed H1 size by body size.
- Body line-height 1.45–1.6. Headlines 0.95–1.15.
- Two weights are enough. Do not set body text in a thin or hairline cut.

### Hierarchy

- One H1. It says what this thing is, in its own words. "Twelve seats. One table." beats "Welcome to the future."
- The size jump has to survive a squint. A bold 18px line on 16px body text is still body text.
- Above the fold, at a 900px-tall window: the name, what the thing is, and one action. Save proof and detail for the scroll.
- One primary action. Secondary actions are quiet text links, not a second button of equal weight.
- Each section has a label and one job. If two sections say the same thing, cut one.

### Layout

- Space on an 8pt grid: 8, 16, 24, 32, 48, 64, 96. At 1× CSS, 8pt is 8px. Odd gaps (13, 22, 37) never line up.
- Gestalt proximity: things that belong together sit closer to each other than to the next group. A heading sits 8–16px above its text and 64–96px below the previous section.
- Pick one or two vertical axes and keep to them. Centered headline, left paragraph, centered cards is the default landing-page silhouette. Left-align the column.
- Nothing scrolls sideways at 390px or at 1440px. Do not hide the bug with `overflow-x: hidden` on the body. The audit compares `scrollWidth` to `clientWidth` at both sizes.
- Images fit their column (`max-width: 100%`). A broken image icon is a broken page.

### Color

- 60-30-10. About 60% ground (paper or night), 30% structure and text, 10% accent. The accent marks the one primary action and maybe a single rule. If everything is accent, nothing is.
- Body text at least 4.5:1 against its real background. Large text (24px, or about 19px bold) at least 3:1. The audit samples computed colors and composites alpha over parent backgrounds. Check muted and footer gray, not just the headline.
- Choose paper, ink, muted ink, and a hairline before you touch the accent. Write them as tokens and do not invent a new gray per section.
- A purple-to-cyan or pink gradient is not a palette. Neon glow is not a shadow.

### Mobile

- Nav links, buttons, summaries, and form controls need a hit area of at least 44×44px. Padding counts. Inline links inside a paragraph are text, not buttons. The audit measures controls at 390×844.
- The page has to make sense at 390px before you add a desktop layout. Keep at least 16px between the text and the screen edge.
- Anything revealed on hover must also be available on tap. Hover can change a color. It cannot be the only way to see the content.
- A row of cards that does not fit becomes a stack. It does not become a horizontal scroller or a 10px font.

## Anti-slop

Do not ship these. `audit_page` and `publish_preview` look for them on purpose.

Visual:

- Purple, indigo, cyan, or pink gradients.
- Neon glow: a wide saturated `box-shadow`.
- Glassmorphism: `backdrop-filter: blur` on a translucent panel.
- A 3-column row of cards that each open with an emoji.
- Body text left on the browser default (Times New Roman).
- Low-contrast gray on white.
- Broken images and horizontal overflow at 390 or 1440.

Copy, cut on sight:

- delve, elevate, unleash, seamlessly, game-changer, revolutionize
- unlock the power, in today's fast-paced world, cutting-edge, supercharge, transform your workflow
- Invented quotes of the form "Sarah J., CEO at TechCorp"
- A stack of em dashes where periods would do
- Headlines like "Welcome to the future of innovation"

Say a material, a place, a price, a time, or a limit instead.

## Composable system

`create_design_system` is the way to get a new look. Axes:

- Layout: `editorial`, `asymmetric-split`, `dense-tool`, `single-column-showcase`, `directory-grid`
- Typography: `editorial-serif`, `swiss-grotesk`, `technical-mono`, `humanist-warm`, `display-bold`
- Color temperature: `warm`, `cool`, `neutral`, `dark-studio`, `high-contrast`

The tool returns `:root` custom properties, a two-family Google Fonts pairing (or one, when the mood is a single grotesque), a section cadence, and guardrails. Every text color clears WCAG AA (4.5:1 for body, 3:1 for large text). Purple, cyan, and pink costume colors are rejected.

`extract_inspiration` returns surface, ink, accent, the display and body families it actually computed, the H1-to-body ratio, radius (`sharp`, `subtle`, `rounded`), density (`airy`, `balanced`, `compact`), and a one-line structure cue. That object is `reference_tokens`. It is not a license to recreate the page.

## Themes

Five shortcuts. Pass the id as `shortcut`, then change an axis. Do not ship the same preset twice.

| Id | Use when |
| --- | --- |
| `editorial-warm-paper` | The work is a physical thing: a shop, a studio, a supper, a journal. Fraunces and Source Sans 3, warm paper, one terracotta underline. |
| `swiss-minimal` | The page should feel engineered. One grotesque, a black rule, a single red mark. No cards, no radius, no shadow. |
| `dark-technical-studio` | Night mode without a neon costume. IBM Plex Sans for text, Plex Mono for labels only, one acid rule. |
| `tactile-craft` | Makers and food. Newsreader and Outfit, clay paper, one ochre underline. Name the material. Do not fake craft with a texture. |
| `coastal-ledger` | A service with a place: a guide, a clinic, an inn. Fog paper, navy ink, one sea-glass rule. Not startup blue. |

Read `get_theme` for the tokens, the anti-patterns, and the axes that shortcut maps to. Then call `create_design_system`.

## What finished looks like

- Verdict `ship` from `publish_preview`.
- You have looked at the desktop and mobile screenshots, not only the code.
- The first screen names the thing and offers one action.
- The body column is near 66ch, the H1 is obviously larger, and controls can be tapped.
