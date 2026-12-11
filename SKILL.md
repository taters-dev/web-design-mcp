---
name: web-design
description: Design and ship a simple, specific website without AI-slop tells. Use when building a landing page or small site, choosing a visual direction, or reviewing HTML for generic AI design, weak type, or broken mobile layout.
---

# Web design

Design one specific page. A reader should be able to say what the thing is, who it is for, and what to do next without scrolling past a slogan.

If the Web Design MCP server is connected, use it. The tools are the same no matter which model is calling them.

## Workflow

1. Call `get_design_principles` with topic `all`.
2. Call `collect_brief` with the industry or the free-text brief. Ask for every required fact that is not already known. Do not invent a license number, a year, a project, a phone number, or a quote. Call `get_domain_conventions` for the same industry and use that vocabulary.
3. Call `create_design_system` with a brief and explicit axes: `layout`, `typography`, and `color_temperature`. The five theme ids are shortcuts. Pass one as `shortcut` only to seed axes you omit, then change at least one axis so the next site is not the same preset again. If the user did not supply a reference, pass 1–2 real public sites in this industry as `reference_urls`. The tool runs `extract_inspiration` on each and skips any URL that fails. Use the vibe. Do not copy sentences, images, or the layout.
4. You can also call `extract_inspiration` yourself (public `url`, or `previewId` for a page this server saved) and pass `reference_tokens`. Private, loopback, and metadata URLs are rejected.
5. Follow the returned `sectionPlan`. No more than two sections in a row may share a structure. Include the full-width band and the proof section. Write a full HTML document: doctype, charset, viewport, title, and the returned `:root` tokens. No framework is required. Use only facts you were given.
6. Call `publish_preview` with the HTML. Read the score, the verdict, and every finding.
7. Fix every high finding. Publish again until the verdict is `ship` (85 or higher, and no high findings).
8. Call `screenshot_page` and look at the desktop (1440×900) and mobile (390×844) images before you decide the page is done. Answer the `critiqueRubric`: would an agency designer spot this as a template? Name the 3 most generic elements and give specific CSS or layout fixes.
9. Call `record_walkthrough` when the page scrolls or has something to open. Models that cannot watch the mp4 still get 4–6 keyframe PNGs. Desktop video is scaled to at most 1280×720 so a small host can encode it.
10. When the user reacts to a page, call `record_taste_feedback` with a reusable design rule. Then keep going. `create_design_system` and `audit_page` already read the saved taste.

Resources `webdesign://guidelines`, `webdesign://principles`, and `webdesign://taste`, and the prompt `design-a-page`, carry the same rules.

## Taste

Taste lives in `DATA_DIR/taste-profile.json`. No model API is called.

Call `get_taste_profile` before designing. Global rules always apply. An industry filter also returns that industry’s rules. `webdesign://taste` is the same list.

Call `record_taste_feedback` when the user likes or dislikes something you can reuse:

- `sentiment`: `like` or `dislike`
- `element`: `hero`, `typography`, `color`, `spacing`, `navigation`, `imagery`, `pacing`, `copy`, `layout`, or `general`
- `proposedRule`: a concrete move. "Keep the hero left-aligned and use a rust accent." is a rule. "Looks bad" is not. "Change the phone number to 503-228-4400" is a one-off edit, not taste.
- `reason`: why it should stick
- `scope`: `global`, or an industry such as `construction` or `saas`
- `sourceSite`: optional URL or name

The server rejects vague notes and one-off copy edits. The same rule again raises its weight. A direct contradiction returns `status: "conflict"` and `conflictingRuleId`. Pass that id as `replaceRuleId` only after the user agrees to replace it. Pass `removeRuleId` to `get_taste_profile` when a rule should go.

`create_design_system` includes matching rules in `tasteRules` and `guardrails`, and shifts color, type, or layout when the user did not already set that axis or a shortcut. A like is an optional motif: use at most one that fits this client, and rotate to a different motif next time. A dislike still applies. `audit_page` and `publish_preview` return `activeTasteRules` and `tasteChecks`. Read the dislikes and fix the page. Likes do not change the numeric score, and they are not a second checklist.

## Design principles

### Typography

- Set body copy to 55–75 characters per line. `max-width: 66ch` is a reliable default. Lines past about 80 characters make the eye lose its place. The audit flags a body paragraph wider than 80ch at 1440px.
- Use at most two font families. One for display and one for text, or one family in two sizes. A third family looks like a font menu. The audit counts families actually used on text.
- Pick one type scale and stay with it: 1.25 (minor third) for dense UI, 1.333 (perfect fourth) for most sites, 1.5 (perfect fifth) for editorial. Body text sits at 16–20px. The H1 is usually 2–4× the body, and at least 1.8×. The audit divides computed H1 size by body size. Do not invent an 11px step for an eyebrow. The size jump is the hierarchy.
- Body line-height 1.45–1.6. Headlines 0.95–1.15.
- Two weights are enough. Do not set body text in a thin or hairline cut.
- No stray micro-labels. A tiny uppercase eyebrow, a `01 /` prefix, or a corner tag on a photograph is clutter. One caption under a photo is enough. The audit flags more than two of these, and four numbered kickers or six labels is a high finding.

### Hierarchy

- One H1. It says what this thing is, in its own words. "Twelve seats. One table." beats "Welcome to the future."
- The size jump has to survive a squint. A bold 18px line on 16px body text is still body text.
- Above the fold, at a 900px-tall window: the name, what the thing is, and one action. Save proof and detail for the scroll.
- One primary action. Secondary actions are quiet text links, not a second button of equal weight.
- Each section has one job, named by its heading. If two sections say the same thing, cut one. Do not add a kicker above the heading to name it a second time.

### Layout

- Space on an 8pt grid: 8, 16, 24, 32, 48, 64, 96. At 1× CSS, 8pt is 8px. Odd gaps (13, 22, 37) never line up.
- Gestalt proximity: things that belong together sit closer to each other than to the next group. A heading sits 8–16px above its text and 64–96px below the previous section. Space and a 1px rule make the group. A box around it does not.
- Open canvas. The box budget is two visible cards. A form does not count, and one featured block is the intended use. Stats, features, prices, and projects sit on the paper. The audit counts bordered or filled cards and flags more than two, so a boxy page cannot score 100. Six or more cards is a high finding.
- Pick the hero for this subject. Full-bleed atmospheric only when the photograph earns it (a building, a room, a plate). Otherwise use an asymmetric open canvas, a multi-frame diptych or triptych, or a typographic poster. `plan_sections` names one and lists the other three. Rotate on the next client.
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
- A row of cards should not be there to reflow. If a list does not fit, it becomes stacked rows with a hairline, not a horizontal scroller and not a 10px font.

## Anti-slop

Do not ship these. `audit_page` and `publish_preview` look for them on purpose.

Visual:

- Purple, indigo, cyan, or pink gradients.
- Neon glow: a wide saturated `box-shadow`.
- Glassmorphism: `backdrop-filter: blur` on a translucent panel.
- A 3-column row of cards that each open with an emoji.
- Bordered or filled cards around every stat, feature, price, or project. Hairline rows and whitespace are the layout.
- Tiny uppercase eyebrows, `01 /` kickers, and corner tags on photographs.
- The same full-bleed hero, or the same card grid, on clients that do not share a subject.
- Body text left on the browser default (Times New Roman).
- Low-contrast gray on white.
- Broken images and horizontal overflow at 390 or 1440.

Copy, cut on sight:

- delve, elevate, unleash, seamlessly, game-changer, revolutionize
- unlock the power, in today's fast-paced world, cutting-edge, supercharge, transform your workflow
- Invented quotes of the form "Sarah J., CEO at TechCorp"
- A stack of em dashes where periods would do
- Headlines like "Welcome to the future of innovation"
- 555 phone numbers, example.com, lorem ipsum, and [Company Name]
- “Licensed & insured” with no license number, and “Est.” with no year
- “This isn’t just X, it’s Y”, “We build … so you can …”, and paragraphs whose sentences are all one length
- A section with no name, place, number, or concrete noun
- Three sections that share one DOM skeleton

Say a material, a place, a price, a time, or a limit instead.

## Composable system

`collect_brief` lists the facts to gather for that industry. For construction and trades that means a license number, years operating, a service area, three named projects with place and scope, owner or crew names, real contact details, and photos of real work. `missingFacts` on `create_design_system` is the same list filtered to what the brief does not already contain.

`get_domain_conventions` returns a hand-curated pack for construction, b2b-consulting, saas, hospitality, healthcare, ecommerce, real-estate, legal-finance, fitness, and creative-studio. Aliases map (“roofing contractor” is construction). Anything else gets a general pack.

`plan_sections` (also included on `create_design_system`) is the section order. The posture is open-canvas editorial. Variety is required: no third section in a row with the same pattern, at least one full-width visual or feature band, and at least one data or proof section set as a ruled list rather than stat cards. `hero.composition` is chosen for this client. The other compositions stay in `hero.alternates`. Full-bleed is for a photograph that earns the frame.

`create_design_system` is the way to get a new look. Axes:

- Layout: `editorial`, `asymmetric-split`, `dense-tool`, `single-column-showcase`, `directory-grid`
- Typography: `editorial-serif`, `swiss-grotesk`, `technical-mono`, `humanist-warm`, `display-bold`
- Color temperature: `warm`, `cool`, `neutral`, `dark-studio`, `high-contrast`

The tool returns `:root` custom properties, a two-family Google Fonts pairing (about twenty curated pairs, chosen from the brief so a roofer is not set in the same faces as a law journal), three OKLCH palette candidates, a section plan, the facts still missing from the brief, and guardrails. The selected tokens are the ones in `tokens` and `css`. Every text color clears WCAG AA (4.5:1 for body, 3:1 for large text). Purple, cyan, and pink costume colors are rejected. Recent palettes and font pairs are remembered so the next brief does not repeat them, unless you passed `shortcut` for that preset.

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
