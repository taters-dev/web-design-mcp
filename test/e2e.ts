import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio, isSlopColor } from '../src/color.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = 'test-token-please';
const requiredTools = [
  'list_themes',
  'get_theme',
  'get_design_principles',
  'audit_page',
  'publish_preview',
  'screenshot_page',
  'record_walkthrough',
  'extract_inspiration',
  'create_design_system',
  'collect_brief',
  'get_domain_conventions',
  'plan_sections',
  'record_taste_feedback',
  'get_taste_profile',
];
const slopIds = [
  'gradient-slop',
  'glow-slop',
  'glass-slop',
  'emoji-cards',
  'contrast',
  'overflow-mobile',
  'overflow-desktop',
  'broken-image',
  'default-font',
  'buzzwords',
  'fake-testimonial',
  'em-dash',
  'filler-headline',
  'line-length',
  'h1-ratio',
  'font-families',
  'touch-targets',
];

let failed = 0;

function check(condition: boolean, message: string): void {
  if (condition) {
    console.log(`ok  ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

interface ToolText {
  content?: { type: string; text?: string; data?: string; mimeType?: string }[];
  isError?: boolean;
}

function firstJson(result: ToolText): Record<string, unknown> {
  const text = result.content?.find((item) => item.type === 'text')?.text;
  if (!text) throw new Error('Tool returned no text');
  return JSON.parse(text) as Record<string, unknown>;
}

function imageCount(result: ToolText): number {
  return result.content?.filter((item) => item.type === 'image' && item.mimeType === 'image/png' && item.data).length ?? 0;
}

async function call(client: Client, name: string, args?: Record<string, unknown>): Promise<ToolText> {
  const result = await client.callTool(
    { name, arguments: args ?? {} },
    undefined,
    { timeout: 180_000 },
  );
  return result as ToolText;
}

async function waitForOutput(child: ChildProcess, needle: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${needle}`)), 20_000);
    const onData = (chunk: Buffer) => {
      if (chunk.toString().includes(needle)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stderr?.on('data', onData);
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early (${code})`));
    });
  });
}

function pngSize(buffer: Buffer): { width: number; height: number } {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function main(): Promise<void> {
  const stdio = new StdioClientTransport({
    command: 'node',
    args: [path.join(root, 'dist/index.js'), 'stdio'],
    cwd: root,
    stderr: 'pipe',
  });
  const stdioClient = new Client({ name: 'web-design-e2e-stdio', version: '1.0.0' });
  await stdioClient.connect(stdio);
  const stdioTools = await stdioClient.listTools();
  check(
    requiredTools.every((name) => stdioTools.tools.some((tool) => tool.name === name)),
    'stdio transport lists every tool',
  );
  await stdioClient.close();

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const dataDir = path.join(root, 'data', 'e2e');
  const child = spawn('node', [path.join(root, 'dist/index.js')], {
    cwd: root,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DATA_DIR: dataDir,
      PUBLIC_BASE_URL: base,
      BEARER_TOKEN: token,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr?.on('data', (chunk: Buffer) => process.stderr.write(chunk));

  try {
    await waitForOutput(child, 'listening');

    const denied = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    check(denied.status === 401, 'missing bearer token is rejected');

    const wrong = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: 'Bearer not-the-token',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    check(wrong.status === 401, 'wrong bearer token is rejected');

    const health = await fetch(`${base}/health`);
    check(health.status === 200 && ((await health.json()) as { ok: boolean }).ok === true, 'health endpoint is open');

    const client = new Client({ name: 'web-design-e2e', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    await client.connect(transport);

    const listed = await client.listTools();
    check(
      requiredTools.every((name) => listed.tools.some((tool) => tool.name === name)),
      'http transport lists every tool',
    );
    for (const tool of listed.tools) {
      const encoded = JSON.stringify(tool.inputSchema);
      check(!/"anyOf"|"oneOf"|"allOf"/.test(encoded), `${tool.name} input schema is a flat JSON schema`);
    }

    const themes = firstJson(await call(client, 'list_themes'));
    const themeList = themes.themes as { id: string; name: string }[];
    check(themeList.length === 5, 'list_themes returns 5 presets');
    for (const id of ['editorial-warm-paper', 'swiss-minimal', 'dark-technical-studio', 'tactile-craft']) {
      check(themeList.some((theme) => theme.id === id), `list_themes includes ${id}`);
    }

    const editorial = firstJson(await call(client, 'get_theme', { themeId: 'editorial-warm-paper' }));
    check(typeof editorial.css === 'string' && (editorial.antiPatterns as unknown[]).length > 0, 'get_theme returns css and anti-patterns');

    const typePrinciples = firstJson(await call(client, 'get_design_principles', { topic: 'typography' }));
    const typeMarkdown = String(typePrinciples.markdown);
    check(typeMarkdown.includes('55') && typeMarkdown.includes('75'), 'typography principles include the 55–75ch measure');
    check(typeMarkdown.toLowerCase().includes('two font families') || typeMarkdown.includes('at most two'), 'typography principles cap font families');

    const allPrinciples = firstJson(await call(client, 'get_design_principles', { topic: 'all' }));
    const allMarkdown = String(allPrinciples.markdown);
    for (const topic of ['typography', 'hierarchy', 'layout', 'color', 'mobile']) {
      check(allMarkdown.includes(`## ${topic}`), `principles include ${topic}`);
    }
    check(allMarkdown.includes('8pt'), 'layout principles include the 8pt rhythm');
    check(allMarkdown.includes('Gestalt'), 'layout principles include Gestalt proximity');
    check(allMarkdown.includes('60-30-10'), 'color principles include 60-30-10');
    check(allMarkdown.includes('44'), 'mobile principles include 44px targets');
    check(allMarkdown.toLowerCase().includes('above'), 'hierarchy principles include above-the-fold clarity');

    const resources = await client.listResources();
    const uris = resources.resources.map((resource) => resource.uri);
    check(
      uris.includes('webdesign://guidelines') && uris.includes('webdesign://principles') && uris.includes('webdesign://taste'),
      'guidelines, principles, and taste resources are listed',
    );
    const principlesResource = await client.readResource({ uri: 'webdesign://principles' });
    const guidelinesResource = await client.readResource({ uri: 'webdesign://guidelines' });
    const principlesText = principlesResource.contents.map((item) => ('text' in item ? item.text : '')).join('\n');
    const guidelinesText = guidelinesResource.contents.map((item) => ('text' in item ? item.text : '')).join('\n');
    check(principlesText.includes('55–75') || (principlesText.includes('55') && principlesText.includes('75')), 'principles resource has the measure');
    check(/slop|delve|glass/i.test(guidelinesText) && guidelinesText.includes('44'), 'guidelines resource covers slop and touch targets');

    const prompt = await client.getPrompt({
      name: 'design-a-page',
      arguments: { brief: 'A twelve-seat supper club', themeId: 'editorial-warm-paper' },
    });
    check(prompt.messages.length > 0, 'design-a-page prompt returns a message');

    const sloppyHtml = await readFile(path.join(root, 'samples/sloppy.html'), 'utf8');
    const cleanHtml = await readFile(path.join(root, 'samples/clean.html'), 'utf8');

    const sloppy = firstJson(await call(client, 'publish_preview', { html: sloppyHtml, title: 'FutureFlow AI' }));
    const sloppyAudit = sloppy.audit as { score: number; verdict: string; findings: { id: string; severity: string }[] };
    const sloppyIds = new Set(sloppyAudit.findings.map((finding) => finding.id));
    console.log(`sloppy score ${sloppyAudit.score} ${sloppyAudit.verdict} [${[...sloppyIds].join(', ')}]`);
    check(sloppyAudit.score < 60, `sloppy page scores under 60 (got ${sloppyAudit.score})`);
    check(sloppyAudit.verdict === 'reject', 'sloppy page verdict is reject');
    for (const id of slopIds) check(sloppyIds.has(id), `sloppy audit catches ${id}`);

    const sloppyAgain = firstJson(await call(client, 'audit_page', { previewId: sloppy.id }));
    check((sloppyAgain.score as number) === sloppyAudit.score, 'audit_page matches publish_preview on the sloppy page');

    const clean = firstJson(await call(client, 'publish_preview', { html: cleanHtml, title: 'Hearth Table' }));
    const cleanAudit = clean.audit as {
      score: number;
      verdict: string;
      summary: string;
      findings: { id: string; severity: string; message: string }[];
      measures: {
        bodyLineLengthCh: number | null;
        h1ToBodyRatio: number | null;
        fontFamilies: string[];
        contrastFailures: number;
        overflowDesktop: boolean;
        overflowMobile: boolean;
      };
    };
    console.log(`clean score ${cleanAudit.score} ${cleanAudit.verdict}`);
    if (cleanAudit.findings.length > 0) {
      console.log(cleanAudit.findings.map((finding) => `${finding.severity} ${finding.id}: ${finding.message}`).join('\n'));
    }
    check(cleanAudit.score >= 85, `clean page scores at least 85 (got ${cleanAudit.score})`);
    check(cleanAudit.verdict === 'ship', 'clean page verdict is ship');
    check(cleanAudit.findings.every((finding) => finding.severity !== 'high'), 'clean page has no high findings');
    check(
      cleanAudit.measures.bodyLineLengthCh !== null &&
        cleanAudit.measures.bodyLineLengthCh <= 80 &&
        cleanAudit.measures.bodyLineLengthCh >= 45,
      `clean body measure is in range (${cleanAudit.measures.bodyLineLengthCh}ch)`,
    );
    check(
      cleanAudit.measures.h1ToBodyRatio !== null && cleanAudit.measures.h1ToBodyRatio >= 1.75,
      `clean H1 ratio is at least 1.75 (got ${cleanAudit.measures.h1ToBodyRatio})`,
    );
    check(cleanAudit.measures.fontFamilies.length <= 2, `clean page uses at most 2 families (${cleanAudit.measures.fontFamilies.join(', ')})`);
    check(cleanAudit.measures.contrastFailures === 0, 'clean page has no contrast failures');
    check(cleanAudit.measures.overflowDesktop === false && cleanAudit.measures.overflowMobile === false, 'clean page does not overflow');

    const preview = await fetch(String(clean.url));
    check(preview.status === 200 && (await preview.text()).includes('Twelve seats'), 'clean preview URL serves the page');

    const shots = await call(client, 'screenshot_page', { previewId: clean.id });
    check(imageCount(shots) === 4, 'screenshot_page returns 4 inline PNGs');
    const shotJson = firstJson(shots);
    const shotImages = shotJson.images as { label: string; url: string; width: number; height: number }[];
    check(shotImages.length === 4, 'screenshot_page returns 4 saved images');
    const rubric = shotJson.critiqueRubric as { prompt?: string };
    check(
      typeof rubric?.prompt === 'string' && rubric.prompt.includes('agency designer') && rubric.prompt.includes('template'),
      'screenshot_page includes the template critique rubric',
    );

    await mkdir(path.join(root, 'artifacts'), { recursive: true });
    const shotNames = ['clean-desktop-fold.png', 'clean-desktop-full.png', 'clean-mobile-fold.png', 'clean-mobile-full.png'];
    for (let index = 0; index < shotImages.length; index += 1) {
      const response = await fetch(shotImages[index].url);
      const buffer = Buffer.from(await response.arrayBuffer());
      check(response.status === 200 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), `${shotImages[index].label} is a PNG`);
      const size = pngSize(buffer);
      check(size.width === shotImages[index].width && size.height === shotImages[index].height, `${shotImages[index].label} dimensions match`);
      await writeFile(path.join(root, 'artifacts', shotNames[index] ?? `shot-${index}.png`), buffer);
    }
    const desktopFold = shotImages.find((image) => image.label.startsWith('desktop above'));
    const mobileFold = shotImages.find((image) => image.label.startsWith('mobile above'));
    check(desktopFold?.width === 1440 && desktopFold.height === 900, 'desktop fold is 1440×900');
    check(mobileFold?.width === 390 && mobileFold.height === 844, 'mobile fold is 390×844');

    const walkResult = await call(client, 'record_walkthrough', { previewId: clean.id, viewport: 'desktop' });
    const walk = firstJson(walkResult);
    const keyframes = walk.keyframes as { label: string; url: string }[];
    check(imageCount(walkResult) >= 4 && imageCount(walkResult) <= 6, `walkthrough returns 4–6 keyframes (got ${imageCount(walkResult)})`);
    check(keyframes.length >= 4 && keyframes.length <= 6, 'walkthrough JSON lists 4–6 keyframes');
    check(
      typeof walk.width === 'number' && (walk.width as number) <= 1280 && (walk.width as number) % 2 === 0,
      `desktop walkthrough width is even and at most 1280 (got ${String(walk.width)})`,
    );
    check(
      typeof walk.height === 'number' && (walk.height as number) <= 720 && (walk.height as number) % 2 === 0,
      `desktop walkthrough height is even and at most 720 (got ${String(walk.height)})`,
    );
    const videoResponse = await fetch(String(walk.url));
    const video = Buffer.from(await videoResponse.arrayBuffer());
    check(videoResponse.status === 200 && video.subarray(4, 8).toString() === 'ftyp', 'walkthrough URL serves an mp4');
    await writeFile(path.join(root, 'artifacts', 'clean-walkthrough.mp4'), video);
    for (let index = 0; index < keyframes.length; index += 1) {
      const frame = await fetch(keyframes[index].url);
      await writeFile(path.join(root, 'artifacts', `clean-walkthrough-frame-${index + 1}.png`), Buffer.from(await frame.arrayBuffer()));
    }
    const duration = await probeDuration(path.join(root, 'artifacts', 'clean-walkthrough.mp4'));
    check(duration !== null && duration >= 2, `walkthrough is at least 2 seconds (got ${duration})`);

    const inspirationHtml = await readFile(path.join(root, 'samples/inspiration.html'), 'utf8');
    const inspirationPreview = firstJson(await call(client, 'publish_preview', { html: inspirationHtml, title: 'North Oven' }));
    const inspiration = firstJson(await call(client, 'extract_inspiration', { previewId: inspirationPreview.id }));
    const inspirationTokens = inspiration.tokens as {
      surface: string;
      ink: string;
      accent: string | null;
      displayFamily: string | null;
      bodyFamily: string | null;
      h1ToBodyRatio: number | null;
      radius: string;
      density: string;
    };
    check(inspiration.kind === 'inspiration-brief', 'extract_inspiration returns a vibe brief');
    check(String(inspiration.warning).toLowerCase().includes('do not copy'), 'inspiration brief says not to copy');
    check(inspirationTokens.surface === '#f4f0e6', `inspiration surface is the fixture paper (${inspirationTokens.surface})`);
    check(inspirationTokens.ink === '#1e1a16', `inspiration ink is the fixture ink (${inspirationTokens.ink})`);
    check(inspirationTokens.accent === '#6e2f1c', `inspiration accent is the link color (${inspirationTokens.accent})`);
    check(inspirationTokens.displayFamily === 'Iowan Old Style', `inspiration display family (${inspirationTokens.displayFamily})`);
    check(inspirationTokens.bodyFamily === 'Verdana', `inspiration body family (${inspirationTokens.bodyFamily})`);
    check(
      inspirationTokens.h1ToBodyRatio !== null && inspirationTokens.h1ToBodyRatio >= 3.5 && inspirationTokens.h1ToBodyRatio <= 4.5,
      `inspiration type ratio is about 4 (${inspirationTokens.h1ToBodyRatio})`,
    );
    check(inspirationTokens.radius === 'sharp', `inspiration radius is sharp (${inspirationTokens.radius})`);
    check(inspirationTokens.density === 'airy', `inspiration density is airy (${inspirationTokens.density})`);

    for (const blocked of ['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'http://10.0.0.1/']) {
      const rejected = await call(client, 'extract_inspiration', { url: blocked });
      check(rejected.isError === true, `extract_inspiration blocks ${blocked}`);
    }

    const roaster = firstJson(
      await call(client, 'create_design_system', {
        brief: 'neighborhood coffee roaster',
        layout: 'editorial',
        typography: 'editorial-serif',
        color_temperature: 'warm',
      }),
    );
    const utility = firstJson(
      await call(client, 'create_design_system', {
        brief: 'indie iOS utility',
        layout: 'dense-tool',
        typography: 'technical-mono',
        color_temperature: 'dark-studio',
      }),
    );
    check(roaster.kind === 'design-system' && utility.kind === 'design-system', 'create_design_system returns a system');
    check(String(roaster.css).includes(':root {') && String(utility.css).includes(':root {'), 'both systems include a :root block');
    check(String(roaster.css) !== String(utility.css), 'the two systems are not the same CSS');
    check(
      (roaster.axes as { layout: string }).layout !== (utility.axes as { layout: string }).layout,
      'the two systems use different layouts',
    );
    check(
      (roaster.fonts as { display: string }).display !== (utility.fonts as { display: string }).display,
      'the two systems use different display families',
    );
    check(
      (roaster.tokens as { paper: string }).paper !== (utility.tokens as { paper: string }).paper,
      'the two systems use different paper colors',
    );
    for (const [name, system] of [
      ['roaster', roaster],
      ['utility', utility],
    ] as const) {
      const tokens = system.tokens as { paper: string; ink: string; muted: string; accent: string };
      const contrast = system.contrast as { passesAa: boolean; inkOnPaper: number; mutedOnPaper: number; accentOnPaper: number };
      check(contrast.passesAa === true, `${name} reports WCAG AA`);
      check(contrastRatio(tokens.ink, tokens.paper) >= 4.5, `${name} ink/paper is at least 4.5:1`);
      check(contrastRatio(tokens.muted, tokens.paper) >= 4.5, `${name} muted/paper is at least 4.5:1`);
      check(contrastRatio(tokens.accent, tokens.paper) >= 4.5, `${name} accent/paper is at least 4.5:1`);
      check(contrast.inkOnPaper >= 4.5 && contrast.mutedOnPaper >= 4.5 && contrast.accentOnPaper >= 4.5, `${name} reported ratios clear AA`);
      for (const color of [tokens.paper, tokens.ink, tokens.muted, tokens.accent]) {
        check(!isSlopColor(color), `${name} color ${color} is not a purple/cyan/pink slop hue`);
      }
    }

    const shortcutOnly = firstJson(await call(client, 'create_design_system', { shortcut: 'editorial-warm-paper' }));
    check((shortcutOnly.fonts as { display: string }).display === 'Fraunces', 'shortcut seeds the preset type');
    check((shortcutOnly.tokens as { paper: string }).paper === '#f4f0e6', 'shortcut seeds the preset paper');
    const overridden = firstJson(
      await call(client, 'create_design_system', {
        shortcut: 'editorial-warm-paper',
        color_temperature: 'dark-studio',
        typography: 'technical-mono',
      }),
    );
    check((overridden.tokens as { paper: string }).paper !== '#f4f0e6', 'an explicit axis leaves the preset');
    check((overridden.fonts as { display: string }).display === 'IBM Plex Sans', 'an explicit type axis replaces the shortcut face');

    const poisoned = firstJson(
      await call(client, 'create_design_system', {
        brief: 'neighborhood coffee roaster',
        layout: 'editorial',
        typography: 'editorial-serif',
        color_temperature: 'warm',
        reference_tokens: { accent: '#7c3aed', surface: '#f4f0e6', ink: '#1e1a16' },
      }),
    );
    check(!isSlopColor((poisoned.tokens as { accent: string }).accent), 'a purple reference accent is not kept');

    const principlesAgain = await client.readResource({ uri: 'webdesign://principles' });
    const principlesAgainText = principlesAgain.contents.map((item) => ('text' in item ? item.text : '')).join('\n');
    check(principlesAgainText.includes('create_design_system'), 'principles resource points at the composable system');

    const candidates = roaster.paletteCandidates as { accent: string; contrast: { passesAa: boolean } }[];
    check(Array.isArray(candidates) && candidates.length === 3, 'create_design_system returns 3 palette candidates');
    const missing = roaster.missingFacts as { items: { label: string }[] };
    check(Array.isArray(missing?.items) && missing.items.length > 0, 'a short roaster brief reports missing facts');
    const plan = roaster.sectionPlan as { sections: { pattern: string }[]; rules: string[] };
    check(Array.isArray(plan?.sections) && plan.sections.length >= 4, 'create_design_system includes a section plan');
    check(plan.sections.some((section) => section.pattern === 'data-proof'), 'section plan includes proof');
    check(
      plan.sections.some((section) => section.pattern === 'media-band' || section.pattern === 'feature-band'),
      'section plan includes a full-width band',
    );

    const briefFacts = firstJson(await call(client, 'collect_brief', { industry: 'construction' }));
    const requiredFacts = briefFacts.required as { label: string }[];
    check(
      requiredFacts.some((fact) => /license/i.test(fact.label)),
      'collect_brief asks a contractor for a license number',
    );
    const roofing = firstJson(await call(client, 'get_domain_conventions', { industry: 'roofing contractor' }));
    check(roofing.id === 'construction', `roofing maps to construction (got ${String(roofing.id)})`);
    const unknownIndustry = firstJson(await call(client, 'get_domain_conventions', { industry: 'underwater basket weaving' }));
    check(unknownIndustry.fallback === true, 'unknown industries fall back to the general pack');
    const planned = firstJson(await call(client, 'plan_sections', { layout: 'editorial', brief: 'neighborhood bakery' }));
    check(planned.kind === 'section-plan', 'plan_sections returns a plan');

    const badRefs = firstJson(
      await call(client, 'create_design_system', {
        brief: 'neighborhood coffee roaster',
        layout: 'editorial',
        typography: 'editorial-serif',
        color_temperature: 'warm',
        reference_urls: ['http://127.0.0.1/nope', 'http://169.254.169.254/latest/meta-data/'],
      }),
    );
    const referenceNotes = badRefs.referenceNotes as { ok: boolean }[];
    check(badRefs.kind === 'design-system', 'create_design_system still returns when reference URLs fail');
    check(referenceNotes.length === 2 && referenceNotes.every((note) => note.ok === false), 'each bad reference URL is reported and skipped');

    const rhythmHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Placeholder</title>
<style>body{font-family:Georgia,serif;background:#fff;color:#111;margin:24px}section{display:grid;grid-template-columns:8rem 1fr;gap:16px;margin:24px 0}a,button{display:inline-flex;min-width:44px;min-height:44px}</style>
</head><body>
<h1>Solutions for modern teams</h1>
<section><h2>One</h2><p>We design systems so you can ship faster. This isn't just software, it's a partnership.</p></section>
<section><h2>Two</h2><p>We craft workflows so you can stay aligned. Quality is not just a feature, it's a promise.</p></section>
<section><h2>Three</h2><p>We build platforms so you can grow revenue. Success is not just growth, it's a journey toward better outcomes for every stakeholder across the wider organization and the community around it.</p></section>
<p>Call 555-014-2200. Visit https://example.com. Lorem ipsum dolor sit amet. [Company Name] has been serving clients for a while. Licensed &amp; insured. Est.</p>
<p>Teams need clear tools for daily work and weekly plans. Staff want simple flows for routine jobs and shared tasks. Users like stable pages for common tasks and short notes. People ask short questions about basic plans and real limits. Clients need direct answers about core needs and next steps. Owners want plain language about real costs and time.</p>
</body></html>`;
    const rhythm = firstJson(await call(client, 'audit_page', { html: rhythmHtml }));
    const rhythmIds = new Set((rhythm.findings as { id: string }[]).map((finding) => finding.id));
    for (const id of ['placeholder', 'unbacked-claim', 'reversal', 'so-you-can', 'flat-rhythm', 'abstract-copy', 'generic-headline', 'section-repetition']) {
      check(rhythmIds.has(id), `audit catches ${id}`);
    }

    await writeFile(
      path.join(root, 'artifacts', 'audit-comparison.json'),
      JSON.stringify(
        {
          sloppy: { score: sloppyAudit.score, verdict: sloppyAudit.verdict, findingIds: [...sloppyIds] },
          clean: {
            score: cleanAudit.score,
            verdict: cleanAudit.verdict,
            summary: cleanAudit.summary,
            findings: cleanAudit.findings,
            measures: cleanAudit.measures,
          },
        },
        null,
        2,
      ),
    );

    const tasteSaved = firstJson(
      await call(client, 'record_taste_feedback', {
        sentiment: 'like',
        element: 'imagery',
        proposedRule: 'Use photographs of the actual job site with the city in the caption.',
        reason: 'Stock hard hats make every contractor site look like the same template.',
        scope: 'construction',
        sourceSite: 'a Boise roof',
      }),
    );
    check(
      tasteSaved.accepted === true && (tasteSaved.status === 'saved' || tasteSaved.status === 'reinforced'),
      `record_taste_feedback saves a concrete rule (${String(tasteSaved.status)})`,
    );
    const tasteVague = firstJson(
      await call(client, 'record_taste_feedback', {
        sentiment: 'dislike',
        element: 'general',
        proposedRule: 'looks bad',
        reason: 'I do not like the overall vibe.',
        scope: 'global',
      }),
    );
    check(tasteVague.accepted === false && tasteVague.status === 'rejected', 'record_taste_feedback rejects a vague note');
    const tasteProfile = firstJson(await call(client, 'get_taste_profile', { industry: 'roofing' }));
    const tasteProfileRules = tasteProfile.rules as { proposedRule: string }[];
    check(
      tasteProfileRules.some((rule) => rule.proposedRule.includes('job site')),
      'get_taste_profile returns the construction rule for a roofing alias',
    );
    const tasteSystem = firstJson(
      await call(client, 'create_design_system', {
        brief: 'residential roofing contractor in Boise',
        layout: 'asymmetric-split',
        typography: 'display-bold',
        color_temperature: 'warm',
      }),
    );
    const injected = tasteSystem.tasteRules as { rule: string; scope: string }[];
    check(
      injected.some((rule) => rule.scope === 'construction' && rule.rule.includes('job site')),
      'create_design_system injects the matching taste rule',
    );
    const tasteAudit = firstJson(await call(client, 'audit_page', { html: cleanHtml }));
    const tasteChecks = tasteAudit.tasteChecks as { rule: string }[];
    check(
      Array.isArray(tasteChecks) && tasteChecks.some((check) => check.rule.includes('job site')),
      'audit_page includes active taste checks',
    );

    await client.close();
  } finally {
    child.kill('SIGTERM');
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log('\nall checks passed');
}

function probeDuration(file: string): Promise<number | null> {
  return new Promise((resolve) => {
    const probe = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
    let stdout = '';
    probe.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    probe.on('error', () => resolve(null));
    probe.on('close', () => {
      const value = Number(stdout.trim());
      resolve(Number.isFinite(value) ? value : null);
    });
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
