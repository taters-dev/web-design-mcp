import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio, deltaE, isSlopColor, oklchToHex, hexToOklch } from '../src/color.js';
import { auditCopy } from '../src/copy.js';
import { createDesignSystem } from '../src/design-system.js';
import { collectBrief, missingFacts } from '../src/facts.js';
import { FONT_PAIRS } from '../src/fonts.js';
import { guidelinesMarkdown } from '../src/guidelines.js';
import { getDomainConventions } from '../src/conventions.js';
import { buildFfmpegArgs } from '../src/media.js';
import { fitTextColor, generatePaletteCandidates, palettesTooClose } from '../src/palette.js';
import { principlesFor, principlesMarkdown } from '../src/principles.js';
import { enforceSectionVariety, planSections, sectionPlanHolds, type PlannedSection } from '../src/sections.js';
import { auditTarget, reportFromMetrics, repeatedStructure, type AuditReport } from '../src/audit.js';
import type { DomMetrics } from '../src/audit-dom.js';
import { closeBrowser } from '../src/browser.js';
import { getTasteProfile, recordTasteFeedback, tasteCheckLines, type TasteRule } from '../src/taste.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;

function check(condition: boolean, message: string): void {
  if (condition) {
    console.log(`ok  ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

async function tempDir(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), 'web-design-unit-'));
}

async function main(): Promise<void> {
  const red = oklchToHex(0.63, 0.26, 25);
  const back = hexToOklch(red);
  check(back !== null && Math.abs(back.l - 0.63) < 0.04, `OKLCH lightness round-trips (${back?.l})`);
  check(back !== null && Math.abs(back.c - 0.26) < 0.05, `OKLCH chroma round-trips (${back?.c})`);
  check(deltaE('#6e2f1c', '#6e2f1c') < 0.2, 'identical colors have ΔE near 0');
  check(deltaE('#ff0000', '#0000ff') > 20, `red and blue are far apart in ΔE (${deltaE('#ff0000', '#0000ff').toFixed(1)})`);

  const fitted = fitTextColor({ paper: '#ffffff', hue: 40, chroma: 0.12, startL: 0.9, minimum: 4.5 });
  check(contrastRatio(fitted, '#ffffff') >= 4.5, `fitTextColor reaches 4.5:1 (got ${contrastRatio(fitted, '#ffffff').toFixed(2)})`);
  check(!isSlopColor(fitted), `fitted text is not a slop hue (${fitted})`);
  const large = fitTextColor({ paper: '#ffffff', hue: 145, chroma: 0.08, startL: 0.7, minimum: 3 });
  check(contrastRatio(large, '#ffffff') >= 3, 'large-text role clears 3:1');

  for (const temperature of ['warm', 'cool', 'neutral', 'dark-studio', 'high-contrast'] as const) {
    const candidates = generatePaletteCandidates({
      brief: 'sandstone workshop',
      temperature,
      seed: 'unit',
      nonce: 3,
      count: 3,
    });
    check(candidates.length === 3, `${temperature} returns 3 candidates`);
    for (const candidate of candidates) {
      check(candidate.contrast.passesAa, `${temperature} ${candidate.name} passes WCAG AA`);
      check(contrastRatio(candidate.ink, candidate.paper) >= 4.5, `${temperature} ink is 4.5:1`);
      check(contrastRatio(candidate.muted, candidate.paper) >= 4.5, `${temperature} muted is 4.5:1`);
      check(contrastRatio(candidate.accent, candidate.paper) >= 4.5, `${temperature} accent is 4.5:1`);
      for (const color of [candidate.paper, candidate.ink, candidate.muted, candidate.accent]) {
        check(!isSlopColor(color), `${temperature} ${color} is not purple/cyan/pink`);
      }
    }
    for (let i = 0; i < candidates.length; i += 1) {
      for (let j = i + 1; j < candidates.length; j += 1) {
        const distance = deltaE(candidates[i].accent, candidates[j].accent);
        check(distance >= 10, `${temperature} candidates ${i} and ${j} accents differ by ΔE ${distance.toFixed(1)}`);
      }
    }
  }

  const firstDraw = generatePaletteCandidates({ brief: 'copper kettle', temperature: 'warm', seed: 'same', nonce: 1, count: 1 });
  const secondDraw = generatePaletteCandidates({
    brief: 'copper kettle',
    temperature: 'warm',
    seed: 'same',
    nonce: 1,
    count: 1,
    avoid: firstDraw,
  });
  const avoided = deltaE(firstDraw[0].accent, secondDraw[0].accent);
  check(avoided >= 10 && !palettesTooClose(firstDraw[0], secondDraw[0]), `reseed avoids a recent accent (ΔE ${avoided.toFixed(1)})`);

  check(FONT_PAIRS.length >= 18 && FONT_PAIRS.length <= 22, `font catalog has ${FONT_PAIRS.length} pairings`);
  const displays = new Set(FONT_PAIRS.map((pair) => pair.display));
  for (const name of ['Barlow Condensed', 'Oswald', 'Space Grotesk', 'Fraunces', 'Newsreader', 'Instrument Serif', 'Lora', 'IBM Plex Sans', 'Plus Jakarta Sans', 'JetBrains Mono', 'Cormorant Garamond', 'Syne', 'Archivo', 'Work Sans']) {
    const present = FONT_PAIRS.some((pair) => pair.display === name || pair.text === name || pair.mono === name);
    check(present, `catalog includes ${name}`);
  }
  check(displays.size >= 12, 'catalog uses more than a handful of display faces');

  const fontDir = await tempDir();
  try {
    const roof = await createDesignSystem({
      brief: 'residential roofing contractor in Boise',
      layout: 'asymmetric-split',
      typography: 'display-bold',
      colorTemperature: 'warm',
      dataDir: fontDir,
      seed: 'roof',
      nonce: 4,
    });
    check(
      ['Barlow Condensed', 'Oswald', 'Space Grotesk', 'Big Shoulders Display'].includes(roof.fonts.display),
      `construction brief picks an industrial display face (${roof.fonts.display})`,
    );
    const roofAgain = await createDesignSystem({
      brief: 'residential roofing contractor in Boise',
      layout: 'asymmetric-split',
      typography: 'display-bold',
      colorTemperature: 'warm',
      dataDir: fontDir,
      seed: 'roof',
      nonce: 4,
    });
    check(
      roof.fonts.display !== roofAgain.fonts.display || roof.fonts.text !== roofAgain.fonts.text,
      `back-to-back briefs do not repeat ${roof.fonts.display} / ${roof.fonts.text}`,
    );
    const kept = await createDesignSystem({ shortcut: 'editorial-warm-paper', dataDir: fontDir, seed: 'keep', nonce: 1 });
    const keptAgain = await createDesignSystem({ shortcut: 'editorial-warm-paper', dataDir: fontDir, seed: 'keep', nonce: 2 });
    check(kept.fonts.display === 'Fraunces' && keptAgain.fonts.display === 'Fraunces', 'shortcut may repeat its font pair');
    check(kept.tokens.paper === '#f4f0e6' && keptAgain.tokens.paper === '#f4f0e6', 'shortcut keeps the preset paper');
    const history = JSON.parse(await readFile(path.join(fontDir, 'palette-history.json'), 'utf8')) as unknown[];
    check(Array.isArray(history) && history.length >= 2, 'palette history is written under DATA_DIR');
  } finally {
    await rm(fontDir, { recursive: true, force: true });
  }

  const paletteDir = await tempDir();
  try {
    const a = await createDesignSystem({
      brief: 'sandstone studio',
      layout: 'editorial',
      typography: 'editorial-serif',
      colorTemperature: 'warm',
      dataDir: paletteDir,
      seed: 'sand',
      nonce: 8,
    });
    const b = await createDesignSystem({
      brief: 'sandstone studio',
      layout: 'editorial',
      typography: 'editorial-serif',
      colorTemperature: 'warm',
      dataDir: paletteDir,
      seed: 'sand',
      nonce: 8,
    });
    const distance = deltaE(a.tokens.accent, b.tokens.accent);
    check(distance >= 10, `persisted palettes stay ΔE ${distance.toFixed(1)} apart`);
    check(a.paletteCandidates.length === 3 && b.paletteCandidates.length === 3, 'design system exposes 3 candidates');
    for (const system of [a, b]) {
      check(system.contrast.passesAa, 'selected palette passes AA');
      for (const color of [system.tokens.paper, system.tokens.ink, system.tokens.muted, system.tokens.accent]) {
        check(!isSlopColor(color), `${color} is not a slop hue`);
      }
    }
  } finally {
    await rm(paletteDir, { recursive: true, force: true });
  }

  const construction = collectBrief('construction');
  const labels = [...construction.required, ...construction.recommended].map((fact) => `${fact.label} ${fact.detail}`.toLowerCase());
  for (const needle of ['license', 'years', 'service area', 'project', 'crew', 'contact', 'photo']) {
    check(labels.some((label) => label.includes(needle)), `construction brief asks about ${needle}`);
  }
  const missing = missingFacts('neighborhood coffee roaster');
  check(missing.items.length > 0, 'a thin brief reports missing facts');
  check(missing.industry.id === 'hospitality', `coffee roaster maps to hospitality (${missing.industry.id})`);
  const full = missingFacts(
    'Hearth Table is a restaurant at 4216 SE Belmont Street, Portland. Thursday 6:30pm. $78 a seat. seat@hearthtable.test',
  );
  check(
    full.items.every((item) => item.id !== 'contact' && item.id !== 'hours' && item.id !== 'address'),
    'a brief with address, hours, and email does not re-ask for those',
  );

  check(getDomainConventions('roofing contractor').id === 'construction', 'roofing alias is construction');
  check(getDomainConventions('b2b consulting').id === 'b2b-consulting', 'consulting alias matches');
  check(getDomainConventions('dental clinic').id === 'healthcare', 'dental alias is healthcare');
  const fallback = getDomainConventions('underwater basket weaving');
  check(fallback.fallback === true && fallback.id === 'general', 'unknown industry uses the general pack');
  check(fallback.visualVocabulary.length > 0 && fallback.proof.length > 0, 'general pack still has vocabulary and proof');

  for (const layout of ['editorial', 'asymmetric-split', 'dense-tool', 'single-column-showcase', 'directory-grid'] as const) {
    const plan = planSections({ layout, brief: 'a small law practice', industry: 'legal' });
    const held = sectionPlanHolds(plan);
    check(held.ok, `${layout} plan holds variety (${held.problems.join(', ') || 'ok'})`);
  }
  const repetitive: PlannedSection[] = [
    { id: 'a', role: 'a', pattern: 'split', summary: 'a' },
    { id: 'b', role: 'b', pattern: 'split', summary: 'b' },
    { id: 'c', role: 'c', pattern: 'split', summary: 'c' },
    { id: 'd', role: 'd', pattern: 'split', summary: 'd' },
  ];
  const repaired = enforceSectionVariety(repetitive);
  const repairedPlan = sectionPlanHolds({
    kind: 'section-plan',
    layout: 'editorial',
    canvas: 'open-canvas',
    boxBudget: 'One form or one featured block.',
    hero: {
      composition: 'asymmetric-open-canvas',
      summary: 'Open paper.',
      when: 'The words do the work.',
      alternates: ['full-bleed-atmospheric', 'multi-frame', 'typographic-poster'],
    },
    industry: { id: 'general', label: 'General', fallback: true },
    sections: repaired,
    rules: [],
  });
  check(repairedPlan.ok, `variety repair fixes a run of splits (${repairedPlan.problems.join(', ')})`);
  check(repeatedStructure(['grid2:h2+prose', 'grid2:h2+prose', 'stack:h1']) === null, 'two repeats are allowed');
  check(
    repeatedStructure(['grid2:h2+prose', 'grid2:h2+prose', 'grid2:h2+prose']) === 'grid2:h2+prose',
    'three identical fingerprints are flagged',
  );

  const slopCopy = auditCopy(
    [
      'Solutions for modern teams',
      'We design systems so you can ship faster. This isn\'t just software, it\'s a partnership.',
      'Call 555-014-2200 or visit https://example.com. Lorem ipsum dolor sit amet. [Company Name] is here.',
      'Licensed & insured. Est.',
      'Teams need clear tools for daily work. Staff want simple flows for routine jobs. Users like stable pages for common tasks. People ask short questions about basic plans. Clients need direct answers about core needs. Owners want plain language about real costs.',
      'We deliver tailored solutions that empower every stakeholder across the journey toward meaningful outcomes for partners who want a better experience without a single concrete detail attached to the work.',
    ].join('\n\n'),
  );
  const slopIds = new Set<string>(slopCopy.map((hit) => hit.id));
  for (const id of ['placeholder', 'unbacked-claim', 'reversal', 'so-you-can', 'flat-rhythm', 'abstract-copy', 'generic-headline']) {
    check(slopIds.has(id), `copy audit flags ${id}`);
  }
  const backed = auditCopy('Licensed and insured. License #OR-44821. Est. 1998. Call 503-555-0199.');
  check(!backed.some((hit) => hit.id === 'unbacked-claim'), 'a real license number and year are not unbacked');
  check(backed.some((hit) => hit.id === 'placeholder'), 'a 555 number is still a placeholder beside a real license');

  const clean = await readFile(path.join(root, 'samples/clean.html'), 'utf8');
  const cleanText = clean
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&amp;/g, '&');
  const cleanHits: string[] = auditCopy(cleanText).map((hit) => hit.id);
  for (const id of ['placeholder', 'unbacked-claim', 'reversal', 'so-you-can', 'flat-rhythm', 'abstract-copy', 'generic-headline']) {
    check(!cleanHits.includes(id), `clean sample does not trip ${id} (${cleanHits.join(', ') || 'none'})`);
  }

  const desktopArgs = buildFfmpegArgs('in.webm', 'out.mp4', true);
  check(desktopArgs.includes('ultrafast'), 'ffmpeg preset is ultrafast');
  check(desktopArgs.filter((arg) => arg === '1').length >= 1 && desktopArgs.includes('-threads'), 'ffmpeg uses one thread');
  check(desktopArgs.includes('28'), 'ffmpeg CRF is set');
  check(desktopArgs.some((arg) => arg.includes('min(1280,iw)') && arg.includes('min(720,ih)')), 'desktop encode scales to at most 1280×720');
  const mobileArgs = buildFfmpegArgs('in.webm', 'out.mp4', false);
  check(!mobileArgs.some((arg) => arg.includes('min(1280,iw)')), 'mobile encode is not forced through the desktop scale');

  const dockerfile = await readFile(path.join(root, 'Dockerfile'), 'utf8');
  check(!/^\s*VOLUME\b/m.test(dockerfile), 'Dockerfile does not declare VOLUME');
  check(dockerfile.includes('DATA_DIR=/data'), 'Dockerfile keeps DATA_DIR=/data');

  const blocked = await tempDir();
  try {
    const survived = await createDesignSystem({
      brief: 'neighborhood coffee roaster',
      layout: 'editorial',
      typography: 'editorial-serif',
      colorTemperature: 'warm',
      referenceUrls: ['http://127.0.0.1/secret', 'http://169.254.169.254/'],
      dataDir: blocked,
      seed: 'block',
      nonce: 2,
    });
    check(survived.kind === 'design-system', 'failed reference URLs do not sink the design system');
    check(survived.referenceNotes.length === 2 && survived.referenceNotes.every((note) => !note.ok), 'each failed URL is recorded');
  } finally {
    await rm(blocked, { recursive: true, force: true });
  }

  const tasteDir = await tempDir();
  try {
    const saved = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'like',
      element: 'color',
      proposedRule: 'Prefer warm paper and a rust accent instead of a cool blue palette.',
      reason: 'Warm rust reads as the material, and cool blue is the default template.',
      scope: 'global',
      sourceSite: 'a studio site',
      now: '2026-01-01T00:00:00.000Z',
    });
    check(saved.accepted === true && saved.status === 'saved', 'a concrete taste rule is accepted');
    if (saved.accepted) check(saved.ruleCount === 1 && saved.rule.weight === 1, 'the first save has weight 1');
    const stored = JSON.parse(await readFile(path.join(tasteDir, 'taste-profile.json'), 'utf8')) as { rules: { id: string }[] };
    check(stored.rules.length === 1, 'taste-profile.json persists the rule under DATA_DIR');

    const vague = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'dislike',
      element: 'general',
      proposedRule: 'looks bad',
      reason: 'I do not like the overall vibe.',
      scope: 'global',
    });
    check(vague.accepted === false && vague.status === 'rejected', 'vague feedback is rejected');
    check(
      vague.accepted === false && /vague/i.test(vague.rejectionReason),
      'vague rejection explains itself',
    );
    const oneOff = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'dislike',
      element: 'copy',
      proposedRule: 'Change the phone number to 503-228-4400.',
      reason: 'The number printed on this draft is the wrong shop.',
      scope: 'construction',
    });
    check(oneOff.accepted === false && oneOff.status === 'rejected' && /one-off/i.test(oneOff.accepted ? '' : oneOff.rejectionReason), 'a phone-number edit is rejected');

    const again = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'like',
      element: 'color',
      proposedRule: 'Prefer warm paper and rust accents rather than a cool blue palette.',
      reason: 'The same warm rust note showed up on a second page and still felt right.',
      scope: 'global',
      now: '2026-02-01T00:00:00.000Z',
    });
    check(again.accepted === true && again.status === 'reinforced', 'a matching rule is reinforced instead of duplicated');
    if (again.accepted) {
      check(again.rule.weight === 2 && again.rule.reinforcements === 1, 'reinforcement bumps weight');
      check(again.ruleCount === 1, 'reinforcement does not add a second rule');
    }

    const conflict = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'dislike',
      element: 'color',
      proposedRule: 'Avoid warm paper and rust accents. Use a cool blue palette instead.',
      reason: 'This page wanted the opposite of the saved warm rust rule.',
      scope: 'global',
    });
    check(conflict.accepted === false && conflict.status === 'conflict', 'an opposite rule is a conflict');
    const conflictId = conflict.accepted === false ? conflict.conflictingRuleId : undefined;
    check(typeof conflictId === 'string' && conflictId.startsWith('taste_'), 'conflict returns the existing rule id');
    const replaced = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'dislike',
      element: 'color',
      proposedRule: 'Avoid warm paper and rust accents. Use a cool blue palette instead.',
      reason: 'The user confirmed the warm rule should be replaced by cool blue.',
      scope: 'global',
      replaceRuleId: conflictId,
      now: '2026-03-01T00:00:00.000Z',
    });
    check(replaced.accepted === true && replaced.status === 'replaced', 'replaceRuleId resolves the conflict');
    if (replaced.accepted) check(replaced.rule.id !== conflictId && replaced.ruleCount === 1, 'the old rule is gone and the new one is saved');

    const imagery = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'like',
      element: 'imagery',
      proposedRule: 'Use photographs of the actual job site with the city in the caption.',
      reason: 'Stock hard hats make every contractor site look like the same template.',
      scope: 'construction',
    });
    check(imagery.accepted === true, 'an industry imagery rule is saved');
    const saas = await recordTasteFeedback({
      dataDir: tasteDir,
      sentiment: 'dislike',
      element: 'layout',
      proposedRule: 'Do not center the hero over three equal feature cards.',
      reason: 'That stack is the default SaaS template and hides the product.',
      scope: 'saas',
    });
    check(saas.accepted === true, 'a saas layout rule is saved');

    const profile = await getTasteProfile({ dataDir: tasteDir, industry: 'roofing contractor' });
    check(profile.rules.some((rule) => rule.scope === 'construction'), 'industry filter includes the construction rule');
    check(profile.rules.every((rule) => rule.scope !== 'saas'), 'industry filter hides other verticals');
    const removed = await getTasteProfile({ dataDir: tasteDir, removeRuleId: saas.accepted ? saas.rule.id : 'missing' });
    check(removed.removed?.removed === true && removed.ruleCount === 2, 'removeRuleId drops a rule');

    const system = await createDesignSystem({
      brief: 'residential roofing contractor in Boise',
      dataDir: tasteDir,
      seed: 'taste',
      nonce: 5,
    });
    check(
      system.tasteRules.some((rule) => rule.scope === 'construction' && rule.rule.includes('job site')),
      'create_design_system injects the construction taste rule',
    );
    check(
      system.tasteRules.every((rule) => rule.scope !== 'saas'),
      'create_design_system does not inject an unrelated industry rule',
    );
    check(
      system.guardrails.some((line) => line.includes('optional motif') && line.includes('job site')),
      'a like is copied into guardrails as an optional motif',
    );
  } finally {
    await rm(tasteDir, { recursive: true, force: true });
  }

  const biasDir = await tempDir();
  try {
    await recordTasteFeedback({
      dataDir: biasDir,
      sentiment: 'like',
      element: 'color',
      proposedRule: 'Prefer warm paper and a rust accent instead of a cool blue palette.',
      reason: 'Cool blue is the template, and warm rust matches the material.',
      scope: 'global',
    });
    const guided = await createDesignSystem({
      brief: 'a neighborhood guide for visitors',
      dataDir: biasDir,
      seed: 'warm-taste',
      nonce: 6,
    });
    check(guided.axes.colorTemperature === 'warm', `taste shifts an inferred cool palette to warm (${guided.axes.colorTemperature})`);

    await recordTasteFeedback({
      dataDir: biasDir,
      sentiment: 'like',
      element: 'typography',
      proposedRule: 'Use one grotesque family for headlines and text. Do not introduce a serif display face.',
      reason: 'A display serif on a small shop page looks like a theme preset.',
      scope: 'global',
    });
    const bakery = await createDesignSystem({
      brief: 'neighborhood bakery',
      dataDir: biasDir,
      seed: 'type-taste',
      nonce: 7,
    });
    check(bakery.axes.typography === 'swiss-grotesk', `taste keeps a bakery off a serif preset (${bakery.axes.typography})`);
    check(bakery.fonts.display !== 'Fraunces', `taste does not keep Fraunces (${bakery.fonts.display})`);
  } finally {
    await rm(biasDir, { recursive: true, force: true });
  }

  const photoPlan = planSections({ brief: 'wedding photographer in Austin', industry: 'photographer' });
  const builderPlan = planSections({ brief: 'custom home builder in the hill country', industry: 'construction' });
  const foodPlan = planSections({ brief: 'Filipino restaurant in Seattle', industry: 'restaurant' });
  check(photoPlan.canvas === 'open-canvas' && builderPlan.canvas === 'open-canvas', 'section plans default to an open canvas');
  check(photoPlan.hero.composition === 'multi-frame', `a photographer gets a multi-frame hero (${photoPlan.hero.composition})`);
  check(
    builderPlan.hero.composition === 'full-bleed-atmospheric',
    `a home builder gets a full-bleed hero when the building earns it (${builderPlan.hero.composition})`,
  );
  check(foodPlan.hero.composition === 'typographic-poster', `a restaurant gets a typographic hero (${foodPlan.hero.composition})`);
  check(
    new Set([photoPlan.hero.composition, builderPlan.hero.composition, foodPlan.hero.composition]).size === 3,
    'those three clients do not share one hero',
  );
  check(photoPlan.hero.alternates.length === 3 && !photoPlan.hero.alternates.includes(photoPlan.hero.composition), 'hero alternates are the other compositions');
  check(photoPlan.rules.some((rule) => /box budget/i.test(rule)), 'section rules state the box budget');
  check(photoPlan.rules.some((rule) => /optional motif/i.test(rule)), 'section rules treat taste likes as optional motifs');
  check(photoPlan.rules.some((rule) => /01 \/ 02/i.test(rule)), 'section rules reject numbered kickers');
  check(!photoPlan.sections[0]?.summary.toLowerCase().includes('eyebrow'), 'the hero summary does not ask for an eyebrow');
  check(/stat cards/i.test(photoPlan.sections.find((section) => section.pattern === 'data-proof')?.summary ?? ''), 'proof stays off stat cards');
  const editorialPlan = planSections({ layout: 'editorial', brief: 'a small law practice', industry: 'legal' });
  check(editorialPlan.hero.composition === 'asymmetric-open-canvas', `editorial default hero is open canvas (${editorialPlan.hero.composition})`);

  const openCanvasPrinciple = principlesFor('layout').find((principle) => principle.id === 'open-canvas');
  const microPrinciple = principlesFor('typography').find((principle) => principle.id === 'micro-labels');
  const heroPrinciple = principlesFor('layout').find((principle) => principle.id === 'hero-variance');
  const tastePrinciple = principlesFor('layout').find((principle) => principle.id === 'taste-motifs');
  check(Boolean(openCanvasPrinciple?.audit?.includes('audit_page') && openCanvasPrinciple.rule.toLowerCase().includes('open canvas')), 'principles include the open-canvas box budget');
  check(Boolean(microPrinciple?.audit?.includes('audit_page')), 'principles include the micro-label audit');
  check(Boolean(heroPrinciple && /full-bleed/i.test(heroPrinciple.rule) && /triptych|diptych/i.test(heroPrinciple.rule)), 'principles vary the hero');
  check(Boolean(tastePrinciple && /optional motif/i.test(tastePrinciple.rule)), 'principles treat likes as optional motifs');
  const principleText = principlesMarkdown('all');
  check(principleText.includes('open-canvas editorial') && principleText.includes('Open canvas, strict box budget'), 'principle markdown states the open-canvas posture');
  const guidelines = guidelinesMarkdown();
  check(guidelines.includes('box budget') && guidelines.includes('01 /'), 'guidelines name cards and numbered kickers as slop');

  const postureDir = await tempDir();
  try {
    const restaurant = await createDesignSystem({
      brief: 'Filipino restaurant in Seattle',
      layout: 'editorial',
      typography: 'editorial-serif',
      colorTemperature: 'warm',
      dataDir: postureDir,
      seed: 'adobo',
      nonce: 2,
    });
    check(restaurant.posture.canvas === 'open-canvas', 'design system posture is open canvas');
    check(restaurant.posture.heroComposition === 'typographic-poster', `restaurant design system hero is typographic (${restaurant.posture.heroComposition})`);
    check(restaurant.posture.heroAlternates.length === 3, 'design system lists the other hero compositions');
    check(/optional motif/i.test(restaurant.posture.taste), 'design system calls likes optional motifs');
    check(
      restaurant.guardrails.some((line) => /open canvas/i.test(line) && /box budget/i.test(line)),
      'guardrails include the box budget',
    );
    check(
      restaurant.guardrails.some((line) => /optional motif/i.test(line)),
      'guardrails tell the model not to stamp every like',
    );
    check(!restaurant.layout.cadence.some((step) => /eyebrow/i.test(step)), 'editorial cadence does not start with an eyebrow');
    check(/open canvas/i.test(restaurant.layout.notes), 'editorial notes stay on the open canvas');
  } finally {
    await rm(postureDir, { recursive: true, force: true });
  }

  const liked: TasteRule = {
    id: 'taste_like',
    sentiment: 'like',
    element: 'hero',
    proposedRule: 'Use a full-bleed photograph when the room earns the frame.',
    reason: 'The room is the subject.',
    scope: 'hospitality',
    sourceSite: null,
    weight: 1,
    reinforcements: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastConfirmedAt: '2026-01-01T00:00:00.000Z',
  };
  const likeCheck = tasteCheckLines([liked])[0];
  check(Boolean(likeCheck?.verify.startsWith('Optional motif')), 'audit taste checks do not require every like');

  const cleanMetrics = baselineMetrics();
  const perfect = reportFromMetrics(cleanMetrics, cleanMetrics);
  check(perfect.score === 100 && perfect.verdict === 'ship' && perfect.findings.length === 0, 'a page inside the box and label budgets scores 100');
  const withinBudget = reportFromMetrics(
    baselineMetrics({
      boxiness: { boxedCount: 2, cardGroups: 0, samples: ['A form', 'One note'] },
      microLabels: { count: 2, numberedCount: 0, samples: ['Belmont', 'One caption'] },
    }),
    baselineMetrics(),
  );
  check(withinBudget.score === 100 && !withinBudget.findings.some((finding) => finding.id === 'box-budget' || finding.id === 'micro-labels'), 'two cards and two labels stay inside the budget');
  const boxyScore = reportFromMetrics(
    baselineMetrics({ boxiness: { boxedCount: 4, cardGroups: 1, samples: ['Projects', 'Pricing', 'Stats'] } }),
    baselineMetrics(),
  );
  check(
    boxyScore.score === 93 && boxyScore.verdict === 'ship' && boxyScore.findings.some((finding) => finding.id === 'box-budget' && finding.severity === 'medium'),
    `four cards cost 7 points and cannot score 100 (${boxyScore.score})`,
  );
  check(
    Boolean(boxyScore.findings.find((finding) => finding.id === 'box-budget')?.fix.includes('open canvas') && boxyScore.findings.find((finding) => finding.id === 'box-budget')?.fix.includes('1px')),
    'the box finding tells you to use whitespace or a hairline',
  );
  const crowded = reportFromMetrics(
    baselineMetrics({ boxiness: { boxedCount: 8, cardGroups: 2, samples: ['Stats', 'Features', 'Pricing', 'Projects'] } }),
    baselineMetrics(),
  );
  check(crowded.score === 88 && crowded.verdict === 'revise', `eight cards are a high finding and do not ship (${crowded.score} ${crowded.verdict})`);
  const cluttered = reportFromMetrics(
    baselineMetrics({ microLabels: { count: 4, numberedCount: 3, samples: ['01 / Work', '02 / Kitchen', '03 / Visit'] } }),
    baselineMetrics(),
  );
  check(
    cluttered.score === 93 && cluttered.findings.some((finding) => finding.id === 'micro-labels' && finding.severity === 'medium'),
    `four micro-labels cost 7 points (${cluttered.score})`,
  );
  const numbered = reportFromMetrics(
    baselineMetrics({ microLabels: { count: 4, numberedCount: 4, samples: ['01 / A', '02 / B', '03 / C', '04 / D'] } }),
    baselineMetrics(),
  );
  check(numbered.score === 88 && numbered.verdict === 'revise', `four numbered kickers are a high finding (${numbered.score} ${numbered.verdict})`);
  const both = reportFromMetrics(
    baselineMetrics({
      boxiness: { boxedCount: 4, cardGroups: 1, samples: ['Pricing'] },
      microLabels: { count: 4, numberedCount: 0, samples: ['Selected', 'Materials', 'Visit', 'Hours'] },
    }),
    baselineMetrics(),
  );
  check(both.score === 86 && both.verdict === 'ship', `cards and labels together still cannot score 100 (${both.score})`);

  try {
    const cleanHtml = await readFile(path.join(root, 'samples/clean.html'), 'utf8');
    const cleanAudit = await auditTarget({ kind: 'html', html: cleanHtml });
    check(
      cleanAudit.score >= 85 && cleanAudit.verdict === 'ship' && cleanAudit.findings.every((finding) => finding.severity !== 'high'),
      `clean sample still ships (${describeAudit(cleanAudit)})`,
    );
    check(
      !cleanAudit.findings.some((finding) => finding.id === 'box-budget' || finding.id === 'micro-labels'),
      `clean sample stays inside the box and label budgets (${describeAudit(cleanAudit)})`,
    );

    const openAudit = await auditTarget({ kind: 'html', html: openCanvasHtml() });
    check(openAudit.score === 100 && openAudit.verdict === 'ship', `open-canvas fixture scores 100 (${describeAudit(openAudit)})`);
    check(openAudit.measures.boxedCount <= 2, `open-canvas fixture has at most two boxes (${openAudit.measures.boxedCount}: ${openAudit.findings.map((finding) => finding.evidence).join(' / ')})`);
    check(openAudit.measures.microLabelCount <= 2, `open-canvas fixture has at most two micro-labels (${openAudit.measures.microLabelCount})`);
    check(
      !openAudit.findings.some((finding) => finding.id === 'box-budget' || finding.id === 'micro-labels'),
      'open-canvas fixture does not trip boxiness or micro-labels',
    );

    const boxyAudit = await auditTarget({ kind: 'html', html: boxyHtml() });
    check(
      boxyAudit.findings.some((finding) => finding.id === 'box-budget'),
      `boxy fixture trips the box budget (${describeAudit(boxyAudit)})`,
    );
    check(
      boxyAudit.findings.some((finding) => finding.id === 'micro-labels'),
      `boxy fixture trips micro-labels (${describeAudit(boxyAudit)})`,
    );
    check(boxyAudit.score < 100, `boxy fixture cannot score 100 (got ${boxyAudit.score})`);
    check(boxyAudit.measures.boxedCount >= 4, `boxy fixture counts the cards (${boxyAudit.measures.boxedCount})`);
    check(boxyAudit.measures.numberedKickers >= 4, `boxy fixture counts numbered kickers (${boxyAudit.measures.numberedKickers})`);
    const boxFix = boxyAudit.findings.find((finding) => finding.id === 'box-budget');
    check(Boolean(boxFix?.fix.includes('open canvas') && boxFix.fix.includes('1px')), 'rendered box finding names the open-canvas fix');
  } finally {
    await closeBrowser();
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log('\nall unit checks passed');
}

function describeAudit(audit: AuditReport): string {
  const findings = audit.findings.map((finding) => `${finding.severity}:${finding.id}`).join(', ') || 'none';
  return `${audit.score} ${audit.verdict} [${findings}] boxes=${audit.measures.boxedCount} labels=${audit.measures.microLabelCount}`;
}

function baselineMetrics(partial: Partial<DomMetrics> = {}): DomMetrics {
  return {
    text: 'Ridge House\nA four-bedroom cedar house in Dripping Springs, finished in 2019. The porch faces west.',
    h1Text: 'Ridge House',
    h1FontSize: 64,
    bodyFontSize: 18,
    lineLengthCh: 60,
    lineLengthSample: 'A four-bedroom cedar house',
    fontFamilies: ['Georgia', 'Verdana'],
    bodyFontFamily: 'Verdana',
    bodyFontIsDefault: false,
    overflow: false,
    scrollWidth: 1440,
    clientWidth: 1440,
    contrastFailures: [],
    touchFailures: [],
    minTouchTarget: { width: 48, height: 44, label: 'Write' },
    gradientSlop: false,
    glowSlop: false,
    glassSlop: false,
    emojiGrid: false,
    brokenImages: [],
    sectionFingerprints: ['stack:h1+prose', 'grid2:h2+prose'],
    boxiness: { boxedCount: 0, cardGroups: 0, samples: [] },
    microLabels: { count: 0, numberedCount: 0, samples: [] },
    ...partial,
  };
}

function openCanvasHtml(): string {
  return fixtureHtml(
    `
    header a { text-decoration: none; }
    .split { display: grid; grid-template-columns: 12rem minmax(0, 60ch); gap: 24px; margin-top: 64px; }
    .rows { list-style: none; padding: 0; margin: 48px 0 0; max-width: 60ch; }
    .rows li { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: 16px; border-top: 1px solid #ddd4c4; padding: 16px 0; }
    .note { border: 1px solid #ddd4c4; padding: 24px; max-width: 40rem; margin-top: 48px; }
    form { border: 1px solid #8a8175; padding: 24px; max-width: 28rem; margin-top: 48px; }
    label { display: block; margin-bottom: 8px; }
    input { display: block; width: 100%; background: #fff; color: #1e1a16; border: 1px solid #8a8175; padding: 8px 12px; }
    @media (max-width: 720px) {
      .split, .rows li { grid-template-columns: minmax(0, 1fr); }
    }
    `,
    `
    <header><a href="#write">Write</a></header>
    <section>
      <h1>Ridge House</h1>
      <p>A four-bedroom cedar house in Dripping Springs, finished in 2019. The porch is 12 feet deep and faces west.</p>
      <p><a href="#write">Ask about the porch</a></p>
    </section>
    <section class="split">
      <h2>The slab</h2>
      <p>Poured in May. The crew was six people from the shop on Mercer Street.</p>
    </section>
    <section>
      <ul class="rows">
        <li><span>City</span><span>Dripping Springs, Texas</span></li>
        <li><span>Year</span><span>2019, before the porch was widened</span></li>
        <li><span>Wood</span><span>Cedar from the local mill</span></li>
      </ul>
    </section>
    <aside class="note"><p>One room holds the evening. The porch stays open.</p></aside>
    <form id="write">
      <label for="mail">Email</label>
      <input id="mail" type="email" aria-label="Email">
    </form>
    `,
  );
}

function boxyHtml(): string {
  return fixtureHtml(
    `
    .kicker { margin: 0 0 8px; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #5e584e; }
    .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 48px; }
    .card { border: 1px solid #c8bfb0; background: #fff; border-radius: 12px; padding: 24px; box-shadow: 0 10px 24px rgba(30, 26, 22, 0.08); }
    .frame { position: relative; margin-top: 48px; max-width: 40rem; height: 240px; }
    .tag { position: absolute; top: 12px; left: 12px; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #1e1a16; background: #fff; padding: 4px 8px; }
    @media (max-width: 720px) { .cards { grid-template-columns: minmax(0, 1fr); } }
    `,
    `
    <header><a href="#top">Ridge House</a></header>
    <section id="top">
      <p class="kicker">01 / Overview</p>
      <h1>Ridge House</h1>
      <p>A four-bedroom cedar house in Dripping Springs, finished in 2019. The porch faces west.</p>
    </section>
    <section class="cards">
      <article class="card"><p class="kicker">02 / Slab</p><h2>Poured in May</h2><p>Six people from the shop on Mercer Street finished the slab.</p></article>
      <article class="card"><p class="kicker">03 / Wood</p><h2>Cedar siding</h2><p>The mill is in Dripping Springs. The boards are 1 inch thick.</p></article>
      <article class="card"><p class="kicker">04 / Porch</p><h2>Twelve feet</h2><p>The porch faces west and stays open through October.</p></article>
      <article class="card"><p class="kicker">05 / Price</p><h2>The bid</h2><p>The house was bid at $840,000 in 2018, before the porch was added.</p></article>
    </section>
    <div class="frame">
      <span class="tag">Austin · 2019</span>
    </div>
    `,
  );
}

function fixtureHtml(css: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ridge House</title><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px 32px 80px; background: #f4f0e6; color: #1e1a16; font-family: Verdana, sans-serif; font-size: 18px; line-height: 1.5; }
    h1, h2 { font-family: Georgia, Palatino, serif; color: #1e1a16; font-weight: 500; }
    h1 { font-size: 64px; line-height: 0.95; margin: 0 0 16px; }
    h2 { font-size: 32px; line-height: 1.1; margin: 0 0 8px; letter-spacing: 0; text-transform: none; }
    p { max-width: 60ch; margin: 0 0 16px; }
    a, button, input { font-family: inherit; font-size: 18px; color: #1e1a16; }
    a, button, input { min-height: 44px; min-width: 44px; }
    a { display: inline-flex; align-items: center; color: #6e2f1c; }
    header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ddd4c4; margin-bottom: 48px; }
    ${css}
  </style></head><body>${body}</body></html>`;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
