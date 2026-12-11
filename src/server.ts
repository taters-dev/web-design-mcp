import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { assembleHtml } from './assemble.js';
import { auditTarget, type AuditReport } from './audit.js';
import { getDomainConventions } from './conventions.js';
import { createDesignSystem, COLOR_TEMPERATURES, LAYOUTS, TYPOGRAPHY } from './design-system.js';
import { collectBrief } from './facts.js';
import { guidelinesMarkdown } from './guidelines.js';
import { extractFromPreviewHtml, extractFromPublicUrl } from './inspiration.js';
import { planSections } from './sections.js';
import { getTasteProfile, recordTasteFeedback, TASTE_ELEMENTS, tasteCheckLines } from './taste.js';
import { captureScreenshots, recordWalkthrough } from './media.js';
import { assertHttpUrl, type RenderTarget } from './page.js';
import { principlesFor, principlesMarkdown, type PrincipleQuery } from './principles.js';
import { createPublicUrls, previewKey, type Storage } from './storage.js';
import { getTheme, listThemes, themeSummary } from './themes.js';
import { randomBytes } from 'node:crypto';

export interface ServerDeps {
  storage: Storage;
  publicBaseUrl: string;
  version: string;
  dataDir?: string;
}

type ToolContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

type ToolResult = {
  content: ToolContent[];
  isError?: boolean;
};

const TOPICS = ['typography', 'hierarchy', 'layout', 'color', 'mobile', 'all'] as const;

function fail(message: string): ToolResult {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function jsonResult(value: unknown, images: { label: string; base64: string }[] = []): ToolResult {
  const content: ToolContent[] = [{ type: 'text', text: JSON.stringify(value, null, 2) }];
  for (const image of images) {
    content.push({ type: 'text', text: image.label });
    content.push({ type: 'image', data: image.base64, mimeType: 'image/png' });
  }
  return { content };
}

async function guard(run: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await run();
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Unknown error');
  }
}

function textArg(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function createId(): string {
  return randomBytes(6).toString('hex');
}

function assertPreviewId(id: string): string {
  if (!/^[a-f0-9]{8,32}$/.test(id)) throw new Error(`Unknown preview id "${id}".`);
  return id;
}

export function createMcpServer(deps: ServerDeps): McpServer {
  const urls = createPublicUrls(deps.publicBaseUrl);
  const server = new McpServer(
    { name: 'web-design', version: deps.version, title: 'Web Design' },
    {
      instructions: [
        'Design a specific page, not a generic template.',
        'Before writing HTML, call get_design_principles with topic "all", collect_brief, get_domain_conventions, and create_design_system. The five themes are shortcuts: pass one as shortcut, then change an axis.',
        'When the user did not give a reference site, pass 1–2 real public URLs in that industry as reference_urls.',
        'Do not invent licenses, years, projects, phone numbers, or quotes. Ask for the facts collect_brief marks as missing.',
        'When the user reacts to a design, distill a reusable rule and call record_taste_feedback. Vague notes and one-off copy edits are rejected. Contradictions return a conflict id; pass replaceRuleId only after the user confirms.',
        'Publish with publish_preview, then fix every high audit finding until the verdict is "ship".',
        'Use at most two font families, a 55–75 character body measure, one accent for one action, and 44px touch targets.',
        'Do not use purple-to-cyan gradients, glassmorphism, neon glow, emoji feature grids, or filler copy (delve, elevate, unleash, seamlessly, game-changer).',
      ].join(' '),
    },
  );

  server.registerTool(
    'list_themes',
    {
      title: 'List themes',
      description:
        'List five shortcut presets. Each one is a starting point for create_design_system, not the only legal look. Change at least one axis for a new page.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => jsonResult({ themes: listThemes().map(themeSummary) }),
  );

  server.registerTool(
    'get_theme',
    {
      title: 'Get theme',
      description:
        'Return one shortcut preset: tokens, CSS, anti-patterns, and the create_design_system axes it maps to. Change an axis instead of reusing the preset as-is.',
      inputSchema: {
        themeId: z.string().describe('Theme id from list_themes, such as editorial-warm-paper'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ themeId }) => {
      const theme = getTheme(themeId);
      if (!theme) return fail(`Unknown theme "${themeId}". Call list_themes for the ids.`);
      return jsonResult({
        ...themeSummary(theme),
        variablesCss: theme.variablesCss,
        css: theme.css,
      });
    },
  );

  server.registerTool(
    'extract_inspiration',
    {
      title: 'Extract inspiration',
      description:
        'Read a page’s computed styles and return a vibe brief: surface, ink, accent, type, scale, radius, density, and layout cues. Does not return copy or a cloneable stylesheet. Pass a public url, or a previewId for a page this server saved. Private, loopback, and metadata hosts are rejected.',
      inputSchema: {
        url: z.string().max(2000).optional().describe('Public http(s) URL. Loopback and metadata addresses are blocked.'),
        previewId: z
          .string()
          .optional()
          .describe('Preview id from publish_preview. The only way to inspect a local page.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args) =>
      guard(async () => {
        const url = textArg(args.url);
        const previewId = textArg(args.previewId);
        if (Boolean(url) === Boolean(previewId)) {
          throw new Error('Pass exactly one of url or previewId.');
        }
        if (previewId) {
          const stored = await deps.storage.get(previewKey(assertPreviewId(previewId)));
          if (!stored) throw new Error(`No preview "${previewId}". Publish one with publish_preview first.`);
          return jsonResult(await extractFromPreviewHtml(stored.body.toString('utf8'), previewId));
        }
        return jsonResult(await extractFromPublicUrl(url ?? ''));
      }),
  );

  server.registerTool(
    'create_design_system',
    {
      title: 'Create design system',
      description:
        'Build a fresh token set from a brief and three axes: layout, typography, and color_temperature. The posture is open-canvas editorial: a box budget of two visible cards (a form does not count), a client-specific hero, confident type without stray kickers, and taste likes treated as optional motifs. Optional shortcut (a theme id) seeds omitted axes. Returns :root CSS, a Google font pairing, three palette candidates, a section plan, missing facts, saved taste rules, and anti-slop guardrails. Approved taste rules in DATA_DIR are applied automatically for global scope plus the brief’s industry. Contrast is WCAG AA. When the user did not supply a reference, pass 1–2 real public sites in this industry as reference_urls so the palette and type are blended from them. Optional reference_tokens (from extract_inspiration) nudge color and rhythm without cloning the site.',
      inputSchema: {
        brief: z.string().max(400).optional().describe('What the site is, such as "neighborhood coffee roaster"'),
        layout: z
          .enum(LAYOUTS)
          .optional()
          .describe('editorial, asymmetric-split, dense-tool, single-column-showcase, or directory-grid'),
        typography: z
          .enum(TYPOGRAPHY)
          .optional()
          .describe('editorial-serif, swiss-grotesk, technical-mono, humanist-warm, or display-bold'),
        color_temperature: z
          .enum(COLOR_TEMPERATURES)
          .optional()
          .describe('warm, cool, neutral, dark-studio, or high-contrast'),
        shortcut: z
          .string()
          .max(80)
          .optional()
          .describe('Theme id from list_themes. Fills any axis you omit. Override axes to leave the preset.'),
        reference_tokens: z
          .object({
            surface: z.string().optional().describe('Background hex from extract_inspiration'),
            ink: z.string().optional().describe('Text hex'),
            muted: z.string().optional().describe('Secondary text hex'),
            accent: z.string().optional().describe('Action color hex'),
            displayFamily: z.string().optional().describe('Observed display family. Not copied when typography is set.'),
            bodyFamily: z.string().optional().describe('Observed body family. Not copied when typography is set.'),
            h1ToBodyRatio: z.number().optional().describe('Observed H1-to-body ratio'),
            radius: z.enum(['sharp', 'subtle', 'rounded']).optional(),
            density: z.enum(['airy', 'balanced', 'compact']).optional(),
          })
          .optional()
          .describe('Optional vibe tokens from extract_inspiration. Explicit tokens win over reference_urls.'),
        reference_urls: z
          .array(z.string().max(2000))
          .max(3)
          .optional()
          .describe(
            'Up to 3 public http(s) URLs. When the user did not name a reference, pass 1–2 real sites in this industry. Each is read with extract_inspiration. A URL that fails is skipped.',
          ),
        seed: z
          .string()
          .max(80)
          .optional()
          .describe('Optional extra seed. Use it when you want a different palette or font draw than the last one.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args) =>
      guard(async () =>
        jsonResult(
          await createDesignSystem({
            brief: args.brief,
            layout: args.layout,
            typography: args.typography,
            colorTemperature: args.color_temperature,
            shortcut: args.shortcut,
            referenceTokens: args.reference_tokens,
            referenceUrls: args.reference_urls,
            seed: args.seed,
            dataDir: deps.dataDir,
          }),
        ),
      ),
  );

  server.registerTool(
    'record_taste_feedback',
    {
      title: 'Record taste feedback',
      description:
        'Save one reusable design rule to the taste profile after the user reacts to a page. sentiment is like or dislike. proposedRule is a concrete design move, not a vibe and not a one-off content edit. Vague notes are rejected. A rule that repeats a saved one is reinforced. A direct contradiction returns status "conflict" and conflictingRuleId; pass replaceRuleId only after the user confirms the replacement.',
      inputSchema: {
        sentiment: z.enum(['like', 'dislike']).describe('Whether the user wants this practice repeated or stopped'),
        element: z.enum(TASTE_ELEMENTS).describe('hero, typography, color, spacing, navigation, imagery, pacing, copy, layout, or general'),
        proposedRule: z
          .string()
          .min(1)
          .max(400)
          .describe('Actionable design rule, such as "Keep the hero left-aligned with a rust accent."'),
        reason: z.string().min(1).max(600).describe('Why the user liked or disliked it'),
        scope: z
          .string()
          .min(1)
          .max(80)
          .describe('global, or an industry such as construction, saas, or b2b-consulting'),
        sourceSite: z.string().max(300).optional().describe('Optional URL or name of the page that prompted the note'),
        replaceRuleId: z
          .string()
          .max(40)
          .optional()
          .describe('Set this to the conflictingRuleId from a previous conflict response to replace that rule'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) =>
      guard(async () =>
        jsonResult(
          await recordTasteFeedback({
            sentiment: args.sentiment,
            element: args.element,
            proposedRule: args.proposedRule,
            reason: args.reason,
            scope: args.scope,
            sourceSite: args.sourceSite,
            replaceRuleId: args.replaceRuleId,
            dataDir: deps.dataDir,
          }),
        ),
      ),
  );

  server.registerTool(
    'get_taste_profile',
    {
      title: 'Get taste profile',
      description:
        'Return approved taste rules, sorted by weight and recency. Filter with industry (that industry plus global), scope (exact), or element. Pass removeRuleId to delete one rule when taste shifts.',
      inputSchema: {
        industry: z.string().max(80).optional().describe('Industry id or alias. Returns that industry plus global rules.'),
        scope: z.string().max(80).optional().describe('Exact scope, such as global or construction. Overrides industry.'),
        element: z.enum(TASTE_ELEMENTS).optional().describe('Only rules for this element'),
        removeRuleId: z.string().max(40).optional().describe('Delete this rule id, then return the profile'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) =>
      guard(async () =>
        jsonResult(
          await getTasteProfile({
            dataDir: deps.dataDir,
            industry: args.industry,
            scope: args.scope,
            element: args.element,
            removeRuleId: args.removeRuleId,
          }),
        ),
      ),
  );

  server.registerTool(
    'collect_brief',
    {
      title: 'Collect brief facts',
      description:
        'Given an industry or a free-text brief, return the real-world facts to collect before designing. Required facts should be asked for or left out. Do not invent them.',
      inputSchema: {
        industry: z
          .string()
          .min(1)
          .max(400)
          .describe('Industry id or a free-text brief, such as "construction" or "residential roofing in Boise"'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ industry }) => jsonResult(collectBrief(industry)),
  );

  server.registerTool(
    'get_domain_conventions',
    {
      title: 'Get domain conventions',
      description:
        'Hand-curated visual vocabulary, section types, proof, photography, and type/palette cues for a vertical. Fuzzy aliases are matched. Unknown industries get a general pack.',
      inputSchema: {
        industry: z
          .string()
          .min(1)
          .max(400)
          .describe('Industry id or alias, such as construction, saas, "roofing contractor", or healthcare'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ industry }) => jsonResult(getDomainConventions(industry)),
  );

  server.registerTool(
    'plan_sections',
    {
      title: 'Plan sections',
      description:
        'Plan an open-canvas page: varied section rhythm, one full-width band, one proof section, and a hero composition chosen for this client (full-bleed atmospheric, asymmetric open canvas, multi-frame, or typographic poster). Includes a strict box budget and treats taste likes as optional motifs. create_design_system also returns a plan.',
      inputSchema: {
        brief: z.string().max(400).optional().describe('What the site is'),
        industry: z.string().max(200).optional().describe('Industry id or alias, if you already know it'),
        layout: z
          .enum(LAYOUTS)
          .optional()
          .describe('editorial, asymmetric-split, dense-tool, single-column-showcase, or directory-grid'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) =>
      jsonResult(planSections({ brief: args.brief, industry: args.industry, layout: args.layout })),
  );

  server.registerTool(
    'get_design_principles',
    {
      title: 'Get design principles',
      description:
        'Return practical web design principles for typography, hierarchy, layout, color, mobile, or all. Call this with topic "all" before designing a page.',
      inputSchema: {
        topic: z
          .enum(TOPICS)
          .describe('typography, hierarchy, layout, color, mobile, or all'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ topic }) => {
      const query = topic as PrincipleQuery;
      const principles = principlesFor(query);
      return jsonResult({
        topic: query,
        principles,
        markdown: principlesMarkdown(query),
      });
    },
  );

  server.registerTool(
    'audit_page',
    {
      title: 'Audit page',
      description:
        'Audit HTML for AI-slop tells and measurable design principles. Checks filler copy, placeholder and unbacked claims, AI cadence, repeated section structures, gradient/glow/glass/emoji-card slop, bordered or filled card density against a box budget of two, stray uppercase eyebrows and numbered kickers (01 /), broken images, default fonts, WCAG contrast, overflow at 390 and 1440, body line length, H1-to-body ratio, font-family count, and 44px touch targets. A boxy or label-cluttered page cannot score 100. The response includes activeTasteRules and tasteChecks. Likes are optional motifs, not extra score requirements. Pass exactly one of html, previewId, or url.',
      inputSchema: {
        html: z.string().optional().describe('Full HTML document or fragment to audit'),
        previewId: z.string().optional().describe('Id returned by publish_preview'),
        url: z.string().optional().describe('Absolute http(s) URL to audit'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args) => guard(async () => jsonResult(await auditFromArgs(deps, args))),
  );

  server.registerTool(
    'publish_preview',
    {
      title: 'Publish preview',
      description:
        'Save HTML as a live preview and run the anti-slop and design-principle audit. Returns the preview URL, score, verdict, and the fixes to make next. Optional css, js, title, and themeId.',
      inputSchema: {
        html: z.string().min(1).max(1_500_000).describe('Full HTML document or a body fragment'),
        css: z.string().max(500_000).optional().describe('Extra CSS. Appended after the theme'),
        js: z.string().max(500_000).optional().describe('Script inserted before </body>'),
        title: z.string().max(200).optional().describe('Document title'),
        themeId: z
          .string()
          .max(80)
          .optional()
          .describe('Theme id. Styles a fragment. On a full document, only CSS variables are added.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) =>
      guard(async () => {
        const assembled = assembleHtml({
          html: args.html,
          css: args.css,
          js: args.js,
          title: args.title,
          themeId: args.themeId,
        });
        const id = createId();
        await deps.storage.put(previewKey(id), assembled.html, 'text/html; charset=utf-8');
        const audit = await auditTarget({ kind: 'html', html: assembled.html });
        return jsonResult({
          id,
          url: urls.preview(id),
          title: args.title ?? null,
          themeId: assembled.theme?.id ?? null,
          audit: await auditPayload(deps, audit),
        });
      }),
  );

  server.registerTool(
    'screenshot_page',
    {
      title: 'Screenshot page',
      description:
        'Capture desktop 1440×900 and mobile 390×844 screenshots, above the fold and full page. Returns saved URLs, inline PNGs, and a critiqueRubric for the vision model: would an agency designer spot this as a template? Pass exactly one of html, previewId, or url.',
      inputSchema: {
        html: z.string().optional().describe('Full HTML document or fragment'),
        previewId: z.string().optional().describe('Id returned by publish_preview'),
        url: z.string().optional().describe('Absolute http(s) URL'),
        title: z.string().max(200).optional().describe('Title used when wrapping an HTML fragment'),
        themeId: z.string().max(80).optional().describe('Theme id used when wrapping an HTML fragment'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async (args) =>
      guard(async () => {
        const target = await resolveCaptureTarget(deps, urls, args);
        const shots = await captureScreenshots(target, deps.storage, urls);
        return jsonResult(
          {
            images: shots.images.map((image) => ({
              label: image.label,
              filename: image.filename,
              url: image.url,
              width: image.width,
              height: image.height,
            })),
            critiqueRubric: shots.critiqueRubric,
          },
          shots.images.map((image) => ({ label: image.label, base64: image.base64 })),
        );
      }),
  );

  server.registerTool(
    'record_walkthrough',
    {
      title: 'Record walkthrough',
      description:
        'Record an mp4 of the page: load, scroll top to bottom, and trigger a nav hover plus a disclosure or button when one exists. Returns a playable URL and 5 inline keyframe PNGs for clients that cannot watch video. Pass previewId or url.',
      inputSchema: {
        previewId: z.string().optional().describe('Id returned by publish_preview'),
        url: z.string().optional().describe('Absolute http(s) URL'),
        viewport: z
          .enum(['desktop', 'mobile'])
          .optional()
          .describe('Recording size. Defaults to desktop 1440×900.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async (args) =>
      guard(async () => {
        const target = await resolveCaptureTarget(deps, urls, args);
        const walk = await recordWalkthrough(target, deps.storage, urls, args.viewport ?? 'desktop');
        return jsonResult(
          {
            url: walk.url,
            filename: walk.filename,
            contentType: walk.contentType,
            durationSeconds: walk.durationSeconds,
            width: walk.width,
            height: walk.height,
            keyframes: walk.keyframes.map((frame) => ({
              label: frame.label,
              filename: frame.filename,
              url: frame.url,
              width: frame.width,
              height: frame.height,
            })),
            note: 'Open url to play the mp4. The keyframes below show the motion and states.',
          },
          walk.keyframes.map((frame) => ({ label: frame.label, base64: frame.base64 })),
        );
      }),
  );

  server.registerResource(
    'design-guidelines',
    'webdesign://guidelines',
    {
      title: 'Design and anti-slop guidelines',
      description: 'Anti-slop tells plus the practical design principles used by the audit.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.toString(),
          mimeType: 'text/markdown',
          text: guidelinesMarkdown(),
        },
      ],
    }),
  );

  server.registerResource(
    'design-principles',
    'webdesign://principles',
    {
      title: 'Design principles',
      description: 'Typography, hierarchy, layout, color, and mobile rules with the measures audit_page checks.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.toString(),
          mimeType: 'text/markdown',
          text: principlesMarkdown('all'),
        },
      ],
    }),
  );

  server.registerResource(
    'taste-profile',
    'webdesign://taste',
    {
      title: 'Taste profile',
      description: 'Approved taste rules saved from record_taste_feedback. Global rules and industry rules, sorted by weight.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const profile = await getTasteProfile({ dataDir: deps.dataDir });
      return {
        contents: [
          {
            uri: uri.toString(),
            mimeType: 'application/json',
            text: JSON.stringify(profile, null, 2),
          },
        ],
      };
    },
  );

  server.registerPrompt(
    'design-a-page',
    {
      title: 'Design a page',
      description: 'Brief a model to design one specific page, then publish, audit, and screenshot it.',
      argsSchema: {
        brief: z.string().describe('What the site is, who it is for, and the one action a visitor should take'),
        themeId: z.string().optional().describe('Theme id from list_themes. Omit to choose after listing themes.'),
      },
    },
    async ({ brief, themeId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: designPrompt(brief, themeId),
          },
        },
      ],
    }),
  );

  return server;
}

function designPrompt(brief: string, themeId?: string): string {
  const rules = principlesFor('all')
    .map((principle) => `- ${principle.rule}`)
    .join('\n');
  return [
    'Design one web page.',
    '',
    `Brief: ${brief}`,
    themeId
      ? `Shortcut: ${themeId}. Call create_design_system with that shortcut, then change at least one axis.`
      : 'Call create_design_system with a layout, typography, and color_temperature that fit the brief. A theme shortcut is optional.',
    '',
    'Workflow:',
    '1. Call get_design_principles with topic "all".',
    '2. Call collect_brief and get_domain_conventions. Ask for missing facts. Do not invent a license, a year, a project, or a quote.',
    '3. Call get_taste_profile. Obey dislikes. Treat likes as optional motifs: use at most one that fits this client, and do not stamp every like onto the page. If the user reacts to a page, call record_taste_feedback with a concrete design rule, not a vibe and not a one-off wording change.',
    '4. Call create_design_system. If the user did not give a reference, pass 1–2 real public URLs in this industry as reference_urls. Do not clone those sites. Read posture and sectionPlan.hero. Rotate the hero for the next client.',
    '5. Write a full HTML document with a doctype, viewport, and title, using the returned :root tokens and the section plan. Open canvas: whitespace, type, and hairline rules. Do not wrap every block in a card. Do not add eyebrow kickers or 01 / prefixes.',
    '6. Call publish_preview. Read tasteChecks as well as the score.',
    '7. Fix every high audit finding and publish again until the verdict is "ship".',
    '8. Call screenshot_page, look at the desktop and mobile images, and answer the critiqueRubric.',
    '9. Call record_walkthrough if the page scrolls or has something to open.',
    '',
    'Rules:',
    rules,
    '',
    'Do not use purple-to-cyan gradients, glass panels, neon glow, emoji feature cards, bordered cards around every stat or project, tiny uppercase eyebrows, numbered kickers, invented testimonials, or filler phrases (delve, elevate, unleash, seamlessly, game-changer, revolutionize, unlock the power, cutting-edge, supercharge). Be specific. Vary the hero.',
  ].join('\n');
}

async function auditPayload(deps: ServerDeps, audit: AuditReport) {
  const profile = await getTasteProfile({ dataDir: deps.dataDir });
  const tasteChecks = tasteCheckLines(profile.rules);
  return {
    score: audit.score,
    verdict: audit.verdict,
    summary: audit.summary,
    findings: audit.findings,
    measures: audit.measures,
    activeTasteRules: tasteChecks.map((check) => ({
      id: check.id,
      scope: check.scope,
      element: check.element,
      sentiment: check.sentiment,
      rule: check.rule,
      weight: check.weight,
    })),
    tasteChecks,
  };
}

async function auditFromArgs(
  deps: ServerDeps,
  args: { html?: string; previewId?: string; url?: string },
): Promise<Awaited<ReturnType<typeof auditPayload>>> {
  const target = await resolveAuditTarget(deps, args);
  const audit = await auditTarget(target);
  return auditPayload(deps, audit);
}

async function resolveAuditTarget(
  deps: ServerDeps,
  args: { html?: string; previewId?: string; url?: string; title?: string; themeId?: string },
): Promise<RenderTarget> {
  const html = textArg(args.html);
  const previewId = textArg(args.previewId);
  const url = textArg(args.url);
  const count = [html, previewId, url].filter(Boolean).length;
  if (count !== 1) throw new Error('Pass exactly one of html, previewId, or url.');
  if (previewId) {
    const stored = await deps.storage.get(previewKey(assertPreviewId(previewId)));
    if (!stored) throw new Error(`No preview "${previewId}". Publish one with publish_preview first.`);
    return { kind: 'html', html: stored.body.toString('utf8') };
  }
  if (url) {
    assertHttpUrl(url);
    return { kind: 'url', url };
  }
  const assembled = assembleHtml({ html: html ?? '', title: args.title, themeId: args.themeId });
  return { kind: 'html', html: assembled.html };
}

async function resolveCaptureTarget(
  deps: ServerDeps,
  urls: ReturnType<typeof createPublicUrls>,
  args: { html?: string; previewId?: string; url?: string; title?: string; themeId?: string },
): Promise<RenderTarget> {
  const html = textArg(args.html);
  const previewId = textArg(args.previewId);
  const url = textArg(args.url);
  const count = [html, previewId, url].filter(Boolean).length;
  if (count !== 1) throw new Error('Pass exactly one of html, previewId, or url.');
  if (previewId) {
    assertPreviewId(previewId);
    const stored = await deps.storage.get(previewKey(previewId));
    if (!stored) throw new Error(`No preview "${previewId}". Publish one with publish_preview first.`);
    return { kind: 'url', url: urls.preview(previewId) };
  }
  if (url) {
    assertHttpUrl(url);
    return { kind: 'url', url };
  }
  const assembled = assembleHtml({ html: html ?? '', title: args.title, themeId: args.themeId });
  return { kind: 'html', html: assembled.html };
}
