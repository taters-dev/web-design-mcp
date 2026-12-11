import type { Browser } from 'playwright';
import { collectMetrics, type BoxinessMetrics, type DomMetrics, type MicroLabelMetrics } from './audit-dom.js';
import { auditCopy } from './copy.js';
import { getBrowser } from './browser.js';
import { show, type RenderTarget } from './page.js';

export type Severity = 'high' | 'medium' | 'low';
export type Verdict = 'ship' | 'revise' | 'reject';

export interface Finding {
  id: string;
  severity: Severity;
  category: 'slop' | 'typography' | 'hierarchy' | 'color' | 'layout' | 'mobile' | 'copy';
  message: string;
  fix: string;
  evidence?: string;
}

export interface AuditReport {
  score: number;
  verdict: Verdict;
  summary: string;
  findings: Finding[];
  measures: {
    bodyLineLengthCh: number | null;
    lineLengthTarget: string;
    h1ToBodyRatio: number | null;
    h1FontSize: number | null;
    bodyFontSize: number | null;
    fontFamilies: string[];
    fontFamilyLimit: number;
    contrastFailures: number;
    minTouchTargetPx: { width: number; height: number; label: string } | null;
    touchTargetMinimumPx: number;
    overflowDesktop: boolean;
    overflowMobile: boolean;
    sectionFingerprints: string[];
    repeatedSectionStructure: string | null;
    boxedCount: number;
    boxBudget: number;
    cardGroups: number;
    microLabelCount: number;
    microLabelBudget: number;
    numberedKickers: number;
  };
}

/** A form or one featured block. More bordered or filled cards than this is a finding. */
export const BOX_BUDGET = 2;
/** One or two quiet labels can be a caption. More than this is decorative clutter. */
export const MICRO_LABEL_BUDGET = 2;

const WEIGHT: Record<Severity, number> = { high: 12, medium: 7, low: 3 };

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** The structural pattern that shows up 3 or more times, if any. */
export function repeatedStructure(fingerprints: string[]): string | null {
  const counts = new Map<string, number>();
  for (const fingerprint of fingerprints) {
    counts.set(fingerprint, (counts.get(fingerprint) ?? 0) + 1);
  }
  for (const [fingerprint, count] of counts) {
    if (count >= 3) return fingerprint;
  }
  return null;
}

export function scoreFindings(findings: Finding[]): { score: number; verdict: Verdict } {
  const spent = findings.reduce((sum, finding) => sum + WEIGHT[finding.severity], 0);
  const score = Math.max(0, 100 - spent);
  const high = findings.some((finding) => finding.severity === 'high');
  let verdict: Verdict = 'revise';
  if (score < 60) verdict = 'reject';
  else if (score >= 85 && !high) verdict = 'ship';
  return { score, verdict };
}

function summarize(score: number, verdict: Verdict, findings: Finding[]): string {
  if (findings.length === 0) {
    return `Score ${score}/100, ship. Line length, type ratio, fonts, contrast, and touch targets are in range. The box budget, micro-labels, and the other slop checks are clean.`;
  }
  const next = findings
    .slice(0, 3)
    .map((finding) => finding.fix)
    .join(' ');
  return `Score ${score}/100, ${verdict}. ${next}`;
}

function buildFindings(desktop: DomMetrics, mobile: DomMetrics): Finding[] {
  const findings: Finding[] = [];
  const push = (finding: Finding) => findings.push(finding);

  if (desktop.gradientSlop || mobile.gradientSlop) {
    push({
      id: 'gradient-slop',
      severity: 'high',
      category: 'slop',
      message: 'The page uses a purple, indigo, cyan, or pink gradient.',
      fix: 'Replace the gradient with a flat paper color and one accent used on a single action.',
    });
  }
  if (desktop.glowSlop || mobile.glowSlop) {
    push({
      id: 'glow-slop',
      severity: 'high',
      category: 'slop',
      message: 'A wide saturated box-shadow is doing neon-glow duty.',
      fix: 'Remove the glow. Separate regions with a 1px rule or with space from the 8pt scale.',
    });
  }
  if (desktop.glassSlop || mobile.glassSlop) {
    push({
      id: 'glass-slop',
      severity: 'high',
      category: 'slop',
      message: 'A panel uses backdrop-filter blur (glassmorphism).',
      fix: 'Use an opaque paper color. Blur over a gradient is costume, not material.',
    });
  }
  if (desktop.emojiGrid || mobile.emojiGrid) {
    push({
      id: 'emoji-cards',
      severity: 'high',
      category: 'slop',
      message: 'A 3-column grid opens its cells with emoji. That is the default feature-card layout.',
      fix: 'Cut the grid. Write one specific paragraph, or a single list of real attributes.',
    });
  }
  if (desktop.bodyFontIsDefault) {
    push({
      id: 'default-font',
      severity: 'high',
      category: 'typography',
      message: `Body is still the browser default (${desktop.bodyFontFamily ?? 'generic serif'}).`,
      fix: 'Set an intentional font-family on body. Two families maximum: one display, one text.',
      evidence: desktop.bodyFontFamily ?? 'unset',
    });
  }
  if (desktop.brokenImages.length > 0) {
    const sample = desktop.brokenImages[0];
    push({
      id: 'broken-image',
      severity: 'high',
      category: 'slop',
      message: `${desktop.brokenImages.length} image${desktop.brokenImages.length === 1 ? '' : 's'} failed to load.`,
      fix: 'Point img src at a file that exists, or use inline SVG. Do not ship a broken image icon.',
      evidence: sample?.alt || sample?.src || 'img',
    });
  }
  if (desktop.contrastFailures.length > 0) {
    const worst = [...desktop.contrastFailures].sort((a, b) => a.ratio - b.ratio)[0];
    push({
      id: 'contrast',
      severity: 'high',
      category: 'color',
      message: `${desktop.contrastFailures.length} text block${desktop.contrastFailures.length === 1 ? '' : 's'} fail WCAG contrast. Worst is ${worst.ratio}:1 and needs ${worst.required}:1.`,
      fix: 'Darken the text or lighten the paper until body copy clears 4.5:1. Check muted and footer colors, not just the headline.',
      evidence: `“${worst.sample}” at ${worst.fontSize}px`,
    });
  }
  if (desktop.lineLengthCh !== null && desktop.lineLengthCh > 80) {
    push({
      id: 'line-length',
      severity: 'high',
      category: 'typography',
      message: `Body text is about ${Math.round(desktop.lineLengthCh)}ch wide. Comfortable reading is 55–75ch.`,
      fix: 'Set the paragraph column to max-width: 66ch.',
      evidence: desktop.lineLengthSample ?? undefined,
    });
  }
  const ratio =
    desktop.h1FontSize && desktop.bodyFontSize ? desktop.h1FontSize / desktop.bodyFontSize : null;
  if (!desktop.h1Text) {
    push({
      id: 'h1-ratio',
      severity: 'high',
      category: 'hierarchy',
      message: 'The page has no H1.',
      fix: 'Add one H1 that says what this thing is. Make it at least 1.8× the body size, usually 2.5–4×.',
    });
  } else if (ratio !== null && ratio < 1.75) {
    push({
      id: 'h1-ratio',
      severity: 'high',
      category: 'hierarchy',
      message: `H1 is ${Math.round(desktop.h1FontSize ?? 0)}px and body text is ${Math.round(desktop.bodyFontSize ?? 0)}px (${round1(ratio)}×). The jump is too small.`,
      fix: 'Raise the H1 to about 2.5–4× the body size. A bold paragraph is not a headline.',
    });
  }
  if (desktop.fontFamilies.length > 2) {
    push({
      id: 'font-families',
      severity: 'high',
      category: 'typography',
      message: `${desktop.fontFamilies.length} font families are in use (${desktop.fontFamilies.join(', ')}). The limit is 2.`,
      fix: 'Keep one display family and one text family. Delete the rest.',
      evidence: desktop.fontFamilies.join(', '),
    });
  }
  if (mobile.overflow) {
    push({
      id: 'overflow-mobile',
      severity: 'high',
      category: 'layout',
      message: `The page scrolls sideways at 390px (${mobile.scrollWidth}px content in a ${mobile.clientWidth}px viewport).`,
      fix: 'Remove fixed widths wider than the viewport. Use max-width: 100% and let grids shrink with minmax(0, 1fr).',
    });
  }
  if (desktop.overflow) {
    push({
      id: 'overflow-desktop',
      severity: 'high',
      category: 'layout',
      message: `The page scrolls sideways at 1440px (${desktop.scrollWidth}px content in a ${desktop.clientWidth}px viewport).`,
      fix: 'Find the element wider than the viewport (a fixed pixel width or an unbreakable string) and let it wrap.',
    });
  }
  if (mobile.touchFailures.length > 0) {
    const smallest = [...mobile.touchFailures].sort((a, b) => a.width * a.height - b.width * b.height)[0];
    push({
      id: 'touch-targets',
      severity: 'high',
      category: 'mobile',
      message: `${mobile.touchFailures.length} control${mobile.touchFailures.length === 1 ? '' : 's'} are under 44×44px at mobile width.`,
      fix: 'Give nav links, buttons, and summaries min-height: 44px and min-width: 44px. Padding counts.',
      evidence: `“${smallest.label}” is ${smallest.width}×${smallest.height}px`,
    });
  }

  const boxiness = louderBoxiness(desktop.boxiness, mobile.boxiness);
  const boxSeverity = boxinessSeverity(boxiness);
  if (boxSeverity) {
    push({
      id: 'box-budget',
      severity: boxSeverity,
      category: 'layout',
      message: `${boxiness.boxedCount} bordered or filled cards are carrying the layout. The budget is ${BOX_BUDGET} visible cards. A form does not count toward it.`,
      fix: 'Take the stats, features, prices, and projects out of bordered boxes. Let them sit on the open canvas, grouped by whitespace and type size, or separated by a 1px horizontal rule. Keep a box only for a form or a single featured block.',
      evidence: boxiness.samples.slice(0, 4).join(' | ') || `${boxiness.boxedCount} cards in ${boxiness.cardGroups} groups`,
    });
  }

  const labels = louderLabels(desktop.microLabels, mobile.microLabels);
  const labelSeverity = microLabelSeverity(labels);
  if (labelSeverity) {
    const numbered = labels.numberedCount > 0 ? ` ${labels.numberedCount} of them are numbered kickers.` : '';
    push({
      id: 'micro-labels',
      severity: labelSeverity,
      category: 'typography',
      message: `${labels.count} decorative micro-labels are cluttering headlines and images.${numbered} Tiny uppercase eyebrows, “01 /” prefixes, and corner tags are doing work the type should do.`,
      fix: 'Delete the eyebrows, the numbered prefixes, and the corner tags. Let the H1 and the section headings carry the hierarchy. One quiet caption under a photograph is enough.',
      evidence: labels.samples.slice(0, 4).join(' | ') || `${labels.count} micro-labels`,
    });
  }

  const repeated = repeatedStructure(desktop.sectionFingerprints ?? []);
  if (repeated) {
    const count = (desktop.sectionFingerprints ?? []).filter((fingerprint) => fingerprint === repeated).length;
    push({
      id: 'section-repetition',
      severity: 'medium',
      category: 'layout',
      message: `${count} sections share the structure “${repeated}”. The page is repeating one template.`,
      fix: 'Change the third section’s skeleton: a full-width media band, a data list, or a split. Do not stack three sections with the same columns.',
      evidence: repeated,
    });
  }

  for (const hit of auditCopy(desktop.text)) {
    push({
      id: hit.id,
      severity: hit.severity,
      category: 'copy',
      message: hit.message,
      fix: hit.fix,
      evidence: hit.evidence,
    });
  }

  const order: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  return findings;
}

export function reportFromMetrics(desktop: DomMetrics, mobile: DomMetrics): AuditReport {
  const findings = buildFindings(desktop, mobile);
  const { score, verdict } = scoreFindings(findings);
  const ratio =
    desktop.h1FontSize && desktop.bodyFontSize
      ? round1(desktop.h1FontSize / desktop.bodyFontSize)
      : null;
  return {
    score,
    verdict,
    summary: summarize(score, verdict, findings),
    findings,
    measures: {
      bodyLineLengthCh: desktop.lineLengthCh,
      lineLengthTarget: '55–75ch',
      h1ToBodyRatio: ratio,
      h1FontSize: desktop.h1FontSize === null ? null : Math.round(desktop.h1FontSize),
      bodyFontSize: desktop.bodyFontSize === null ? null : Math.round(desktop.bodyFontSize),
      fontFamilies: desktop.fontFamilies,
      fontFamilyLimit: 2,
      contrastFailures: desktop.contrastFailures.length,
      minTouchTargetPx: mobile.minTouchTarget,
      touchTargetMinimumPx: 44,
      overflowDesktop: desktop.overflow,
      overflowMobile: mobile.overflow,
      sectionFingerprints: desktop.sectionFingerprints ?? [],
      repeatedSectionStructure: repeatedStructure(desktop.sectionFingerprints ?? []),
      boxedCount: louderBoxiness(desktop.boxiness, mobile.boxiness).boxedCount,
      boxBudget: BOX_BUDGET,
      cardGroups: louderBoxiness(desktop.boxiness, mobile.boxiness).cardGroups,
      microLabelCount: louderLabels(desktop.microLabels, mobile.microLabels).count,
      microLabelBudget: MICRO_LABEL_BUDGET,
      numberedKickers: louderLabels(desktop.microLabels, mobile.microLabels).numberedCount,
    },
  };
}

function louderBoxiness(desktop: BoxinessMetrics | undefined, mobile: BoxinessMetrics | undefined): BoxinessMetrics {
  const left = desktop ?? { boxedCount: 0, cardGroups: 0, samples: [] };
  const right = mobile ?? { boxedCount: 0, cardGroups: 0, samples: [] };
  const primary = left.boxedCount >= right.boxedCount ? left : right;
  return {
    boxedCount: Math.max(left.boxedCount, right.boxedCount),
    cardGroups: Math.max(left.cardGroups, right.cardGroups),
    samples: primary.samples,
  };
}

function louderLabels(desktop: MicroLabelMetrics | undefined, mobile: MicroLabelMetrics | undefined): MicroLabelMetrics {
  const left = desktop ?? { count: 0, numberedCount: 0, samples: [] };
  const right = mobile ?? { count: 0, numberedCount: 0, samples: [] };
  const primary = left.count >= right.count ? left : right;
  return {
    count: Math.max(left.count, right.count),
    numberedCount: Math.max(left.numberedCount, right.numberedCount),
    samples: primary.samples,
  };
}

/** Six or more cards, or two separate card groups, is the “every section is a box” page. */
export function boxinessSeverity(box: BoxinessMetrics): Severity | null {
  if (box.boxedCount <= BOX_BUDGET) return null;
  if (box.boxedCount >= 6 || box.cardGroups >= 2) return 'high';
  return 'medium';
}

/** Six stray labels, or four numbered kickers, is a system of clutter rather than a caption. */
export function microLabelSeverity(labels: MicroLabelMetrics): Severity | null {
  if (labels.count <= MICRO_LABEL_BUDGET && labels.numberedCount < 3) return null;
  if (labels.count >= 6 || labels.numberedCount >= 4) return 'high';
  if (labels.count > MICRO_LABEL_BUDGET || labels.numberedCount >= 3) return 'medium';
  return null;
}

export async function auditTarget(target: RenderTarget, browser?: Browser): Promise<AuditReport> {
  const active = browser ?? (await getBrowser());
  const page = await active.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  try {
    await show(page, target);
    // tsx names functions with a `__name` helper that does not exist in the page.
    // Defining it here keeps page.evaluate(collectMetrics) working under tsx and tsc.
    await page.evaluate(() => {
      const scope = globalThis as unknown as { __name?: (fn: unknown, value?: string) => unknown };
      if (typeof scope.__name !== 'function') scope.__name = (fn) => fn;
    });
    const desktop = await page.evaluate(collectMetrics);
    await page.setViewportSize({ width: 390, height: 844 });
    const mobile = await page.evaluate(collectMetrics);
    return reportFromMetrics(desktop, mobile);
  } finally {
    await page.close();
  }
}
