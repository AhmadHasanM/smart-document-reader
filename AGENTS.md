# AGENTS.md — Smart Document Reader

## Dev commands

```bash
pnpm install              # install all workspace deps
pnpm dev                  # starts Next.js (:3000) + wrangler (:8787) concurrently
pnpm build                # builds all packages in dependency order (turbo ^build)
pnpm typecheck            # requires build first (turbo: typecheck dependsOn ^build)
pnpm db:generate          # run from root — cd packages/shared && drizzle-kit generate
pnpm db:migrate:local     # apply D1 migrations locally
pnpm db:migrate           # apply D1 migrations to remote
```

## Monorepo structure

| Path | Package | Entrypoint | Type |
|------|---------|------------|------|
| `apps/web/` | `@smart-doc/web` | `app/layout.tsx` | Next.js 14 App Router |
| `apps/worker/` | `@smart-doc/worker` | `src/index.ts` | Hono + Cloudflare Worker |
| `packages/shared/` | `@smart-doc/shared` | `src/index.ts` | types, validators, constants, DB schema |
| `packages/ai/` | `@smart-doc/ai` | `src/index.ts` | OCR/extraction/confidence services |
| `packages/ui/` | `@smart-doc/ui` | `src/index.ts` | React components (Spinner, EmptyState, PageHeader) |

Build order: `shared` → `ai`, `ui` → `web`, `worker`. Turbo `^build` handles this automatically.

## Environment setup

Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill in:

```bash
GEMINI_OCR_API_KEY=your-gemini-ocr-api-key
GEMINI_EXTRACTION_API_KEY=your-gemini-extraction-api-key

Required for real AI processing — without these, OCR falls back to Tesseract (simulated) and extraction falls back to regex.

## Local development flow

```bash
pnpm install
pnpm dev
```

- **Frontend**: http://localhost:3000 (Next.js dev server)
- **Worker**: http://localhost:8787 (Wrangler dev server with Miniflare)
- D1, R2, Queue are all **simulated locally** via Miniflare — no remote infrastructure needed
- AI provider calls (Gemini, OpenRouter) go to real APIs, so internet is required

### Worker export

```ts
// apps/worker/src/index.ts
export default { fetch: app.fetch, queue: queueConsumer };
```

Both `fetch` (HTTP routes) and `queue` (processing pipeline consumer) are fully wired.

## Frontend routes

| Path | Page | Purpose |
|------|------|---------|
| `/` | `app/page.tsx` | Landing/home page |
| `/dashboard` | `app/dashboard/page.tsx` | Stats overview + recent documents |
| `/documents` | `app/documents/page.tsx` | Document list with search, filter, pagination |
| `/upload` | `app/upload/page.tsx` | File upload dropzone |
| `/review?documentId=` | `app/review/page.tsx` | Extraction review + edit form |
| `/export` | `app/export/page.tsx` | Document selection + CSV/Excel export |

## Worker API routes

| Method | Path | Handler | Purpose |
|--------|------|---------|---------|
| GET | `/health` | `health.route.ts` | Health check + timestamp |
| GET | `/health/db` | `health.route.ts` | D1 connectivity check |
| POST | `/upload/request` | `upload.route.ts` | Create document record + get upload URL |
| PUT | `/upload/:documentId/file` | `upload.route.ts` | Direct PUT upload to R2 |
| GET | `/documents` | `document.route.ts` | List with pagination, search, status filter |
| GET | `/documents/:id` | `document.route.ts` | Single document detail |
| GET | `/documents/:id/extraction` | `document.route.ts` | Extraction result with parsed JSON |
| DELETE | `/documents/:id` | `document.route.ts` | Delete document + R2 file |
| GET | `/documents/:id/status` | `document.route.ts` | Processing status + confidence |
| POST | `/documents/:id/process` | `document.route.ts` | Queue async processing via `waitUntil` |
| POST | `/documents/:id/process-direct` | `document.route.ts` | Process synchronously (inline) |
| GET | `/review/:documentId` | `review.route.ts` | Get extraction for review |
| PUT | `/review/:documentId` | `review.route.ts` | Update extraction + mark completed |
| POST | `/export` | `export.route.ts` | Download CSV or Excel (XLSX) file |

All routes return `ApiResponse` shape: `{ success, data?, error? }`.

Response helpers in `src/utils/response.ts`: `success()`, `paginated()`, `error()`.

`AppBindings` in `src/types.ts` defines bindings: `DB` (D1), `DOCUMENTS` (R2), `DOCUMENT_QUEUE` (Queue), `GEMINI_OCR_API_KEY`, `GEMINI_EXTRACTION_API_KEY`, `ENVIRONMENT`.

## AI provider flow

### OCR

Priority in `apps/worker/src/queue/handlers/ocr.handler.ts`:

1. **Gemini Flash 2.5 Vision API** (`GeminiOcrProvider`) — real API call, sends image as base64 inline data
2. **Tesseract** (fallback) — simulated, returns placeholder text

The `GeminiOcrProvider` in `packages/ai/src/ocr/providers.ts` sends the image buffer to `gemini-2.5-flash` with a text extraction prompt. Returns extracted text, confidence (hardcoded 0.92), and provider metadata.

`MistralOcrProvider` was removed — was dead code (never imported or used).

### Extraction / structuring

Priority in `packages/ai/src/extraction/index.ts` (`ExtractionService.extract()`):

1. **Gemini API** (`gemini-2.5-flash`) — real API call, extracts structured JSON directly
2. **OpenRouter** (`deepseek/deepseek-chat-v3-0324:free`) — real API call, fallback if Gemini fails
3. **Regex fallback** — simple key-value extraction from OCR text lines

The extraction prompt requests structured JSON with ~18 camelCase fields (vendor info, invoice details, line items, totals). Responses are parsed from the LLM output (strips markdown fences, finds JSON boundaries).

### Confidence scoring

In `apps/worker/src/queue/handlers/confidence.handler.ts` and `packages/ai/src/confidence/index.ts`:

- Weighted calculation: text extraction (20%), field extraction (35%), line items (25%), totals (20%)
- Field-level confidence scored per critical/important field
- Line items scored by presence of prices + descriptions
- Totals scored with penalties for missing subtotal/tax
- Overall confidence threshold for auto-completed vs review_required: **0.7**
- Document status set to `completed` (confidence >= 0.7) or `review_required` (< 0.7)

## Queue processing pipeline

`apps/worker/src/queue/pipeline.ts` — `processDocument()` orchestrates 6 ordered stages:

1. **validate** — check file type, size, R2 existence
2. **preprocess** — copy file to `processed/` key in R2
3. **ocr** — run OCR (Gemini → Tesseract)
4. **extraction** — structure OCR text (Gemini → OpenRouter → regex)
5. **confidence** — score and weight extraction quality
6. **persistence** — write extraction + line items to D1

Each stage logs to `processing_logs` table. On pipeline failure: document status set to `failed`, audit log written.

### Retry logic

In `apps/worker/src/queue/consumer.ts`:

- Max 3 attempts (`maxAttempts: 3`)
- 10-second retry delay (`message.retry({ delaySeconds: 10 })`)
- After exhaustion: `failedHandler` writes audit log, document marked `failed`, message acknowledged

## DB schema

Schema defined in `packages/shared/src/db/schema.ts` — 5 tables created via `ensureTables()` in `apps/worker/src/db/init.ts`:

| Table | Purpose |
|-------|---------|
| `documents` | Upload metadata, status tracking, confidence |
| `extractions` | OCR + AI extraction results (JSON in TEXT columns) |
| `line_items` | Individual invoice line items |
| `audit_logs` | User action trail (upload, delete, review_update, processing_failed) |
| `processing_logs` | Pipeline stage tracking (started/completed/failed) |

- Drizzle config: `packages/shared/drizzle.config.ts` — dialect=sqlite, driver=d1-http
- Raw migration SQL: `apps/worker/migrations/0001_initial.sql`
- JSON columns (`structured_data`, `confidence_scores`, `metadata`, `details`) stored as TEXT — parse with `JSON.parse()` after DB read

## Frontend conventions

- Path alias `@/` maps to `apps/web/` (configured in its `tsconfig.json` paths)
- API client is `lib/api.ts` — single `api` object with `.documents`, `.upload`, `.extraction`, `export_` namespaces
- TanStack Query in `app/providers.tsx`: staleTime=30s, retry=2, refetchOnWindowFocus=false
- Polling hook `useProcessingStatus`: polls every 2s while `processing`/`pending`, 30s otherwise
- Zustand stores in `stores/`: `document-store` (selection, upload queue), `ui-store` (sidebar, theme)
- UI components in `components/ui/` (shadcn-style with Radix primitives) and `components/shared/` (app-specific)

## Shared type boundaries

All types in `packages/shared/src/types/index.ts`, consumed by both frontend and backend:

- `Document`, `Extraction`, `LineItem`, `ConfidenceScores`
- `QueueMessage`, `OcrResult`, `ExtractionResult`, `StructuredInvoice`
- `ApiResponse<T>`, `PaginatedResponse<T>`
- `DocumentStatus`: `pending | processing | completed | failed | review_required`

## UI polish status

- Export page: CSV/Excel format selection, document multi-select, blob download with proper filename, loading state, error handling
- Document table: selection checkboxes, hover (`hover:bg-muted/50`), selected state (`bg-primary/10` + left border), bulk select all, clear selection
- Review page: inline editing, confidence display, processing status indicator, delete
- Dashboard: stat cards, recent documents list
- Upload: drag-and-drop dropzone, file type validation, progress indicator

## Known limitations

- **Tesseract OCR is simulated** — returns placeholder text instead of running real Tesseract.js
- **PDF preprocessing uses pdfjs-dist for page counting only** — no page splitting or image conversion yet (Gemini handles PDF natively for OCR)
- **No tests** — `pnpm test` runs turbo pipeline, but every package has `echo "No tests configured"` (CI gating missing)
- **No CI/CD** — no `.github/` workflows
- **wrangler.toml** has `database_id = "your-database-id-here"` — must be replaced with a real D1 database ID before remote deployment
- **No auth/authentication** — userId defaults to `'anonymous'` everywhere
- **No rate limiting** — API has no throttling

## Recommended next steps

1. Implement real Tesseract OCR in `TesseractOcrProvider.process()`
2. Add PDF page-to-image extraction for multi-page split OCR
3. Add test scripts to each package + CI workflow
4. Set up remote D1, R2, Queue and deploy to Cloudflare
5. Add authentication layer
6. Add rate limiting

## Deployment notes

- Worker secrets (`GEMINI_OCR_API_KEY`, `GEMINI_EXTRACTION_API_KEY`) set via `wrangler secret put`
- `wrangler.toml` has production and staging environments configured
- Production uses remote D1, R2, Queue — must create these resources first
- Frontend builds to static export via `next build`, deployable to Cloudflare Pages
