# Web Design MCP

A small [Model Context Protocol](https://modelcontextprotocol.io) server for designing a simple, specific website and keeping generic AI design out of it. The same tools run for Grok, Claude, ChatGPT, and Cursor. Nothing here calls a paid model API.

It gives a model a composable design system (the five themes are shortcuts, not a ceiling), a set of design principles, a Playwright audit (slop tells plus measurable type, contrast, and touch targets), inspiration briefs from real computed styles, a live HTML preview, desktop and mobile screenshots, and an mp4 walkthrough with keyframe stills.

## Tools

| Tool | What it does |
| --- | --- |
| `list_themes` | Five shortcuts: Editorial Warm Paper, Swiss Minimal, Dark Technical Studio, Tactile Craft, Coastal Ledger. Each maps to layout, type, and color axes. |
| `get_theme` | Tokens, CSS, anti-patterns, and the `create_design_system` axes for one shortcut. |
| `get_design_principles` | Practical rules by topic: `typography`, `hierarchy`, `layout`, `color`, `mobile`, or `all`. |
| `extract_inspiration` | Computed-style vibe brief from a public URL, or from a `previewId`. Not a clone. Blocks private, loopback, and metadata hosts. |
| `collect_brief` | Required and recommended real-world facts for an industry or a free-text brief. Ask for these. Do not invent them. |
| `get_domain_conventions` | Hand-curated visual, section, proof, photo, type, and palette cues for ten verticals, with aliases and a general fallback. |
| `plan_sections` | An open-canvas section order: varied rhythm, one full-width band, one proof section, a client-specific hero, and a box budget of two visible cards. |
| `record_taste_feedback` | Save a reusable like/dislike rule. Vague notes and one-off copy edits are rejected. Repeats reinforce. Contradictions return a conflict id. |
| `get_taste_profile` | Approved taste rules, sorted by weight. Filter by industry, scope, or element. `removeRuleId` deletes one. |
| `create_design_system` | Fresh `:root` tokens from a brief plus layout, typography, and color temperature. OKLCH palette candidates, a font pairing, an open-canvas section plan, a posture (box budget, hero, type, optional taste motifs), missing facts, and saved taste rules. Optional shortcut, reference tokens, and up to three `reference_urls`. WCAG AA checked. |
| `publish_preview` | Saves HTML and returns a live URL plus an audit summary. |
| `audit_page` | Scores a page 0–100. Checks slop tells, measured principles, bordered-card density, and stray micro-labels. A boxy or label-cluttered page cannot score 100. Includes saved taste rules. Likes are optional motifs and do not change the score. |
| `screenshot_page` | Desktop 1440×900 and mobile 390×844, above the fold and full page. URLs, inline PNGs, and a critique rubric for the vision model. |
| `record_walkthrough` | Scrolls the page, hovers nav, opens a disclosure when one exists. Returns an mp4 URL and 5 keyframe PNGs. Desktop video is capped at 1280×720. |

Resources: `webdesign://guidelines`, `webdesign://principles`, `webdesign://taste`. Prompt: `design-a-page`.

Taste is a file, `DATA_DIR/taste-profile.json`, not a model call. `record_taste_feedback` keeps rules that name a design move (type, color, alignment, spacing, imagery). It drops "looks bad" and one-off edits such as a phone-number change. The same rule on the same scope and element increases `weight`. An opposite rule returns `status: "conflict"` until you pass `replaceRuleId`. `create_design_system` applies global rules plus the brief’s industry. Dislikes are guardrails. Likes are optional motifs: use at most one that fits this client, and rotate. `audit_page` echoes them as `tasteChecks` without adding them to the score.

`SKILL.md` is the same guidance in a portable skill file, for a client that does not load MCP resources.

The audit flags purple/indigo-to-cyan/pink gradients, neon glow, glassmorphism, emoji feature cards, bordered or filled cards beyond a budget of two (a form does not count, and one featured block is the intended use; a grid of stat, feature, price, or project cards is not), stray micro-labels (tiny uppercase eyebrows, `01 /` kickers, corner tags), default Times, broken images, overflow at 390 and 1440, WCAG contrast on computed colors, body lines wider than 80ch (target 55–75), a weak H1-to-body ratio, more than two font families, controls under 44px, filler phrases (`delve`, `elevate`, `unleash`, `seamlessly`, `game-changer`, and the rest of the list in `SKILL.md`), fake “Sarah J., CEO at TechCorp” quotes, em-dash stacks, empty headlines, placeholder copy (555 numbers, example.com, lorem ipsum, bracket tokens), unbacked “licensed & insured” or “Est.” claims, AI cadence (reversals, “so you can”, flat sentence length, abstract sections, competitor-swap headlines), and three sections that share one DOM structure. Three to five extra cards, or three to five stray labels, is a medium finding (7 points), so the page cannot score 100. Six or more cards, two card groups, six labels, or four numbered kickers is a high finding and blocks `ship`.

`ship` means 85 or higher and no high-severity finding. Under 60 is `reject`.

## Run it locally

Node 20 or newer, ffmpeg (for walkthroughs), and Playwright’s Chromium.

```bash
npm install
npx playwright install chromium
npm run build
npm start
```

The HTTP server listens on `http://127.0.0.1:8787`.

- `POST /mcp` is the Streamable HTTP endpoint (stateless JSON responses).
- `GET /preview/:id` serves a saved page.
- `GET /media/:filename` serves a PNG or mp4.
- `GET /health` is an open health check.

Previews and media are not behind auth, so a browser and the model can open them. Do not put private HTML on a public host without a network restriction.

Stdio, for Claude Desktop and Cursor:

```bash
npm run start:stdio
```

Useful environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address. Use `0.0.0.0` in a container. |
| `PORT` | `8787` | HTTP port. |
| `PUBLIC_BASE_URL` | derived from host and port | Prefix for preview and media links. Set this to the public origin when you deploy. |
| `DATA_DIR` | `./data` | Where previews and media are stored. Swap the storage class later for R2 or S3. |
| `BEARER_TOKEN` | unset | If set, `POST /mcp` requires `Authorization: Bearer …`. |
| `ALLOWED_HOSTS` | unset | Optional DNS-rebinding allowlist. Loopback binds already restrict Host to localhost. |

Auth is a single `AuthProvider` interface. Bearer tokens are the v1 check for solo private use. An OAuth 2.1 resource server can implement the same method later without changing the routes. ChatGPT’s connector and Grok’s custom connector speak OAuth, not a static bearer, so leave `BEARER_TOKEN` unset for those until that layer exists. Cursor and the xAI API can send the bearer header today.

`npm run dev` runs the TypeScript directly. `npm run test:unit` checks palettes, fonts, briefs, conventions, section plans, copy audits, and the box-budget and micro-label scores. The open-canvas and boxy HTML fixtures launch Chromium. `npm run test:e2e` builds nothing by itself; run `npm run build` first. `npm test` runs both. The end-to-end test publishes `samples/sloppy.html` and `samples/clean.html`, checks the audit both ways, and writes screenshots plus a walkthrough under `artifacts/`.

## Connect a client

The protocol is standard MCP over stdio or Streamable HTTP at `/mcp`. Tool inputs are flat JSON Schema (objects, strings, enums), which is what these clients actually call reliably.

### Cursor

Project file `.cursor/mcp.json`, or `~/.cursor/mcp.json` for every project. Stdio:

```json
{
  "mcpServers": {
    "web-design": {
      "command": "node",
      "args": ["/absolute/path/to/web-design-mcp/dist/index.js", "stdio"]
    }
  }
}
```

Remote, after `npm start`:

```json
{
  "mcpServers": {
    "web-design": {
      "url": "http://127.0.0.1:8787/mcp",
      "headers": { "Authorization": "Bearer ${env:WEB_DESIGN_TOKEN}" }
    }
  }
}
```

Omit `headers` when `BEARER_TOKEN` is unset. Pick Grok, Claude, or another model in the chat; Cursor passes the same tools through.

### Claude Desktop (stdio)

Settings → Developer → Edit Config. On macOS the file is `~/Library/Application Support/Claude/claude_desktop_config.json`. On Windows it is `%APPDATA%\Claude\claude_desktop_config.json`. On Linux it is `~/.config/Claude/claude_desktop_config.json`.

```json
{
  "mcpServers": {
    "web-design": {
      "command": "node",
      "args": ["/absolute/path/to/web-design-mcp/dist/index.js", "stdio"]
    }
  }
}
```

Quit and reopen Claude. Use an absolute path.

### Claude on the web, and remote Claude Desktop

Custom connectors need a public HTTPS URL. Deploy the container (or tunnel a local process), then in Claude: Customize → Connectors → Add custom connector, and paste `https://your-host/mcp`. Leave the token unset unless you have added OAuth. Local stdio servers configured in the desktop file are not available on claude.ai.

### ChatGPT

ChatGPT connects to remote MCP servers over Streamable HTTP. It does not launch a stdio process, and it does not send a static bearer token (OAuth only).

1. Deploy so `https://your-host/mcp` is reachable, with `BEARER_TOKEN` unset.
2. In ChatGPT: Settings → Plugins → MCPs (wording varies) → Add MCP server.
3. Choose Streamable HTTP and paste the `/mcp` URL. Choose no authentication.

A laptop process is not reachable from OpenAI. A tunnel works for a prototype. Do not expose pages you would not want public.

### Grok

On grok.com: [grok.com/connectors](https://grok.com/connectors) → New Connector → Custom. Transport: Streamable HTTP. Server URL: `https://your-host/mcp`. Grok calls the server from xAI’s network, so localhost is rejected. Authentication: none, until an OAuth 2.1 layer is added. Custom connectors require the server to be on the public internet; a free tunnel is enough for a prototype.

For the xAI API, pass the server as a remote MCP tool. The `authorization` field is the bearer token when you have set `BEARER_TOKEN`:

```json
{
  "tools": [
    {
      "server_url": "https://your-host/mcp",
      "server_label": "web-design",
      "server_description": "Themes, design principles, anti-slop audit, previews, screenshots, and walkthroughs.",
      "authorization": "<BEARER_TOKEN value, or omit the field>"
    }
  ]
}
```

The API accepts Streamable HTTP. See [xAI’s remote MCP tools](https://docs.grok.com/developers/tools/remote-mcp).

### A prompt that uses the tools

Ask for a page, not a vibe:

> Design a one-page site for a twelve-seat supper club on Belmont in Portland. Use get_design_principles and the Editorial Warm Paper theme. Publish it, fix the audit until it ships, then screenshot desktop and mobile.

Or invoke the `design-a-page` prompt with that brief.

## Docker

The `Dockerfile` is meant for a small Fly.io or Railway service, including Railway’s Free plan (512MB–1GB RAM). It installs ffmpeg and Playwright’s Chromium. It does not declare a Docker `VOLUME` (Railway rejects that directive). Set `DATA_DIR=/data` and mount storage yourself if you want the files to outlive the container. Walkthroughs are transcoded with libx264 `ultrafast`, one thread, and desktop output capped at 1280×720 so the encode is less likely to be killed for memory. Chromium still wants most of that RAM once a page opens. This repo does not deploy anything.

```bash
docker build -t web-design-mcp .
docker run --rm -p 8080:8080 -e PUBLIC_BASE_URL=http://127.0.0.1:8080 -v web-design-data:/data web-design-mcp
```

Set `PUBLIC_BASE_URL` to the origin browsers will use, and set `BEARER_TOKEN` if the client can send it (Cursor, xAI API). The data volume holds previews and media. Storage is a `Storage` interface in `src/storage.ts`; a later R2 or S3 class can replace `LocalDiskStorage` without changing the tools.

## Samples

- `samples/clean.html` is Hearth Table, an editorial page that should audit as `ship`.
- `samples/sloppy.html` is a gradient, glass, glow, emoji-card page with filler copy. It should audit as `reject`, and the finding ids cover every tell listed above.

`artifacts/` after `npm run test:e2e` holds the clean page’s desktop and mobile screenshots, the mp4 walkthrough, keyframes, and `audit-comparison.json`.

## Layout

```
src/index.ts        stdio or HTTP entry
src/server.ts       tools, resources, prompt
src/http.ts         /mcp, /preview/:id, /media/:filename
src/audit.ts        score and Playwright pass
src/audit-dom.ts    in-page measurements
src/themes.ts       five presets
src/principles.ts   design principles
src/storage.ts      local data directory
```

Screenshots and the walkthrough use headless Chromium. The walkthrough is recorded as WebM and transcoded to H.264 mp4 with ffmpeg so it plays in a normal browser. Keyframe PNGs are returned inline because many clients cannot watch a video inside a tool result.
