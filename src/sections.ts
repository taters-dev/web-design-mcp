import { getDomainConventions, matchIndustry } from './conventions.js';

export type SectionPattern =
  | 'hero'
  | 'split'
  | 'list'
  | 'media-band'
  | 'feature-band'
  | 'data-proof'
  | 'statement'
  | 'directory';

export interface PlannedSection {
  id: string;
  role: string;
  pattern: SectionPattern;
  summary: string;
}

export const HERO_COMPOSITIONS = [
  'full-bleed-atmospheric',
  'asymmetric-open-canvas',
  'multi-frame',
  'typographic-poster',
] as const;

export type HeroComposition = (typeof HERO_COMPOSITIONS)[number];

export interface HeroPlan {
  composition: HeroComposition;
  summary: string;
  when: string;
  /** The compositions not chosen for this client. Rotate to one of these next time. */
  alternates: HeroComposition[];
}

export interface SectionPlan {
  kind: 'section-plan';
  layout: string;
  industry: { id: string; label: string; fallback: boolean };
  /** Open-canvas editorial is the default. Cards are the exception. */
  canvas: 'open-canvas';
  boxBudget: string;
  hero: HeroPlan;
  sections: PlannedSection[];
  rules: string[];
}

export const BOX_BUDGET_RULE =
  'Open canvas. The box budget is two visible cards. A form does not count, and one featured block is the intended use. Do not wrap stats, features, prices, or projects in bordered or filled cards. Group them with whitespace, type hierarchy, or a 1px horizontal rule.';

export const SECTION_RULES = [
  'No more than two consecutive sections may share the same structural pattern.',
  'At least one section is a full-width visual, media, or feature band. A full-bleed photograph is for a subject that earns the frame, not the default hero.',
  'At least one section is concrete data or proof: numbers, names, places, or a spec list, set as a ruled list or a single line, not stat cards.',
  BOX_BUDGET_RULE,
  'Vary the hero. Use hero.composition for this client. The alternates are full-bleed atmospheric, asymmetric open canvas, multi-frame, and typographic poster. Do not ship the same hero on the next client.',
  'Confident type. The H1 and the section headings carry the page. No tiny uppercase eyebrow above the headline, no 01 / 02 / kickers, and no corner tags on photographs.',
  'Saved taste likes are optional motifs. Use at most one that fits this client. Do not stamp every like onto the page. Dislikes still apply.',
];

const HERO_COPY: Record<HeroComposition, { summary: string; when: string }> = {
  'full-bleed-atmospheric': {
    summary:
      'One photograph, edge to edge, type in the margin or a single line on the image. No card, no corner tag, no eyebrow. Use this only when the subject earns the frame.',
    when: 'A building, a room, a landscape, or a plate can carry a full-bleed hero. A generic stock frame cannot.',
  },
  'asymmetric-open-canvas': {
    summary:
      'Open paper. A narrow column and a wide sentence on two axes. The H1 is the hero. No box around it and no kicker above it.',
    when: 'A service, a practice, or a trade where the words and one fact do the work.',
  },
  'multi-frame': {
    summary:
      'Two or three photographs in an unequal diptych or triptych, with paper between the frames. Not three equal bordered cards, and not one generic full-bleed.',
    when: 'A portfolio, a set of projects, or a story that needs more than one frame.',
  },
  'typographic-poster': {
    summary: 'The H1 is the whole hero. Huge type, one concrete fact under it, almost no image. Open canvas.',
    when: 'The name and one fact can hold the first screen: a supper club, a studio, a short menu.',
  },
};

/** Pick one hero for this client. The other three stay in `alternates` so the next client can rotate. */
export function chooseHero(input: { industryId: string; brief: string; layout: string }): HeroPlan {
  const text = `${input.brief} ${input.industryId}`.toLowerCase();
  let composition: HeroComposition = 'asymmetric-open-canvas';
  if (/wedding|photographer|photography|portrait/.test(text)) composition = 'multi-frame';
  else if (/home builder|custom home|\barchitect|\bresidence|\bbuilder\b/.test(text)) composition = 'full-bleed-atmospheric';
  else if (/restaurant|\bcafe\b|supper|bakery|kitchen|\bmenu\b|filipino|diner|bistro/.test(text)) composition = 'typographic-poster';
  else if (input.layout === 'single-column-showcase' || input.industryId === 'creative-studio') composition = 'multi-frame';
  else if (input.layout === 'dense-tool' || input.industryId === 'saas') composition = 'typographic-poster';
  else if (input.layout === 'directory-grid') composition = 'asymmetric-open-canvas';
  const copy = HERO_COPY[composition];
  return {
    composition,
    summary: copy.summary,
    when: copy.when,
    alternates: HERO_COMPOSITIONS.filter((item) => item !== composition),
  };
}

const FULL_BLEED: ReadonlySet<SectionPattern> = new Set(['media-band', 'feature-band']);

type LayoutId = 'editorial' | 'asymmetric-split' | 'dense-tool' | 'single-column-showcase' | 'directory-grid';

function proofSummary(industryId: string): string {
  switch (industryId) {
    case 'construction':
      return 'License number, service area, and three jobs with city, scope, and year.';
    case 'hospitality':
      return 'Address, days, a clock time, and a price or a seat count.';
    case 'saas':
      return 'Price or limit, the platform it runs on, and one thing it does not do. One line or a ruled list, not three stat cards.';
    case 'healthcare':
      return 'Clinician, credential, hours, and the street address.';
    case 'legal-finance':
      return 'Named person, jurisdiction, license or bar number, and the matters handled.';
    case 'real-estate':
      return 'Brokerage, license, territory, and one price or sold example.';
    case 'fitness':
      return 'Schedule, address, and the price of a class or membership.';
    case 'ecommerce':
      return 'Price, material or size, and where it ships from.';
    case 'creative-studio':
      return 'Three projects: title or client, year, and the role you played.';
    case 'b2b-consulting':
      return 'A named principal, one engagement with a number, and how long the work takes.';
    default:
      return 'A short list of real figures: a price, a date, a place, or a limit. On the open canvas, not in stat cards.';
  }
}

function basePlan(layout: LayoutId, industryId: string): PlannedSection[] {
  const proof = proofSummary(industryId);
  switch (layout) {
    case 'asymmetric-split':
      return [
        { id: 'open', role: 'Name and one action', pattern: 'hero', summary: 'Open canvas. Narrow heading column, wide sentence, one link on the text axis. No box and no eyebrow.' },
        { id: 'proof', role: 'Proof', pattern: 'data-proof', summary: proof },
        { id: 'picture', role: 'Full-width image', pattern: 'media-band', summary: 'One photograph or drawing, edge to edge, with a caption that names a place or a material.' },
        { id: 'index', role: 'Offer', pattern: 'list', summary: 'Rows, not equal cards. A label and a fact on each row.' },
        { id: 'note', role: 'One specific paragraph', pattern: 'statement', summary: 'A single story or constraint. No second hero.' },
        { id: 'visit', role: 'Contact', pattern: 'split', summary: 'Address or inbox on the same two axes as the opening.' },
      ];
    case 'dense-tool':
      return [
        { id: 'open', role: 'Product name and one action', pattern: 'hero', summary: 'Name, one sentence, one button, on open paper. No illustration behind it and no card around it.' },
        { id: 'spec', role: 'Spec', pattern: 'data-proof', summary: proof },
        { id: 'band', role: 'One feature, full width', pattern: 'feature-band', summary: 'A single capability with a screenshot or a mono label, full measure of the page.' },
        { id: 'index', role: 'The rest of the surface', pattern: 'list', summary: 'A short list of what it is not, or of the keys and limits.' },
        { id: 'picture', role: 'Product picture', pattern: 'media-band', summary: 'One real screen or object, captioned.' },
      ];
    case 'single-column-showcase':
      return [
        { id: 'open', role: 'Name', pattern: 'hero', summary: 'Large H1, one paragraph, one action. The type is the hero. No kicker above it.' },
        { id: 'note', role: 'Why this one', pattern: 'statement', summary: 'One concrete paragraph. A material, a client, or a constraint.' },
        { id: 'picture', role: 'Full-width work', pattern: 'media-band', summary: 'One image, full width, captioned with a year or a place.' },
        { id: 'proof', role: 'Facts', pattern: 'data-proof', summary: proof },
        { id: 'index', role: 'Index', pattern: 'list', summary: 'A short index of the rest. Not a row of icon cards.' },
      ];
    case 'directory-grid':
      return [
        { id: 'open', role: 'What this index is', pattern: 'hero', summary: 'Name and one line of context on open paper. Left aligned. No eyebrow.' },
        { id: 'index', role: 'Rows', pattern: 'directory', summary: 'Hairline rows. A label and a fact. No emoji column.' },
        { id: 'proof', role: 'Proof', pattern: 'data-proof', summary: proof },
        { id: 'picture', role: 'One picture', pattern: 'media-band', summary: 'A single full-width image so the page is not only rows.' },
        { id: 'visit', role: 'Contact', pattern: 'split', summary: 'How to start, on two axes, not a second copy of the index.' },
      ];
    default:
      return [
        { id: 'open', role: 'Masthead', pattern: 'hero', summary: 'H1 and a 66ch lede on open paper. One action. No eyebrow and no box.' },
        { id: 'story', role: 'The specific thing', pattern: 'split', summary: 'A narrow label and a wide column. One job for the section.' },
        { id: 'proof', role: 'Proof', pattern: 'data-proof', summary: proof },
        { id: 'picture', role: 'Full-width image', pattern: 'media-band', summary: 'One full-width photograph or a large captioned figure. Not a three-up gallery.' },
        { id: 'index', role: 'Details', pattern: 'list', summary: 'A ruled list: menu, services, or steps, each with a fact.' },
        { id: 'visit', role: 'Visit', pattern: 'split', summary: 'Hours, address, or the next step. Different content from the first split.' },
      ];
  }
}

function replacement(pattern: SectionPattern, missingFull: boolean, missingProof: boolean): PlannedSection {
  if (missingProof) {
    return {
      id: 'proof-break',
      role: 'Proof',
      pattern: 'data-proof',
      summary: 'Break the repeated structure with a fact a competitor could not copy: a number, a name, a place.',
    };
  }
  if (missingFull) {
    return {
      id: 'band-break',
      role: 'Full-width band',
      pattern: 'media-band',
      summary: 'A full-width image or feature so the page is not a stack of the same block.',
    };
  }
  const next: SectionPattern = pattern === 'statement' ? 'list' : 'statement';
  return {
    id: 'rhythm-break',
    role: 'Change of structure',
    pattern: next,
    summary: 'A different skeleton from the two sections above it.',
  };
}

export function enforceSectionVariety(sections: PlannedSection[]): PlannedSection[] {
  const next = sections.map((section) => ({ ...section }));
  const hasFull = () => next.some((section) => FULL_BLEED.has(section.pattern));
  const hasProof = () => next.some((section) => section.pattern === 'data-proof');
  if (!hasProof()) {
    next.splice(Math.min(2, next.length), 0, replacement('list', false, true));
  }
  if (!hasFull()) {
    next.splice(Math.min(3, next.length), 0, replacement('list', true, false));
  }
  for (let index = 2; index < next.length; index += 1) {
    if (next[index].pattern === next[index - 1].pattern && next[index].pattern === next[index - 2].pattern) {
      const swap = replacement(next[index].pattern, !hasFull(), !hasProof());
      swap.id = `${swap.id}-${index}`;
      next[index] = swap;
    }
  }
  return next;
}

export function planSections(input: { layout?: string | null; brief?: string | null; industry?: string | null }): SectionPlan {
  const source = `${input.industry ?? ''} ${input.brief ?? ''}`.trim();
  const industry = matchIndustry(source || 'general');
  const layout = (input.layout ?? 'editorial') as LayoutId;
  const conventions = getDomainConventions(source || industry.label);
  const hero = chooseHero({ industryId: industry.id, brief: source, layout });
  const sections = enforceSectionVariety(basePlan(layout, industry.id));
  if (sections[0]?.pattern === 'hero') {
    sections[0] = {
      ...sections[0],
      summary: hero.summary,
    };
  }
  for (const section of sections) {
    if (section.pattern === 'data-proof' && !/stat cards/i.test(section.summary)) {
      section.summary = `${section.summary} Put the figures on the open canvas, in a ruled list or one line, not in stat cards.`;
    }
  }
  if (conventions.sectionTypes[0] && sections[1]) {
    sections[1] = {
      ...sections[1],
      summary: `${sections[1].summary} Industry section to cover: ${conventions.sectionTypes[0]}.`,
    };
  }
  return {
    kind: 'section-plan',
    layout,
    canvas: 'open-canvas',
    boxBudget: 'Two visible cards. A form does not count. One featured block is the intended use. Everything else sits on the paper.',
    hero,
    industry: { id: industry.id, label: industry.label, fallback: industry.fallback },
    sections,
    rules: SECTION_RULES,
  };
}

export function sectionPlanHolds(plan: SectionPlan): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  const patterns = plan.sections.map((section) => section.pattern);
  for (let index = 2; index < patterns.length; index += 1) {
    if (patterns[index] === patterns[index - 1] && patterns[index] === patterns[index - 2]) {
      problems.push(`three ${patterns[index]} sections in a row`);
    }
  }
  if (!patterns.some((pattern) => FULL_BLEED.has(pattern))) problems.push('no full-width band');
  if (!patterns.includes('data-proof')) problems.push('no data or proof section');
  return { ok: problems.length === 0, problems };
}
