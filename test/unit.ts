import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio, deltaE, isSlopColor, oklchToHex, hexToOklch } from '../src/color.js';
import { auditCopy } from '../src/copy.js';
import { createDesignSystem } from '../src/design-system.js';
import { collectBrief, missingFacts } from '../src/facts.js';
import { FONT_PAIRS } from '../src/fonts.js';
import { getDomainConventions } from '../src/conventions.js';
import { buildFfmpegArgs } from '../src/media.js';
import { fitTextColor, generatePaletteCandidates, palettesTooClose } from '../src/palette.js';
import { enforceSectionVariety, planSections, sectionPlanHolds, type PlannedSection } from '../src/sections.js';
import { repeatedStructure } from '../src/audit.js';
import { getTasteProfile, recordTasteFeedback } from '../src/taste.js';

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
      system.guardrails.some((line) => line.includes('job site')),
      'taste rules are copied into guardrails',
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

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log('\nall unit checks passed');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
