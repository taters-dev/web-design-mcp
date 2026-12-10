export const PRINCIPLE_TOPICS = ['typography', 'hierarchy', 'layout', 'color', 'mobile'] as const;

export type PrincipleTopic = (typeof PRINCIPLE_TOPICS)[number];
export type PrincipleQuery = PrincipleTopic | 'all';

export interface DesignPrinciple {
  id: string;
  topic: PrincipleTopic;
  title: string;
  rule: string;
  why: string;
  practice: string;
  /** How audit_page measures this, when it can. */
  audit: string | null;
}

export const PRINCIPLES: DesignPrinciple[] = [
  {
    id: 'line-length',
    topic: 'typography',
    title: 'Readable line length',
    rule: 'Set body copy to 55–75 characters per line. max-width: 66ch is a reliable default.',
    why: 'Past about 80 characters the eye loses the start of the next line. Under about 45 characters, reading feels chopped into ribbons.',
    practice: 'Put the measure on the text column, not on the page. Headlines can be shorter. Do not let a paragraph run the full 1440px viewport.',
    audit: 'audit_page flags a body paragraph wider than 80ch at 1440px.',
  },
  {
    id: 'font-families',
    topic: 'typography',
    title: 'Two families maximum',
    rule: 'Use at most two font families. One for display and one for text, or one family in two sizes.',
    why: 'A third family almost always looks like the page was assembled from a font menu.',
    practice: 'Pick the pair before you write CSS. Do not load a new family for buttons, quotes, and the footer.',
    audit: 'audit_page counts the distinct families actually used on text and flags more than two.',
  },
  {
    id: 'type-scale',
    topic: 'typography',
    title: 'One type scale',
    rule: 'Pick one ratio and stay with it: 1.25 for dense UI, 1.333 for most sites, 1.5 for editorial. Body text sits at 16–20px. The H1 is usually 2–4× the body size.',
    why: 'A scale gives headlines, labels, and body text a reason to be different sizes. Random pixel values do not.',
    practice: 'Write the steps down (14, 18, 24, 32, 48, 72 or similar) and only use those. Keep headline leading tight, about 0.95–1.15, and body leading at 1.45–1.6.',
    audit: 'audit_page measures the H1-to-body computed size ratio and flags a weak jump under 1.75×.',
  },
  {
    id: 'type-weight',
    topic: 'typography',
    title: 'Two weights',
    rule: 'Use two weights, regular and medium or regular and semibold. Do not set body text in a thin or hairline cut.',
    why: 'Thin text on a screen looks elegant in a specimen and frail in a paragraph.',
    practice: 'If you need emphasis, use the second weight or italic of the text family, not a third family.',
    audit: null,
  },
  {
    id: 'single-h1',
    topic: 'hierarchy',
    title: 'One specific H1',
    rule: 'The H1 says what this thing is, in its own words. One H1 per page.',
    why: 'A slogan that could sit on any other product ("Welcome to the future") tells the reader nothing and fails the squint test.',
    practice: 'Name the offer, the place, or the object. "Twelve seats. One table." beats "Elevate your dining experience."',
    audit: 'audit_page flags a missing H1 and filler headlines such as "Welcome to the future."',
  },
  {
    id: 'h1-ratio',
    topic: 'hierarchy',
    title: 'A visible size jump',
    rule: 'The H1 should be at least 1.8× the body size, usually 2.5–4×. Editorial display type can go to about 4.5×.',
    why: 'If you squint and the headline does not separate from the paragraph, the page has no hierarchy.',
    practice: 'Change the ratio, not the weight alone. A bold 18px headline on 16px body text is still body text.',
    audit: 'audit_page divides computed H1 font-size by the body paragraph font-size.',
  },
  {
    id: 'above-the-fold',
    topic: 'hierarchy',
    title: 'Above-the-fold clarity',
    rule: 'At a 900px-tall window the first screen shows the name, what the thing is, and one action.',
    why: 'Readers decide whether to stay before they scroll. A hero that is only a gradient and a verb wastes that decision.',
    practice: 'Write the first screen as a sentence: who, what, where or for whom, and the single next step. Push proof, detail, and FAQ below.',
    audit: null,
  },
  {
    id: 'one-action',
    topic: 'hierarchy',
    title: 'One primary action',
    rule: 'One primary action. Secondary actions are quiet text links, not a second button of equal weight.',
    why: 'Two filled buttons ask the reader to design the page for you.',
    practice: 'The accent color belongs to that one action (and maybe a single rule). Everything else stays ink on paper.',
    audit: null,
  },
  {
    id: 'spacing-rhythm',
    topic: 'layout',
    title: '8pt spacing rhythm',
    rule: 'Space on an 8pt grid: 8, 16, 24, 32, 48, 64, 96. At 1× CSS, 8pt is 8px.',
    why: 'Odd gaps (13, 22, 37) never line up with each other, so the page feels unmeasured even when each gap looked fine alone.',
    practice: 'Padding, gaps, and section margins all come from that list. Use 8 inside a group and 64 or 96 between groups.',
    audit: null,
  },
  {
    id: 'gestalt-proximity',
    topic: 'layout',
    title: 'Gestalt proximity',
    rule: 'Things that belong together sit closer to each other than to the next group.',
    why: 'Proximity is how readers tell a label from the paragraph it introduces, and a section from the next section, without a box around every idea.',
    practice: 'A heading sits 8–16px above its text and 64–96px below the previous section. Do not put the same margin on every element.',
    audit: null,
  },
  {
    id: 'alignment-axes',
    topic: 'layout',
    title: 'Consistent alignment',
    rule: 'Pick one or two vertical axes and keep text, labels, and actions on them.',
    why: 'Centered headline, left paragraph, centered cards, left footer is the default "AI landing page" silhouette.',
    practice: 'Left-align the column. A second axis (a narrow label column beside the text) is enough variation. Do not center every block.',
    audit: null,
  },
  {
    id: 'no-overflow',
    topic: 'layout',
    title: 'No horizontal overflow',
    rule: 'The page does not scroll sideways at 390px or at 1440px.',
    why: 'A sideways scroll on a phone usually means a fixed width, a long word, or 100vw plus padding. It feels broken immediately.',
    practice: 'Use max-width: 100% on images, minmax(0, 1fr) in grids, and overflow-wrap on long strings. Do not hide the bug with overflow-x: hidden on the body.',
    audit: 'audit_page compares scrollWidth to clientWidth at 390×844 and 1440×900.',
  },
  {
    id: 'color-proportion',
    topic: 'color',
    title: '60-30-10 color',
    rule: 'About 60% ground (paper or night), 30% structure and text, 10% accent. One accent, used for the single primary action.',
    why: 'When every card, icon, and button is the accent, nothing is a signal. The ground color is the design.',
    practice: 'Paint the page in paper and ink first. Add the accent last, on the action and at most one rule or underline.',
    audit: null,
  },
  {
    id: 'contrast',
    topic: 'color',
    title: 'WCAG contrast',
    rule: 'Body text at least 4.5:1 against its real background. Large text (24px, or about 19px bold) at least 3:1.',
    why: 'Gray-on-white and white-on-pastel are how pages fail in daylight. A color that looks fine on a designer display often does not.',
    practice: 'Check the muted color, not just the ink. Placeholder gray, footer gray, and text on a tinted band are the usual failures.',
    audit: 'audit_page samples computed colors, composites alpha over parent backgrounds, and flags ratios below the WCAG line.',
  },
  {
    id: 'neutrals',
    topic: 'color',
    title: 'Neutrals do the work',
    rule: 'Choose a paper, an ink, a muted ink, and a hairline. Build the page with those before touching the accent.',
    why: 'A gradient is not a palette. Neon glow is not a shadow. If the neutrals are right, the page already looks finished.',
    practice: 'Write the neutrals as tokens (--paper, --ink, --muted, --rule) and do not invent a new gray per section.',
    audit: 'audit_page flags purple/indigo-to-cyan/pink gradients and neon glow shadows as slop, separate from the contrast check.',
  },
  {
    id: 'touch-targets',
    topic: 'mobile',
    title: '44px touch targets',
    rule: 'Nav links, buttons, summaries, and form controls need a hit area of at least 44×44px. Padding counts.',
    why: 'A 10px "Get started" control is a miss on a phone, even when the desktop mock looks tight and tasteful.',
    practice: 'Give header and footer controls min-height: 44px and min-width: 44px. Inline links inside a paragraph are text, not buttons. Do not turn every noun into a pill.',
    audit: 'audit_page measures interactive controls at 390×844 and flags any side under 44px.',
  },
  {
    id: 'mobile-first-column',
    topic: 'mobile',
    title: 'The 390px column',
    rule: 'The page has to make sense at 390px wide before you add a desktop layout. Keep at least 16px between text and the screen edge.',
    why: 'Shrinking a desktop row until it overflows is how feature grids break. The narrow column is the real layout.',
    practice: 'Stack sections. Let the H1 stay clearly larger than the body. Do not hide essential information behind hover.',
    audit: 'Overflow and touch-target checks both run at a 390×844 viewport.',
  },
  {
    id: 'no-hover-only',
    topic: 'mobile',
    title: 'No hover-only information',
    rule: 'Anything revealed on hover must also be available on tap.',
    why: 'Most phones have no hover. A menu, caption, or price that only appears on hover is missing.',
    practice: 'Use a disclosure (details/summary or a button) for extra detail. Hover can change color. It should not be the only way to see the content.',
    audit: null,
  },
];

export function principlesFor(topic: PrincipleQuery): DesignPrinciple[] {
  if (topic === 'all') return PRINCIPLES;
  return PRINCIPLES.filter((principle) => principle.topic === topic);
}

export function principlesMarkdown(topic: PrincipleQuery = 'all'): string {
  const principles = principlesFor(topic);
  const topics = topic === 'all' ? PRINCIPLE_TOPICS : [topic];
  const lines: string[] = [
    '# Web design principles',
    '',
    'Practical rules for a simple, specific page. These are the checks behind `get_design_principles` and, where a browser can measure them, `audit_page`. The five presets are shortcuts into `create_design_system`. Change layout, typography, or color temperature so the next site is not a copy of the last one.',
    '',
  ];
  for (const name of topics) {
    lines.push(`## ${name}`, '');
    for (const principle of principles.filter((item) => item.topic === name)) {
      lines.push(`### ${principle.title}`, '', principle.rule, '', principle.why, '', `Practice: ${principle.practice}`, '');
      if (principle.audit) lines.push(`Audit: ${principle.audit}`, '');
    }
  }
  return lines.join('\n').trim() + '\n';
}
