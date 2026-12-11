import { principlesMarkdown } from './principles.js';

const ANTI_SLOP = `# Anti-slop rules

Slop is a page that could belong to anyone. The audit looks for specific tells, not for "vibes."

## Visual tells

- Purple, indigo, cyan, or pink gradients used as the page background or the hero. A gradient is not a palette.
- Neon glow: a wide, saturated box-shadow (purple bloom, cyan bloom) behind a card.
- Glassmorphism: a translucent panel with a backdrop blur, usually on top of the gradient.
- Three equal cards in a row, each opening with an emoji and a verb. That grid is the default shape of an unread prompt.
- Browser-default type. If body is still Times New Roman, nobody chose a typeface.
- Gray text on white that fails 4.5:1, and text sitting on a tint that was never checked.
- Broken images, and boxes wider than the viewport at 390px or 1440px.
- A drop shadow and a 24px radius on every region. Depth is not decoration.
- Bordered or filled cards around every stat, feature, price, and project. The box budget is two visible cards. A form does not count, and one featured block is the intended use. Everything else sits on the open canvas, grouped by whitespace, type size, or a 1px horizontal rule.
- Stray micro-labels: a tiny uppercase eyebrow on every headline, numbered kickers (01 /, 02 /), and corner tags floating on photographs. The headline is the hierarchy.

## Copy tells

Avoid these phrases. They say nothing about the actual thing:

- delve
- elevate
- unleash
- seamlessly
- game-changer
- revolutionize
- unlock the power
- in today's fast-paced world
- cutting-edge
- supercharge
- transform your workflow

Also avoid:

- Invented quotes attributed to "Sarah J., CEO at TechCorp" or the same shape (first name, last initial, title, fake company).
- A stack of em dashes where a period would do. More than a couple on a short page reads as generated.
- Headlines like "Welcome to the future of innovation." Say what the thing is.
- Placeholder facts: 555 phone numbers, example.com, lorem ipsum, and [Company Name] brackets.
- “Licensed & insured” with no license number, and “Est.” with no year.
- The cadence “isn’t just / not just / is not”, “We [verb] so you can [verb]”, and a run of sentences that are all the same length.
- Three sections in a row with the same columns. One of them should be a full-width band or a proof list.
- The same hero on every client. Full-bleed is for a photograph that earns the frame. Other pages want an asymmetric open canvas, a multi-frame layout, or a typographic poster.

## What to do instead

Name a material, a place, a price, a time, or a limit. Use one accent. Use two families. Keep the body column near 66ch. Make the H1 obviously larger than the paragraph, and do not prop it up with an eyebrow. Give controls a 44px hit area. Keep the page on the open canvas. Then run \`audit_page\` and fix the high findings before you show the page to anyone. A boxy or label-cluttered page does not score 100.

## Composable directions

The five theme presets are shortcuts, not a menu you have to stay inside. Call \`create_design_system\` with a brief plus a layout (\`editorial\`, \`asymmetric-split\`, \`dense-tool\`, \`single-column-showcase\`, \`directory-grid\`), a typography mood (\`editorial-serif\`, \`swiss-grotesk\`, \`technical-mono\`, \`humanist-warm\`, \`display-bold\`), and a color temperature (\`warm\`, \`cool\`, \`neutral\`, \`dark-studio\`, \`high-contrast\`). Pass a theme id as \`shortcut\` only to seed the axes you omit, then change one.

\`extract_inspiration\` reads computed styles from a public page, or from a \`previewId\`, and returns a vibe brief. Pass that brief as \`reference_tokens\`. Do not copy the reference's sentences, images, or layout. Private, loopback, and metadata URLs are rejected.
`;

export function guidelinesMarkdown(): string {
  return `${ANTI_SLOP}\n${principlesMarkdown('all')}`;
}
