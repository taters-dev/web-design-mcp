export interface CopyHit {
  id: 'buzzwords' | 'fake-testimonial' | 'em-dash' | 'filler-headline';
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

const FAKE_TESTIMONIAL =
  /\b[A-Z][a-z]+\s+[A-Z]\.\s*,?\s*(?:CEO|Founder|CTO|CMO|COO)\s+at\s+(?:TechCorp|Acme(?:\s+Corp)?|Globex|Initech|FooBar|NextGen(?:\s+Solutions)?)\b/;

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

  const headline = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0 && line.length < 90 && FILLERS.some((pattern) => pattern.test(line)));
  if (headline) {
    hits.push({
      id: 'filler-headline',
      severity: 'high',
      message: `Headline is empty filler: “${headline}”.`,
      fix: 'Say what the thing is. A specific noun beats a slogan that could ship on any other product.',
      evidence: headline,
    });
  }

  return hits;
}
