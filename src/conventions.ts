export interface DomainConventions {
  kind: 'domain-conventions';
  id: string;
  label: string;
  fallback: boolean;
  matchedOn: string | null;
  visualVocabulary: string[];
  sectionTypes: string[];
  proof: string[];
  media: string[];
  typographyCue: string;
  paletteCue: string;
}

interface Pack {
  id: string;
  label: string;
  aliases: RegExp[];
  visualVocabulary: string[];
  sectionTypes: string[];
  proof: string[];
  media: string[];
  typographyCue: string;
  paletteCue: string;
}

const PACKS: Pack[] = [
  {
    id: 'construction',
    label: 'Construction and trades',
    aliases: [/construction/, /contractor/, /roof/, /plumb/, /electric/, /hvac/, /remodel/, /builder/, /\btrades?\b/, /mason/, /concrete/, /excav/, /welding/, /carpenter/],
    visualVocabulary: [
      'Job-site photographs with real addresses, not stock hard hats.',
      'A single material color: rust, clay, timber, or galvanized steel. Flat, not a gradient.',
      'Hairline rules and a spec table. The page should feel like a bid, not a startup.',
      'Open canvas. Project facts sit in a ruled list. A full-bleed photo of a real building is allowed when the frame earns it. Do not put each job in a bordered card.',
      'Condensed display type for the company name. Body text in a plain grotesque.',
    ],
    sectionTypes: ['Service area and license', 'Named projects', 'How a job starts', 'Crew and contact'],
    proof: [
      'License number, written out.',
      'Years on the tools, with a start year.',
      'Three jobs: city, scope, and year.',
      'Insurance named only if a policy or license number sits next to it.',
    ],
    media: [
      'Before/after of a real job, with the city in the caption.',
      'A detail photo of the material (flashing, joinery, concrete finish), not a handshake.',
      'Skip drone shots of anonymous suburbs and yellow-hat stock.',
    ],
    typographyCue: 'Barlow Condensed, Oswald, Space Grotesk, or Big Shoulders Display for the name. Work Sans or Source Sans 3 for the specs.',
    paletteCue: 'Warm paper, near-black ink, one rust, copper, or forest accent. No safety-vest neon and no cyan glow.',
  },
  {
    id: 'b2b-consulting',
    label: 'B2B consulting',
    aliases: [/consult/, /advisory/, /professional services/, /\bb2b\b/, /strategy firm/],
    visualVocabulary: [
      'A long reading column. The offer is a paragraph, not three icon cards.',
      'One ruled list of engagements. Client names only when they are real and allowed.',
      'Paper and ink. The accent marks the single “talk to us” link.',
    ],
    sectionTypes: ['Who it is for', 'Engagements', 'How the work runs', 'A named principal'],
    proof: [
      'A named person who does the work, with a real role.',
      'One or two engagements: industry, problem, and what changed, with a number.',
      'A price range or a minimum engagement. “Contact us for pricing” is a dodge if nothing else is specific.',
    ],
    media: [
      'A portrait of the actual people, in the actual office or on site.',
      'No abstract 3D blobs, no handshake crops, no fake dashboard screenshots.',
    ],
    typographyCue: 'A text serif or a single grotesque. Spectral, Fraunces, or Schibsted Grotesk. Not Inter.',
    paletteCue: 'Neutral or warm paper, ink, one dark accent. Navy is fine. Purple-to-cyan is not.',
  },
  {
    id: 'saas',
    label: 'Software product',
    aliases: [/\bsaas\b/, /software/, /\bapp\b/, /\bios\b/, /dashboard/, /developer/, /\bapi\b/, /startup/, /platform/],
    visualVocabulary: [
      'Product UI shown as a flat screenshot with a caption, not a floating laptop mock.',
      'A short spec list: what it does, what it does not, the price.',
      'Mono used for labels and keys only.',
    ],
    sectionTypes: ['What it is', 'One workflow', 'Price', 'Limits and requirements'],
    proof: [
      'A price, a limit, or a concrete integration.',
      'A version, a platform, or a customer count you can stand behind.',
      'No invented “Sarah J., CEO at TechCorp” quote.',
    ],
    media: [
      'A real screen, cropped to the feature you are describing.',
      'No purple mesh gradient behind the window.',
    ],
    typographyCue: 'IBM Plex, Plus Jakarta Sans with JetBrains Mono for labels, or Red Hat.',
    paletteCue: 'Cool or dark-studio. One accent that clears 4.5:1. Not a purple, indigo, cyan, or pink gradient.',
  },
  {
    id: 'hospitality',
    label: 'Hospitality',
    aliases: [/restaurant/, /hotel/, /\bcafe\b/, /\bcafé\b/, /coffee/, /roaster/, /\binn\b/, /supper/, /bakery/, /\bbar\b/, /wine/, /\bbistro\b/, /kitchen/],
    visualVocabulary: [
      'The address and the hours above the fold, with one way to reserve or visit.',
      'A menu or a short list of what is actually served. Prices if you have them.',
      'Editorial column, hairline rules, no card grid of dishes with emoji.',
      'The hero is the name and one fact, or one photograph of the room when it earns the frame. Do not box every dish or float a corner tag on the photo.',
    ],
    sectionTypes: ['The room', 'What you eat or stay for', 'Hours and price', 'How to book'],
    proof: [
      'Street address.',
      'Days and a clock time.',
      'A price, a seat count, or a length of stay.',
    ],
    media: [
      'The room, the plate, or the room key. Shot there, not from a stock kitchen.',
      'Caption the dish or the room. No “delicious moments” overlay.',
    ],
    typographyCue: 'Fraunces, Newsreader, Lora, or Crimson Pro with a plain sans for the details.',
    paletteCue: 'Warm paper, brown or oxblood ink, one clay or espresso accent.',
  },
  {
    id: 'healthcare',
    label: 'Healthcare',
    aliases: [/clinic/, /dental/, /dentist/, /medical/, /therapy/, /\bhealth\b/, /physician/, /patient/, /\bvet\b/, /veterinary/],
    visualVocabulary: [
      'Calm paper, a clear H1 that says what the practice treats, one action to call or book.',
      'A facts list: who is seen, where, hours, insurance or cash, what to bring.',
      'No stock smile collages and no teal-and-white template with a caduceus.',
    ],
    sectionTypes: ['Who is seen', 'The visit', 'Practical facts', 'The clinician'],
    proof: [
      'Clinician names and credentials.',
      'Address, hours, and a real phone number.',
      'License or NPI only if you are publishing the real one.',
    ],
    media: [
      'The actual waiting room or the actual person, with permission.',
      'No stethoscope flat-lays from a stock site.',
    ],
    typographyCue: 'A single humanist or grotesque: Familjen Grotesk or Source Sans. Serif is fine for a small practice that wants a quieter page.',
    paletteCue: 'Cool or neutral paper, deep ink, one muted green or navy accent. Not clinical cyan glow.',
  },
  {
    id: 'ecommerce',
    label: 'Shop',
    aliases: [/ecommerce/, /e-commerce/, /\bshop\b/, /\bstore\b/, /\bretail\b/, /\bdtc\b/, /product brand/, /merchandise/],
    visualVocabulary: [
      'The object, large, with the price and what it is made of.',
      'One column of product facts. Variants as a list, not a rainbow of pills.',
      'Shipping, returns, and where it ships from, in plain sentences.',
    ],
    sectionTypes: ['The product', 'Materials and size', 'Price and shipping', 'Who makes it'],
    proof: [
      'Price.',
      'Material, size, or weight.',
      'Where it ships from and how long it takes.',
    ],
    media: [
      'The product on a real surface, in real light.',
      'A scale reference. No floating product on a purple gradient.',
    ],
    typographyCue: 'Outfit, Public Sans, or a serif name with a grotesque for the price.',
    paletteCue: 'Paper close to the product photo’s background so the cutout does not glow. One accent for the buy action.',
  },
  {
    id: 'real-estate',
    label: 'Real estate',
    aliases: [/real estate/, /realtor/, /realty/, /property/, /broker/, /\bhomes?\b/, /listing/],
    visualVocabulary: [
      'A listing or a territory, with place names. Not “your dream home awaits”.',
      'Facts in a definition list: beds, baths, price, lot, year.',
      'Map-like restraint: rules, columns, no gold serif on a mansion photo.',
    ],
    sectionTypes: ['The place', 'The facts', 'Recent sales or listings', 'How to reach the agent'],
    proof: [
      'Brokerage and license number.',
      'A real service area, named cities or neighborhoods.',
      'Prices or sold examples you can attribute.',
    ],
    media: [
      'The actual house or the actual street. Caption the neighborhood.',
      'No sunset drone of a house that is not the listing.',
    ],
    typographyCue: 'A sober grotesque or a book serif. Libre Franklin or Lora. Not a luxury script.',
    paletteCue: 'Neutral paper, ink, one dark green or brick accent. Not “real estate blue” buttons on every row.',
  },
  {
    id: 'legal-finance',
    label: 'Legal and finance',
    aliases: [/\blaw\b/, /attorney/, /legal/, /\bcpa\b/, /accountan/, /wealth/, /insurance/, /notary/, /financial/],
    visualVocabulary: [
      'A document, not a landing page. One column, a ruled list of matters, a named lawyer or advisor.',
      'The disclaimer is a real sentence about what this page is not, kept short.',
      'No scales-of-justice icon, no city-skyline banner.',
    ],
    sectionTypes: ['Matters handled', 'Who does the work', 'How to start', 'Facts and license'],
    proof: [
      'Bar number, CPA number, or equivalent, if you claim a license.',
      'Jurisdiction.',
      'A named person. “Our team of experts” is not a person.',
    ],
    media: [
      'A portrait in the office, or no photo. Skip the gavel.',
    ],
    typographyCue: 'Spectral, Fraunces, or a single grotesque. Conservative scale, 66ch measure.',
    paletteCue: 'High-contrast or neutral. Black ink, paper, one deep red or green rule. No gold gradient.',
  },
  {
    id: 'fitness',
    label: 'Fitness',
    aliases: [/fitness/, /\bgym\b/, /training/, /\byoga\b/, /coach/, /crossfit/, /pilates/, /athletic/],
    visualVocabulary: [
      'The schedule, the place, and the price. A class list beats a slogan.',
      'One photo of the actual room or the actual coach.',
      'Big type is allowed on the name. The body stays a normal grotesque.',
    ],
    sectionTypes: ['What you train', 'Schedule and price', 'The room', 'Coach'],
    proof: [
      'Address and a weekly schedule.',
      'Price of a class or a membership.',
      'Coach name. Certifications only if they are real.',
    ],
    media: [
      'The room with the lights you actually use. Not a shredded stock torso.',
    ],
    typographyCue: 'Big Shoulders Display, Oswald, or Archivo for the name. Work Sans or Public Sans for the schedule.',
    paletteCue: 'High-contrast paper and ink, one accent. Black, paper, a single red or ochre. Not neon purple.',
  },
  {
    id: 'creative-studio',
    label: 'Creative studio',
    aliases: [/creative studio/, /design studio/, /photographer/, /photography/, /\bstudio\b/, /portfolio/, /architect/, /illustration/, /gallery/],
    visualVocabulary: [
      'The work, large, with a one-line caption: client, year, what you did.',
      'Almost no chrome. A name, a short paragraph, an index of projects.',
      'Do not decorate the work with cards, shadows, and a gradient frame.',
      'Compose several frames as an unequal diptych or triptych when the work is a set. One full-bleed is for a single photograph that can hold the page.',
    ],
    sectionTypes: ['Selected work', 'One project in depth', 'Capabilities', 'Contact'],
    proof: [
      'Client or self-initiated, year, and your role.',
      'A city if the work is physical.',
    ],
    media: [
      'The work itself. Full-bleed is fine. Mockups inside mockups are not.',
    ],
    typographyCue: 'Syne, Cormorant Garamond, Archivo, or a single grotesque. Two families maximum.',
    paletteCue: 'Neutral or high-contrast so the pictures carry the color. One accent at most.',
  },
];

const GENERAL: Omit<Pack, 'aliases'> = {
  id: 'general',
  label: 'General',
  visualVocabulary: [
    'One column, one accent, two families at most.',
    'The first screen names the thing, the place or the price, and one action.',
    'Sections change structure. A page of identical cards reads as a template.',
    'Open canvas by default. One form or one featured block may be a box. Vary the hero: full-bleed when the photo earns it, otherwise asymmetric, multi-frame, or a typographic poster.',
  ],
  sectionTypes: ['What it is', 'Proof', 'The offer', 'Contact'],
  proof: [
    'A proper name.',
    'A place, a price, a date, or a limit.',
    'A real way to contact a real person.',
  ],
  media: [
    'Photographs of the actual thing. Captions with a concrete noun.',
    'No stock handshake, no abstract gradient hero.',
  ],
  typographyCue: 'Pick a pairing from the brief: serif for a physical craft, grotesque for a tool, condensed for a trade.',
  paletteCue: 'Generate a palette from a material word in the brief. Keep it off purple, cyan, and pink.',
};

export function matchIndustry(input: string): { id: string; label: string; fallback: boolean; matchedOn: string | null } {
  const text = input.toLowerCase();
  for (const pack of PACKS) {
    for (const alias of pack.aliases) {
      const match = alias.exec(text);
      if (match) {
        return { id: pack.id, label: pack.label, fallback: false, matchedOn: match[0] };
      }
    }
  }
  return { id: GENERAL.id, label: GENERAL.label, fallback: true, matchedOn: null };
}

export function getDomainConventions(industry: string): DomainConventions {
  const text = industry.trim();
  const matched = matchIndustry(text);
  const pack = PACKS.find((item) => item.id === matched.id) ?? GENERAL;
  return {
    kind: 'domain-conventions',
    id: pack.id,
    label: pack.label,
    fallback: matched.fallback,
    matchedOn: matched.matchedOn,
    visualVocabulary: pack.visualVocabulary,
    sectionTypes: pack.sectionTypes,
    proof: pack.proof,
    media: pack.media,
    typographyCue: pack.typographyCue,
    paletteCue: pack.paletteCue,
  };
}
