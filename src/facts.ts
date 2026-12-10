import { matchIndustry } from './conventions.js';

export interface FactItem {
  id: string;
  label: string;
  detail: string;
  required: boolean;
}

interface FactDef extends FactItem {
  signal: RegExp;
}

const SHARED_REQUIRED: FactDef[] = [
  {
    id: 'business-name',
    label: 'Business name',
    detail: 'The name on the door or the product, not a placeholder like “[Company Name]”.',
    required: true,
    signal: /\b(?:called|named)\s+[A-Z][A-Za-z0-9&'’.-]{1,40}\b|[A-Z][A-Za-z0-9&'’.-]{2,}(?:\s+[A-Z][A-Za-z0-9&'’.-]+){1,3}/,
  },
  {
    id: 'place',
    label: 'Place',
    detail: 'A city, neighborhood, or service area a stranger could find.',
    required: true,
    signal: /\b(?:in|near|based in|serving|from)\s+[A-Z][a-z]+|\b[A-Z][a-z]+,\s*[A-Z]{2}\b|\b(?:street|st\.|avenue|ave\.|road|rd\.|boulevard|blvd\.|county)\b/i,
  },
  {
    id: 'contact',
    label: 'Real contact',
    detail: 'A phone number, email, or street address that rings a real person. Not 555 and not example.com.',
    required: true,
    signal: /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{1,5}\s+[A-Z][a-z]+\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd)\b/,
  },
];

const SHARED_RECOMMENDED: FactDef[] = [
  {
    id: 'proof-number',
    label: 'One hard number',
    detail: 'A price, a year, a capacity, a duration, or a count. A page with no number is usually guessing.',
    required: false,
    signal: /\b(?:19|20)\d{2}\b|[$£€]\s?\d|\b\d+\s*(?:years|seats|people|sq|miles|km|hours|days)\b/i,
  },
];

const INDUSTRY_FACTS: Record<string, FactDef[]> = {
  construction: [
    {
      id: 'license',
      label: 'License number',
      detail: 'The contractor license, written out. Do not say “licensed and insured” without it.',
      required: true,
      signal: /\b(?:licen[sc]e|lic\.?)\s*(?:no\.?|number|#)?\s*[:#]?\s*[A-Z]{0,4}-?\d{3,}\b|\b#\s?[A-Z]{0,4}-?\d{4,}\b/i,
    },
    {
      id: 'years',
      label: 'Years operating',
      detail: 'A start year or a count of years. “Est.” needs the year beside it.',
      required: true,
      signal: /\b(?:est\.?|established|founded|since)\s*(?:in\s+)?(?:1[5-9]\d{2}|20\d{2})\b|\b\d{1,3}\s+years\b/i,
    },
    {
      id: 'service-area',
      label: 'Service area',
      detail: 'The cities or counties you actually drive to.',
      required: true,
      signal: /\b(?:serving|service area|based in|we work in|counties|metro)\b/i,
    },
    {
      id: 'projects',
      label: 'Three named projects',
      detail: 'Three jobs with a place and a scope (reroof, addition, panel upgrade), not “various residential projects”.',
      required: true,
      signal: /\b(\d+\s+)?(?:projects|jobs)\b|\b(?:reroof|addition|remodel|panel|kitchen|bath)\b.*\b(?:in|at)\b/i,
    },
    {
      id: 'crew',
      label: 'Owner or crew names',
      detail: 'Who shows up. A first and last name beats “our team”.',
      required: false,
      signal: /\b(?:owner|foreman|crew lead|founded by)\s+[A-Z][a-z]+\b/,
    },
    {
      id: 'photos',
      label: 'Photos of real jobs',
      detail: 'Pictures of finished work with the city in the caption. Not a stock hard hat.',
      required: false,
      signal: /\b(?:photo|photograph|picture)s?\b/i,
    },
  ],
  'b2b-consulting': [
    {
      id: 'principal',
      label: 'Named principal',
      detail: 'The person who does the work, with a full name.',
      required: true,
      signal: /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/,
    },
    {
      id: 'engagement',
      label: 'A real engagement',
      detail: 'Industry, problem, and a result with a number. No “helped a leading brand”.',
      required: true,
      signal: /\b(?:engagement|client|retainer)\b/i,
    },
    {
      id: 'offer',
      label: 'What the engagement is',
      detail: 'Duration, deliverable, or a starting price.',
      required: true,
      signal: /\b(?:weeks|months|retainer|workshop|audit)\b|[$£€]\s?\d/i,
    },
  ],
  saas: [
    {
      id: 'price',
      label: 'Price or plan limit',
      detail: 'A number: monthly price, seat cap, or free-tier limit.',
      required: true,
      signal: /[$£€]\s?\d|\b\d+\s*(?:seat|user|request|gb)s?\b/i,
    },
    {
      id: 'platform',
      label: 'Where it runs',
      detail: 'Web, iOS, a CLI, an API. Name the actual surface.',
      required: true,
      signal: /\b(?:ios|android|web|api|cli|macos|windows|linux|browser)\b/i,
    },
    {
      id: 'does-not',
      label: 'A limit',
      detail: 'Something the product does not do. Specific products have edges.',
      required: false,
      signal: /\b(?:does not|doesn't|won't|only|except|limit)\b/i,
    },
  ],
  hospitality: [
    {
      id: 'hours',
      label: 'Hours',
      detail: 'Days and a clock time. “Open daily” is weaker than “Thursday to Saturday, 6:30pm”.',
      required: true,
      signal: /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    },
    {
      id: 'offer',
      label: 'What is served or rented',
      detail: 'A dish, a room type, a price, or a seat count.',
      required: true,
      signal: /[$£€]\s?\d|\b(?:menu|tasting|room|suite|seats?)\b/i,
    },
    {
      id: 'address',
      label: 'Street address',
      detail: 'The street, not only the city.',
      required: true,
      signal: /\b\d{1,5}\s+[A-Za-z0-9.'’ -]+\b/,
    },
  ],
  healthcare: [
    {
      id: 'clinician',
      label: 'Clinician name and credential',
      detail: 'Who the patient sees. Credential only if it is real.',
      required: true,
      signal: /\b(?:dr\.?|md|do|dds|dmd|np|pa|lcsw|pt)\b/i,
    },
    {
      id: 'hours',
      label: 'Hours and location',
      detail: 'Where the door is and when it is open.',
      required: true,
      signal: /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b(?:street|avenue|suite)\b/i,
    },
    {
      id: 'who',
      label: 'Who is seen',
      detail: 'Ages, conditions, or the kind of visit. Not “comprehensive care”.',
      required: true,
      signal: /\b(?:patients|adults|children|teeth|therapy|visit)\b/i,
    },
  ],
  ecommerce: [
    {
      id: 'price',
      label: 'Price',
      detail: 'The number on the product. A range is fine if it is real.',
      required: true,
      signal: /[$£€]\s?\d/,
    },
    {
      id: 'material',
      label: 'Material or spec',
      detail: 'What it is made of, the size, or the weight.',
      required: true,
      signal: /\b(?:cotton|wool|steel|wood|ceramic|leather|oz|ml|cm|mm|inch|size)\b/i,
    },
    {
      id: 'shipping',
      label: 'Shipping facts',
      detail: 'Where it ships from and a delivery window.',
      required: false,
      signal: /\b(?:ships|shipping|delivery|returns)\b/i,
    },
  ],
  'real-estate': [
    {
      id: 'license',
      label: 'Brokerage and license',
      detail: 'Brokerage name and the agent’s license number.',
      required: true,
      signal: /\b(?:licen[sc]e|lic\.?)\s*(?:no\.?|number|#)?\s*[:#]?\s*[A-Z0-9-]{4,}\b/i,
    },
    {
      id: 'territory',
      label: 'Territory',
      detail: 'Neighborhoods or a city, not “your dream location”.',
      required: true,
      signal: /\b(?:neighborhood|listing|county|market)\b/i,
    },
    {
      id: 'numbers',
      label: 'A price or a sold example',
      detail: 'A list price, a sold price, or beds and baths on a real property.',
      required: true,
      signal: /[$£€]\s?\d|\b\d+\s*(?:bed|bath|acre)s?\b/i,
    },
  ],
  'legal-finance': [
    {
      id: 'license',
      label: 'License or bar number',
      detail: 'Bar number, CPA number, or the equivalent in that jurisdiction.',
      required: true,
      signal: /\b(?:bar|licen[sc]e|cpa|crd)\s*(?:no\.?|number|#)?\s*[:#]?\s*[A-Z0-9-]{3,}\b/i,
    },
    {
      id: 'jurisdiction',
      label: 'Jurisdiction',
      detail: 'The state or country where they can actually practice.',
      required: true,
      signal: /\b(?:licensed in|admitted in|jurisdiction|state of)\b/i,
    },
    {
      id: 'matters',
      label: 'Matters handled',
      detail: 'Two or three specific kinds of work, not “all your legal needs”.',
      required: true,
      signal: /\b(?:estate|tax|injury|contract|divorce|immigration|audit|bookkeeping)\b/i,
    },
  ],
  fitness: [
    {
      id: 'schedule',
      label: 'Schedule',
      detail: 'Days and times of classes or open gym.',
      required: true,
      signal: /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
    },
    {
      id: 'price',
      label: 'Price',
      detail: 'Drop-in or membership price.',
      required: true,
      signal: /[$£€]\s?\d/,
    },
    {
      id: 'coach',
      label: 'Coach name',
      detail: 'Who teaches. A certification only if you can name the issuer.',
      required: false,
      signal: /\b(?:coach|trainer)\s+[A-Z][a-z]+\b/,
    },
  ],
  'creative-studio': [
    {
      id: 'projects',
      label: 'Named projects',
      detail: 'Three pieces of work: client or title, year, and your role.',
      required: true,
      signal: /\b(?:19|20)\d{2}\b/,
    },
    {
      id: 'role',
      label: 'What you actually do',
      detail: 'Identity, photography, architecture, and so on. “Creative solutions” is not a service.',
      required: true,
      signal: /\b(?:identity|photograph|architect|illustration|editorial|website|brand)\b/i,
    },
    {
      id: 'contact',
      label: 'Studio contact',
      detail: 'An email that is not a role address at example.com, or a city plus a name.',
      required: true,
      signal: /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/,
    },
  ],
};

function present(fact: FactDef, brief: string): boolean {
  fact.signal.lastIndex = 0;
  return fact.signal.test(brief);
}

export interface BriefFacts {
  kind: 'brief-facts';
  input: string;
  industry: { id: string; label: string; fallback: boolean; matchedOn: string | null };
  required: FactItem[];
  recommended: FactItem[];
  note: string;
}

function factsFor(industryId: string): { required: FactDef[]; recommended: FactDef[] } {
  const specific = INDUSTRY_FACTS[industryId] ?? [];
  const required = [...SHARED_REQUIRED, ...specific.filter((fact) => fact.required)];
  const recommended = [...SHARED_RECOMMENDED, ...specific.filter((fact) => !fact.required)];
  const seen = new Set<string>();
  const unique = (items: FactDef[]) =>
    items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  return { required: unique(required), recommended: unique(recommended) };
}

function publish(fact: FactDef): FactItem {
  return { id: fact.id, label: fact.label, detail: fact.detail, required: fact.required };
}

export function collectBrief(input: string): BriefFacts {
  const text = input.trim();
  const industry = matchIndustry(text);
  const facts = factsFor(industry.id);
  const note = industry.fallback
    ? 'No specific industry pack matched. Collect the general facts, and do not invent proof to fill the page.'
    : `Collect these before writing. If a required fact is missing, ask for it or leave the claim out. Do not fabricate a ${industry.label.toLowerCase()} credential, project, or quote.`;
  return {
    kind: 'brief-facts',
    input: text,
    industry,
    required: facts.required.map(publish),
    recommended: facts.recommended.map(publish),
    note,
  };
}

export function missingFacts(brief: string | null): {
  industry: { id: string; label: string; fallback: boolean; matchedOn: string | null };
  items: FactItem[];
} {
  const text = brief?.trim() ?? '';
  const industry = matchIndustry(text);
  const facts = factsFor(industry.id);
  const items = [...facts.required, ...facts.recommended].filter((fact) => !text || !present(fact, text)).map(publish);
  return { industry, items };
}
