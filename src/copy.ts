export interface CopyHit {
  id:
    | 'buzzwords'
    | 'fake-testimonial'
    | 'em-dash'
    | 'filler-headline'
    | 'placeholder'
    | 'unbacked-claim'
    | 'reversal'
    | 'so-you-can'
    | 'flat-rhythm'
    | 'abstract-copy'
    | 'generic-headline';
  severity: 'high' | 'medium';
  message: string;
  fix: string;
  evidence: string;
}

const BUZZWORDS: { label: string; pattern: RegExp }[] = [
  { label: 'delve', pattern: /\bdelve\b/i },
  { label: 'elevate', pattern: /\belevate[ds]?\b/i },
  { label: 'unleash', pattern: /\bunleash(?:es|ed|ing)?\b/i },
  { label: 'seamlessly', pattern: /\bseamlessly\b/i },
  { label: 'game-changer', pattern: /\bgame[- ]changer\b/i },
  { label: 'revolutionize', pattern: /\brevolutionize[ds]?\b/i },
  { label: 'unlock the power', pattern: /\bunlock the power\b/i },
  { label: "in today's fast-paced world", pattern: /\bin today['’]s fast-paced world\b/i },
  { label: 'cutting-edge', pattern: /\bcutting[- ]edge\b/i },
  { label: 'supercharge', pattern: /\bsupercharge[ds]?\b/i },
  { label: 'transform your workflow', pattern: /\btransform your workflow\b/i },
];

const FILLERS: RegExp[] = [
  /welcome to the future/i,
  /\bthe future of innovation\b/i,
  /innovation starts here/i,
  /your journey (?:begins|starts)/i,
  /unlock your potential/i,
  /reimagine the way/i,
  /where innovation meets/i,
  /next[- ]generation solutions/i,
];

const GENERIC_HEADLINES: RegExp[] = [
  /^welcome to\b/i,
  /\bfuture of\b/i,
  /^your (?:partner|journey|success)\b/i,
  /^solutions for\b/i,
  /^we help (?:you|teams|businesses|companies)\b/i,
  /^built for (?:teams|modern|the|growth)\b/i,
  /^designed for (?:the|your|modern|teams)\b/i,
  /^made for (?:teams|founders|creators|modern)\b/i,
  /^a better way to\b/i,
  /^the smarter way\b/i,
  /^everything you need\b/i,
  /^one platform\b/i,
  /^quality you can trust\b/i,
  /^we care about\b/i,
  /^passion for\b/i,
  /^excellence in\b/i,
  /^redefining\b/i,
  /^empowering\b/i,
  /^trusted by teams\b/i,
  /^all[- ]in[- ]one\b/i,
  /^simple\.\s*powerful/i,
  /^introducing the future\b/i,
  /^the ultimate (?:solution|platform|experience)\b/i,
  /^innovation (?:starts|begins)\b/i,
  /^where .+ meets\b/i,
];

const FAKE_TESTIMONIAL =
  /\b[A-Z][a-z]+\s+[A-Z]\.\s*,?\s*(?:CEO|Founder|CTO|CMO|COO)\s+at\s+(?:TechCorp|Acme(?:\s+Corp)?|Globex|Initech|FooBar|NextGen(?:\s+Solutions)?)\b/;

const PLACEHOLDER_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: '555 phone number', pattern: /(?:\b555[-.\s]\d{3}[-.\s]\d{4}\b|\(\s*555\s*\)|\b555[-.\s]\d{4}\b)/ },
  { label: 'example.com', pattern: /\bexample\.(?:com|org|net)\b/i },
  { label: 'lorem ipsum', pattern: /\blorem ipsum\b|\bdolor sit amet\b/i },
  { label: 'bracket placeholder', pattern: /\[[^\]\n]{0,40}[A-Za-z][^\]\n]{0,40}\]/ },
];

const REVERSALS: RegExp[] = [
  /\b(?:isn['’]t|aren['’]t|is not|are not)\s+just\b/i,
  /\bnot just\b[^.\n]{0,70}\b(?:it['’]s|it is|they['’]re|they are|we['’]re|we are)\b/i,
  /\b(?:\w+\s+){0,6}\bis not\s+(?:just\s+)?(?:a|an|the|your|our)\s+\w+/i,
];

const SO_YOU_CAN = /\bwe\s+[a-z]+(?:\s+[a-z0-9'’]+){0,12}\s+so you can\s+[a-z]+/i;

const CONCRETE =
  /\b(?:table|bread|door|doors|street|seat|seats|price|hour|hours|mile|wood|steel|brick|room|kitchen|crew|roof|pipe|patient|menu|wine|coffee|bean|oven|address|phone|week|day|morning|project|job|site|truck|shop|store|floor|wall|window|garden|farm|boat|clinic|court|lease|acre|bedroom|class|gym|photo|film|print|page|api|server|invoice|tax|retainer|glass|bottle|booth|meal|course|check|butter|salt|dish|room|train|schedule|license|bar|city|county|neighborhood|material|cotton|wool|leather|size|shipping)\b/i;

const ABSTRACT =
  /\b(?:solutions?|platform|journey|experiences?|ecosystem|synergy|stakeholders?|leverage|empower\w*|innovative|seamless\w*|cutting[- ]edge|next[- ]gen\w*|world[- ]class|passionate|committed to excellence|excellence|unlock\w*|transform\w*|elevat\w*|supercharg\w*|revolution\w*|delve|landscape|robust|scalable|holistic|streamlin\w*|optimi[sz]\w*|tailored|bespoke|impactful|mission[- ]driven|outcomes?)\b/i;

const WEEKDAYS =
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)$/;

function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function sentenceLengths(block: string): number[] {
  return block
    .split(/[.!?]+/)
    .map((sentence) => sentence.trim().split(/\s+/).filter(Boolean).length)
    .filter((count) => count >= 4);
}

function stdev(values: number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function hasProperNoun(block: string): boolean {
  const sentences = block.split(/(?<=[.!?])\s+/);
  for (const sentence of sentences) {
    const words = sentence.split(/\s+/).filter(Boolean);
    for (let index = 1; index < words.length; index += 1) {
      const word = words[index].replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (word.length >= 3 && /^[A-Z][a-z]/.test(word) && !WEEKDAYS.test(word)) return true;
    }
  }
  return false;
}

function collectPlaceholders(text: string): string[] {
  const found: string[] = [];
  for (const item of PLACEHOLDER_PATTERNS) {
    const match = item.pattern.exec(text);
    if (match) found.push(`${item.label}: “${match[0]}”`);
  }
  return found;
}

function collectUnbacked(text: string): string[] {
  const found: string[] = [];
  const licensed = /\blicensed\s*(?:&|and)\s*insured\b/i.exec(text);
  const licenseNumber = /\b(?:licen[sc]e|lic\.?)\s*(?:no\.?|number|#)\s*[:#]?\s*[A-Z]{0,4}-?\d{3,}\b/i.test(text);
  if (licensed && !licenseNumber) found.push(`“${licensed[0]}” with no license number`);
  const established = /\bEst\.(?!\s*(?:in\s+)?(?:1[5-9]\d{2}|20\d{2}))/i.exec(text);
  if (established) found.push('“Est.” without a year');
  return found;
}

function collectReversals(text: string): string[] {
  const found: string[] = [];
  for (const pattern of REVERSALS) {
    const match = pattern.exec(text);
    if (match) found.push(match[0].replace(/\s+/g, ' ').trim());
  }
  return found;
}

function flatBlocks(text: string): string[] {
  const blocks = text.split(/\n+/).map((block) => block.trim()).filter(Boolean);
  const hits: string[] = [];
  for (const block of blocks) {
    const lengths = sentenceLengths(block);
    if (lengths.length < 5) continue;
    const range = Math.max(...lengths) - Math.min(...lengths);
    if (stdev(lengths) <= 1.25 && range <= 3) {
      hits.push(block.slice(0, 80));
    }
  }
  return hits;
}

function abstractBlocks(text: string): string[] {
  const blocks = text.split(/\n+/).map((block) => block.trim()).filter(Boolean);
  const hits: string[] = [];
  for (const block of blocks) {
    const words = block.split(/\s+/).filter(Boolean);
    if (words.length < 28) continue;
    if (/\d/.test(block) || hasProperNoun(block) || CONCRETE.test(block)) continue;
    if (ABSTRACT.test(block) || /\b(?:we|our|your)\b/i.test(block)) hits.push(block.slice(0, 80));
  }
  return hits;
}

export function auditCopy(text: string): CopyHit[] {
  const hits: CopyHit[] = [];
  const found = BUZZWORDS.filter((item) => item.pattern.test(text)).map((item) => item.label);
  if (found.length > 0) {
    hits.push({
      id: 'buzzwords',
      severity: found.length >= 2 ? 'high' : 'medium',
      message: `Copy uses AI filler: ${found.join(', ')}.`,
      fix: 'Replace each phrase with a concrete noun: a material, a place, a price, a time, or a limit.',
      evidence: found.join(', '),
    });
  }

  const testimonial = FAKE_TESTIMONIAL.exec(text);
  if (testimonial) {
    hits.push({
      id: 'fake-testimonial',
      severity: 'high',
      message: `Testimonial looks invented: “${testimonial[0]}”.`,
      fix: 'Use a real quote with a full name and a real company, or cut the testimonial.',
      evidence: testimonial[0],
    });
  }

  const emDashes = text.match(/\u2014/g)?.length ?? 0;
  const spacedDashes = text.match(/ -- /g)?.length ?? 0;
  const dashCount = emDashes + spacedDashes;
  if (dashCount >= 4) {
    hits.push({
      id: 'em-dash',
      severity: 'medium',
      message: `Copy uses ${dashCount} em dashes. That cadence reads as generated.`,
      fix: 'Break the sentence in two, or use a comma. One em dash in a long page is plenty.',
      evidence: `${dashCount} em dashes`,
    });
  }

  const headline = linesOf(text).find((line) => line.length < 90 && FILLERS.some((pattern) => pattern.test(line)));
  if (headline) {
    hits.push({
      id: 'filler-headline',
      severity: 'high',
      message: `Headline is empty filler: “${headline}”.`,
      fix: 'Say what the thing is. A specific noun beats a slogan that could ship on any other product.',
      evidence: headline,
    });
  }

  const placeholders = collectPlaceholders(text);
  if (placeholders.length > 0) {
    hits.push({
      id: 'placeholder',
      severity: 'high',
      message: `Copy still has placeholders: ${placeholders.join('; ')}.`,
      fix: 'Replace 555 numbers, example.com, lorem ipsum, and [bracket] tokens with real facts, or delete the line.',
      evidence: placeholders.join('; '),
    });
  }

  const unbacked = collectUnbacked(text);
  if (unbacked.length > 0) {
    hits.push({
      id: 'unbacked-claim',
      severity: 'high',
      message: `A claim has no fact behind it: ${unbacked.join('; ')}.`,
      fix: 'Put the license number next to “licensed and insured”, and the year next to “Est.”, or cut the claim.',
      evidence: unbacked.join('; '),
    });
  }

  const reversals = collectReversals(text);
  if (reversals.length > 0) {
    hits.push({
      id: 'reversal',
      severity: 'medium',
      message: `Copy uses an “isn’t just / not just / is not” reversal: “${reversals[0]}”.`,
      fix: 'Say the thing directly. “Twelve seats, one table” beats “this isn’t just dinner, it’s an experience”.',
      evidence: reversals.slice(0, 2).join(' | '),
    });
  }

  const soYouCan = SO_YOU_CAN.exec(text);
  if (soYouCan) {
    hits.push({
      id: 'so-you-can',
      severity: 'medium',
      message: `Copy uses the “We [verb] … so you can [verb]” template: “${soYouCan[0]}”.`,
      fix: 'Name the action and the constraint. Drop the second verb that only restates the benefit.',
      evidence: soYouCan[0],
    });
  }

  const flat = flatBlocks(text);
  if (flat.length > 0) {
    hits.push({
      id: 'flat-rhythm',
      severity: 'medium',
      message: 'Body sentences are almost the same length. The cadence reads as generated.',
      fix: 'Break one sentence short and let another carry a fact. Variance should be audible when you read it aloud.',
      evidence: flat[0],
    });
  }

  const abstract = abstractBlocks(text);
  if (abstract.length > 0) {
    hits.push({
      id: 'abstract-copy',
      severity: 'medium',
      message: 'A section has no concrete noun, proper name, place, or number.',
      fix: 'Put a name, a place, a price, a material, or a count in that section, or cut it.',
      evidence: abstract[0],
    });
  }

  const generic = linesOf(text).filter((line) => line.length <= 80 && GENERIC_HEADLINES.some((pattern) => pattern.test(line)));
  if (generic.length > 0) {
    hits.push({
      id: 'generic-headline',
      severity: 'high',
      message: `Headline could ship on a competitor without editing: “${generic[0]}”.`,
      fix: 'Name this specific thing. If the line still works after you swap in another company, rewrite it.',
      evidence: generic[0],
    });
  }

  return hits;
}
