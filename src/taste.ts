import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { matchIndustry } from './conventions.js';
import { FONT_PAIRS } from './fonts.js';

export const TASTE_ELEMENTS = [
  'hero',
  'typography',
  'color',
  'spacing',
  'navigation',
  'imagery',
  'pacing',
  'copy',
  'layout',
  'general',
] as const;

export type TasteElement = (typeof TASTE_ELEMENTS)[number];
export type TasteSentiment = 'like' | 'dislike';

export interface TasteRule {
  id: string;
  sentiment: TasteSentiment;
  element: TasteElement;
  proposedRule: string;
  reason: string;
  scope: string;
  sourceSite: string | null;
  weight: number;
  reinforcements: number;
  createdAt: string;
  lastConfirmedAt: string;
}

export interface TasteProfileFile {
  version: 1;
  rules: TasteRule[];
}

export interface TasteFeedbackInput {
  sentiment: TasteSentiment;
  element: TasteElement;
  proposedRule: string;
  reason: string;
  scope: string;
  sourceSite?: string | null;
  replaceRuleId?: string | null;
  dataDir?: string;
  now?: string;
}

export type TasteFeedbackResult =
  | {
      accepted: true;
      status: 'saved' | 'reinforced' | 'replaced';
      rule: TasteRule;
      ruleCount: number;
      replacedRuleId?: string;
    }
  | {
      accepted: false;
      status: 'rejected' | 'conflict';
      rejectionReason: string;
      ruleCount: number;
      conflictingRuleId?: string;
      conflictingRule?: TasteRule;
    };

export interface TasteQuery {
  dataDir?: string;
  industry?: string | null;
  scope?: string | null;
  element?: TasteElement | null;
  removeRuleId?: string | null;
}

export interface TasteProfileView {
  kind: 'taste-profile';
  rules: TasteRule[];
  ruleCount: number;
  removed: { id: string; removed: boolean } | null;
}

export interface TasteBias {
  layout?: 'editorial' | 'asymmetric-split' | 'dense-tool' | 'single-column-showcase' | 'directory-grid';
  typography?: 'editorial-serif' | 'swiss-grotesk' | 'technical-mono' | 'humanist-warm' | 'display-bold';
  colorTemperature?: 'warm' | 'cool' | 'neutral' | 'dark-studio' | 'high-contrast';
  density?: 'airy' | 'balanced' | 'compact';
  radius?: 'sharp' | 'subtle' | 'rounded';
  hueWords: string[];
  fontFamily: string | null;
  vetoColor: Array<NonNullable<TasteBias['colorTemperature']>>;
  vetoTypography: Array<NonNullable<TasteBias['typography']>>;
  vetoLayout: Array<NonNullable<TasteBias['layout']>>;
}

const FILE_NAME = 'taste-profile.json';
const HUE_WORDS = ['sandstone', 'rust', 'steel', 'forest', 'slate', 'copper', 'ocean', 'espresso', 'clay', 'olive', 'amber', 'wine'];

const DESIGN_TERM =
  /\b(type|font|serif|sans|grotesk|grotesque|condensed|headline|measure|column|align(?:ed|ment)?|left|center(?:ed)?|grid|spacing|margin|padding|radius|corner|color|palette|accent|paper|ink|contrast|image|photo|photograph|hero|nav|navigation|layout|section|cards?|density|airy|tight|weight|hairline|caption|crop|button|icon|full-bleed|full bleed|rule)\b/i;

const VAGUE_WHOLE =
  /^(?:it\s+)?(?:just\s+)?(?:looks|feels|seems)\s+(?:bad|good|nice|ugly|ok|okay|off|weird|great|fine|cool)\b[.!]?$/i;

const ONE_OFF = [
  /\b(?:change|replace|update|set|swap)\b[^.]{0,80}\b(?:phone|telephone|e-?mail|email address|street address)\b/i,
  /\b(?:phone|telephone)\s+number\b[^.]{0,40}\b(?:to|into)\b/i,
  /\b(?:change|replace|update|set)\b[^.]{0,40}\b(?:to|into)\s+\d{3}[-.\s]\d{3}/i,
  /\b(?:change|replace|update)\s+(?:this|the)\s+(?:sentence|paragraph|headline text|button label|company name|business name)\s+to\b/i,
  /\brename\b[^.]{0,40}\b(?:to|into)\b/i,
];

const POLES: [RegExp, RegExp][] = [
  [/\bwarm\b/, /\bcool\b|\bblue\b/],
  [/\bserif\b/, /\b(?:sans|grotesk|grotesque)\b/],
  [/\bleft[- ]align|\bleft aligned\b/, /\bcenter(?:ed)?\b/],
  [/\bdark (?:paper|background|studio)\b/, /\blight (?:paper|background)\b/],
  [/\bsharp\b|\bsquare corners?\b/, /\brounded\b|\bpill\b/],
  [/\bcondensed\b/, /\bscript\b/],
  [/\bairy\b/, /\bcompact\b|\bdense\b/],
];

const STOP = new Set([
  'a', 'an', 'the', 'and', 'or', 'to', 'of', 'for', 'with', 'on', 'in', 'do', 'be', 'is', 'it', 'this', 'that',
  'than', 'then', 'from', 'by', 'as', 'at', 'into', 'over', 'not', 'no', 'never', 'always', 'prefer', 'avoid',
  'use', 'using', 'keep', 'dont', 'instead', 'rather', 'just', 'very', 'really', 'page', 'site', 'its',
]);

function emptyBias(): TasteBias {
  return {
    hueWords: [],
    fontFamily: null,
    vetoColor: [],
    vetoTypography: [],
    vetoLayout: [],
  };
}

export function normalizeScope(scope: string): string {
  const text = scope.trim().toLowerCase();
  if (!text || text === 'global' || text === 'all') return 'global';
  const matched = matchIndustry(text);
  if (!matched.fallback) return matched.id;
  if (text === 'general') return 'general';
  return text.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'global';
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function tokens(text: string): Set<string> {
  const found = new Set<string>();
  for (const raw of text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/)) {
    const word = stem(raw);
    if (word.length > 2 && !STOP.has(word)) found.add(word);
  }
  return found;
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / (left.size + right.size - shared);
}

function polarityClash(left: string, right: string): boolean {
  return POLES.some(([a, b]) => (a.test(left) && b.test(right)) || (b.test(left) && a.test(right)));
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function rejectionReason(input: { proposedRule: string; reason: string }): string | null {
  const rule = input.proposedRule.trim();
  const reason = input.reason.trim();
  if (VAGUE_WHOLE.test(rule) || /^(?:good|bad|nice|ugly|meh|ok|okay|fine|great)\.?$/i.test(rule)) {
    return 'Too vague. Name a concrete design move, such as type, color, alignment, spacing, or imagery. "Looks good" is not a rule.';
  }
  if (wordCount(rule) < 4 || rule.length < 18) {
    return 'Too short to act on. Say what to do on the next page, not a one-word reaction.';
  }
  if (ONE_OFF.some((pattern) => pattern.test(rule))) {
    return 'This is a one-off content edit, not a reusable design rule. Change the phone number, name, or sentence in the page, and do not store it as taste.';
  }
  if (!DESIGN_TERM.test(rule)) {
    return 'Too vague. The rule has to name a design decision (type, color, layout, spacing, imagery, or navigation), not a general feeling.';
  }
  if (wordCount(reason) < 4 || VAGUE_WHOLE.test(reason)) {
    return 'Add a reason that says why this should stick. A feeling without a cause will not help the next page.';
  }
  return null;
}

function similar(left: TasteRule, right: { proposedRule: string; scope: string; element: TasteElement; sentiment: TasteSentiment }): boolean {
  if (left.scope !== right.scope || left.element !== right.element || left.sentiment !== right.sentiment) return false;
  return jaccard(tokens(left.proposedRule), tokens(right.proposedRule)) >= 0.55;
}

function contradicts(left: TasteRule, right: { proposedRule: string; scope: string; element: TasteElement; sentiment: TasteSentiment }): boolean {
  if (left.scope !== right.scope || left.element !== right.element) return false;
  const similarText = jaccard(tokens(left.proposedRule), tokens(right.proposedRule)) >= 0.45;
  if (left.sentiment !== right.sentiment && similarText) return true;
  if (left.sentiment === right.sentiment && polarityClash(left.proposedRule, right.proposedRule) && !similarText) return true;
  return false;
}

function createId(): string {
  return `taste_${randomBytes(4).toString('hex')}`;
}

async function readProfile(dataDir: string | undefined): Promise<TasteProfileFile> {
  if (!dataDir) return { version: 1, rules: [] };
  try {
    const raw = await readFile(path.join(dataDir, FILE_NAME), 'utf8');
    const parsed = JSON.parse(raw) as Partial<TasteProfileFile>;
    const rules = Array.isArray(parsed.rules) ? parsed.rules.filter(isTasteRule) : [];
    return { version: 1, rules };
  } catch {
    return { version: 1, rules: [] };
  }
}

async function writeProfile(dataDir: string, profile: TasteProfileFile): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const next = { version: 1 as const, rules: profile.rules.slice(-200) };
  await writeFile(path.join(dataDir, FILE_NAME), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
}

function isTasteRule(value: unknown): value is TasteRule {
  if (!value || typeof value !== 'object') return false;
  const rule = value as TasteRule;
  return (
    typeof rule.id === 'string' &&
    (rule.sentiment === 'like' || rule.sentiment === 'dislike') &&
    typeof rule.proposedRule === 'string' &&
    typeof rule.scope === 'string' &&
    typeof rule.element === 'string' &&
    TASTE_ELEMENTS.includes(rule.element as TasteElement)
  );
}

export async function recordTasteFeedback(input: TasteFeedbackInput): Promise<TasteFeedbackResult> {
  const proposedRule = input.proposedRule.trim();
  const reason = input.reason.trim();
  const scope = normalizeScope(input.scope);
  const element = input.element;
  const profile = await readProfile(input.dataDir);
  const rejected = rejectionReason({ proposedRule, reason });
  if (!TASTE_ELEMENTS.includes(element)) {
    return {
      accepted: false,
      status: 'rejected',
      rejectionReason: `Unknown element "${element}". Use one of: ${TASTE_ELEMENTS.join(', ')}.`,
      ruleCount: profile.rules.length,
    };
  }
  if (rejected) {
    return { accepted: false, status: 'rejected', rejectionReason: rejected, ruleCount: profile.rules.length };
  }
  if (!input.dataDir) {
    return {
      accepted: false,
      status: 'rejected',
      rejectionReason: 'DATA_DIR is not configured, so the rule was not saved.',
      ruleCount: 0,
    };
  }

  const draft = { proposedRule, scope, element, sentiment: input.sentiment };
  const duplicate = profile.rules.find((rule) => similar(rule, draft));
  const now = input.now ?? new Date().toISOString();
  if (duplicate) {
    duplicate.weight += 1;
    duplicate.reinforcements += 1;
    duplicate.lastConfirmedAt = now;
    if (!duplicate.sourceSite && input.sourceSite?.trim()) duplicate.sourceSite = input.sourceSite.trim();
    await writeProfile(input.dataDir, profile);
    return { accepted: true, status: 'reinforced', rule: duplicate, ruleCount: profile.rules.length };
  }

  const conflict = profile.rules.find((rule) => contradicts(rule, draft));
  if (conflict) {
    if (input.replaceRuleId && input.replaceRuleId === conflict.id) {
      const saved = makeRule(input, scope, now);
      profile.rules = profile.rules.filter((rule) => rule.id !== conflict.id);
      profile.rules.push(saved);
      await writeProfile(input.dataDir, profile);
      return {
        accepted: true,
        status: 'replaced',
        rule: saved,
        ruleCount: profile.rules.length,
        replacedRuleId: conflict.id,
      };
    }
    return {
      accepted: false,
      status: 'conflict',
      rejectionReason: `This contradicts saved rule ${conflict.id}. Pass replaceRuleId: "${conflict.id}" to replace it, or rewrite the rule so both can stand.`,
      conflictingRuleId: conflict.id,
      conflictingRule: conflict,
      ruleCount: profile.rules.length,
    };
  }

  const saved = makeRule(input, scope, now);
  profile.rules.push(saved);
  await writeProfile(input.dataDir, profile);
  return { accepted: true, status: 'saved', rule: saved, ruleCount: profile.rules.length };
}

function makeRule(input: TasteFeedbackInput, scope: string, now: string): TasteRule {
  return {
    id: createId(),
    sentiment: input.sentiment,
    element: input.element,
    proposedRule: input.proposedRule.trim(),
    reason: input.reason.trim(),
    scope,
    sourceSite: input.sourceSite?.trim() || null,
    weight: 1,
    reinforcements: 0,
    createdAt: now,
    lastConfirmedAt: now,
  };
}

export function sortTasteRules(rules: TasteRule[]): TasteRule[] {
  return [...rules].sort((a, b) => {
    if (a.weight !== b.weight) return b.weight - a.weight;
    return b.lastConfirmedAt.localeCompare(a.lastConfirmedAt);
  });
}

export async function getTasteProfile(query: TasteQuery = {}): Promise<TasteProfileView> {
  const profile = await readProfile(query.dataDir);
  let removed: TasteProfileView['removed'] = null;
  if (query.removeRuleId) {
    const before = profile.rules.length;
    profile.rules = profile.rules.filter((rule) => rule.id !== query.removeRuleId);
    removed = { id: query.removeRuleId, removed: profile.rules.length < before };
    if (removed.removed && query.dataDir) await writeProfile(query.dataDir, profile);
  }
  let rules = profile.rules;
  if (query.scope?.trim()) {
    const scope = normalizeScope(query.scope);
    rules = rules.filter((rule) => rule.scope === scope);
  } else if (query.industry?.trim()) {
    const industry = normalizeScope(query.industry);
    rules = rules.filter((rule) => rule.scope === 'global' || rule.scope === industry);
  }
  if (query.element) rules = rules.filter((rule) => rule.element === query.element);
  return {
    kind: 'taste-profile',
    rules: sortTasteRules(rules),
    ruleCount: profile.rules.length,
    removed,
  };
}

export async function activeTasteRules(dataDir: string | undefined, brief: string | null): Promise<TasteRule[]> {
  const profile = await readProfile(dataDir);
  const industry = brief?.trim() ? normalizeScope(brief) : null;
  const active = profile.rules.filter((rule) => rule.scope === 'global' || (industry !== null && industry !== 'global' && rule.scope === industry));
  return sortTasteRules(active);
}

function negated(text: string, pattern: RegExp): boolean {
  return new RegExp(`\\b(?:not|no|never|avoid|without|instead of|rather than|don'?t)\\b(?:\\s+\\w+){0,5}\\s+(?:${pattern.source})`, 'i').test(text);
}

function affirmed(text: string, pattern: RegExp): boolean {
  return pattern.test(text) && !negated(text, pattern);
}

export function interpretTaste(rules: TasteRule[]): TasteBias {
  const bias = emptyBias();
  const ordered = [...rules].sort((a, b) => {
    const scope = Number(b.scope !== 'global') - Number(a.scope !== 'global');
    if (scope !== 0) return scope;
    if (a.weight !== b.weight) return b.weight - a.weight;
    return b.lastConfirmedAt.localeCompare(a.lastConfirmedAt);
  });
  for (const rule of ordered) {
    const text = rule.proposedRule;
    if (rule.sentiment === 'dislike') {
      if (affirmed(text, /\bcool\b|\bblue\b/)) bias.vetoColor.push('cool');
      if (affirmed(text, /\bdark (?:paper|background|studio)\b/)) bias.vetoColor.push('dark-studio');
      if (affirmed(text, /\bserif\b/)) bias.vetoTypography.push('editorial-serif');
      if (affirmed(text, /\bcondensed\b|\bdisplay face\b/)) bias.vetoTypography.push('display-bold');
      if (affirmed(text, /\bcenter(?:ed)?\b/)) bias.vetoLayout.push('single-column-showcase');
      continue;
    }
    if (!bias.colorTemperature && affirmed(text, /\b(warm|clay|rust|terracotta|espresso|ochre)\b/)) bias.colorTemperature = 'warm';
    else if (!bias.colorTemperature && affirmed(text, /\b(cool|steel|navy|slate)\b/)) bias.colorTemperature = 'cool';
    else if (!bias.colorTemperature && affirmed(text, /\bdark (?:paper|background|studio)\b|\bnight\b/)) bias.colorTemperature = 'dark-studio';
    else if (!bias.colorTemperature && affirmed(text, /\bhigh contrast\b|\bblack and white\b/)) bias.colorTemperature = 'high-contrast';

    if (!bias.typography && affirmed(text, /\b(grotesque|swiss|one family|single family)\b/)) bias.typography = 'swiss-grotesk';
    else if (!bias.typography && affirmed(text, /\b(mono|plex|jetbrains)\b/)) bias.typography = 'technical-mono';
    else if (!bias.typography && affirmed(text, /\b(condensed|oswald|barlow)\b/)) bias.typography = 'display-bold';
    else if (!bias.typography && affirmed(text, /\bserif\b/)) bias.typography = 'editorial-serif';

    if (!bias.layout && affirmed(text, /\b(left[- ]align|asymmetric|two axes|label column)\b/)) bias.layout = 'asymmetric-split';
    else if (!bias.layout && affirmed(text, /\b(directory|rows, not cards|index of rows)\b/)) bias.layout = 'directory-grid';
    else if (!bias.layout && affirmed(text, /\b(single column|one column|showcase)\b/)) bias.layout = 'single-column-showcase';
    else if (!bias.layout && affirmed(text, /\b(dense tool|compact ui)\b/)) bias.layout = 'dense-tool';
    else if (!bias.layout && affirmed(text, /\b(editorial|magazine column|66ch)\b/)) bias.layout = 'editorial';

    if (!bias.density && affirmed(text, /\b(airy|generous space|lots of paper)\b/)) bias.density = 'airy';
    else if (!bias.density && affirmed(text, /\b(tight spacing|compact rhythm|dense rhythm)\b/)) bias.density = 'compact';
    if (!bias.radius && affirmed(text, /\b(sharp corners?|square corners?|no radius)\b/)) bias.radius = 'sharp';
    else if (!bias.radius && affirmed(text, /\brounded corners?\b/)) bias.radius = 'subtle';

    for (const word of HUE_WORDS) {
      if (affirmed(text, new RegExp(`\\b${word}\\b`, 'i')) && !bias.hueWords.includes(word)) bias.hueWords.push(word);
    }
    if (!bias.fontFamily && (rule.element === 'typography' || rule.element === 'general')) {
      const lower = text.toLowerCase();
      const named = FONT_PAIRS.find((pair) => lower.includes(pair.display.toLowerCase()) || (pair.mono ? lower.includes(pair.mono.toLowerCase()) : false));
      if (named) bias.fontFamily = named.display;
    }
  }
  return bias;
}

export function tasteCheckLines(rules: TasteRule[]): { id: string; scope: string; element: TasteElement; sentiment: TasteSentiment; rule: string; weight: number; verify: string }[] {
  return sortTasteRules(rules).map((rule) => ({
    id: rule.id,
    scope: rule.scope,
    element: rule.element,
    sentiment: rule.sentiment,
    rule: rule.proposedRule,
    weight: rule.weight,
    verify:
      rule.sentiment === 'like'
        ? `Optional motif, not a requirement. Use it only when it fits this client, and do not repeat it on every page: ${rule.proposedRule}`
        : `Confirm the page does not do this: ${rule.proposedRule}`,
  }));
}
