# Smart Document Reader

AI-powered document processing pipeline that extracts structured data from receipts, invoices, and financial documents using OCR and large language models. Built on Cloudflare Workers for edge-native execution with zero cold starts.

## Features

- **Multi-provider OCR** — Gemini Flash 2.5 Vision API with automatic fallback to Tesseract (simulated)
- **AI extraction** — Gemini 2.5 Flash structures unstructured OCR text into 18-field invoice/receipt schemas; regex fallback when API keys are absent
- **Multi-receipt splitting** — Single uploads containing multiple receipts are detected and split into separate structured records during extraction
- **Confidence scoring** — Weighted pipeline (text 20%, fields 35%, line items 25%, totals 20%) with `completed` / `review_required` thresholds
- **Human review workflow** — Inline editing of extraction results with confidence breakdown; reviewed documents marked complete with audit trail
- **CSV / JSON export** — Multi-document export with line-item flattening; supports multi-receipt documents
- **Real-time processing status** — Polling-based status indicator (2s during processing, 30s otherwise)
- **Edge-native storage** — Cloudflare D1 (relational), R2 (document blobs), Queues (async processing)
- **Provider abstraction** — OcrService registers providers by name and iterates a fallback chain; swap providers without pipeline changes

## Architecture overview

```
Upload → R2 → Queue → Validate → Preprocess → OCR → Extraction → Confidence → D1 → Review → Export
       ↑                          (Gemini → Tesseract)    (Gemini → Regex)              ↓
       └──────────────────────────────────────────────────────────────────────────── CSV / JSON
```

The system is a 6-stage pipeline orchestrated in a Cloudflare Queue consumer. Processing is fully asynchronous: files are uploaded directly to R2, then a queue message triggers the pipeline. Results are persisted to D1 and exposed via REST endpoints for the frontend.

## AI workflow log

The following AI tools were used during development of this project:

- **OpenCode** — Generation of all code and files in the project: monorepo scaffold, worker routes, queue pipeline, frontend components, documentation
- **ChatGPT** — Expanding the initial technical brief, brainstorming architectural approaches, refining the prompt strategy
- **Claude** — Debugging assistance for runtime errors (D1 binding issues, JSON parsing, CORS configuration)
- **Gemini API** — AI provider used for OCR and extraction (the same API consumed at runtime by the pipeline)

**Breakdown by task:**
- **Architecture decisions** (30%) — Scaffold structure, data flow design, provider abstraction pattern, DB schema
- **Code generation** (50%) — All route handlers, pipeline stages, AI service layer, frontend pages, hooks, stores, UI primitives
- **Debugging** (10%) — D1 binding issues, Queue consumer retry logic, JSON column parsing, CORS configuration
- **Prompt engineering** (10%) — Iterating on the Gemini extraction system prompt for multi-receipt splitting and Indonesian receipt handling

**Most decisive prompt:**

This single prompt had the biggest impact — it was the Gemini extraction system prompt that enabled multi-receipt splitting and structured JSON output:

```
Extract structured JSON from OCR receipt/invoice text.

RETURN ONLY JSON — no markdown, no comments, no explanation.
Missing fields → null. Remove currency symbols. Numeric values only.

CRITICAL: The "documents" array must contain ONE OBJECT PER RECEIPT.
If the OCR text contains 2 receipts, documents array must have 2 items.

Root object fields: vendorName, invoiceNumber, invoiceDate, total, subtotal,
tax, paymentMethod, currency, lineItems[{description, quantity, unitPrice, totalPrice}].

Extract ALL items exhaustively from ALL pages and ALL receipts.
Indonesian: handle "Rp" → number, "Qty"/"Jml" → quantity, "Nama Barang" → name.
Default missing qty to 1.
```

This prompt was decisive because it simultaneously solved three core requirements: structured JSON output (eliminated manual parsing), multi-receipt splitting (critical for real-world receipt batches), and Indonesian locale support (required by the sample test documents). Every downstream component — the review UI, export CSV generator, confidence scorer — depends on the JSON shape this prompt produces.

## Tech stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14 (App Router), TypeScript, TailwindCSS, shadcn/ui |
| State | TanStack Query, Zustand |
| Backend | Cloudflare Workers, Hono |
| Database | Cloudflare D1 (SQLite), Drizzle ORM |
| Storage | Cloudflare R2 (S3-compatible) |
| Queue | Cloudflare Queues |
| AI OCR | Gemini Flash 2.5 (fallback: Tesseract, simulated) |
| AI Extraction | Gemini 2.5 Flash (fallback: regex) |
| Monorepo | pnpm workspaces, Turborepo |

## Monorepo structure

```
smart-document-reader/
├── apps/
│   ├── web/               # Next.js 14 frontend (port 3000)
│   │   ├── app/           # App Router pages
│   │   ├── components/    # UI components (layout, documents, review, export)
│   │   ├── hooks/         # TanStack Query hooks
│   │   ├── lib/           # API client, utilities
│   │   └── stores/        # Zustand stores
│   └── worker/            # Cloudflare Worker (port 8787)
│       ├── src/
│       │   ├── routes/    # Hono route handlers
│       │   ├── queue/     # Consumer, pipeline, stage handlers
│       │   ├── db/        # D1 init, schema migrations
│       │   ├── middleware/ # Error handler
│       │   └── utils/     # Response helpers, storage, ID generation
│       └── migrations/    # SQL migration files
├── packages/
│   ├── shared/            # Types, Zod validators, constants, DB schema
│   ├── ai/                # OCR, extraction, confidence services
│   └── ui/                # Shared React components
├── docs/                  # API reference, architecture, development guides
├── samples/               # Sample invoices and receipts for testing
└── screenshots/           # Application screenshots
```

Build order: `shared` → `ai`, `ui` → `web`, `worker` (enforced by Turborepo `^build`).

## Setup

### Prerequisites

- Node.js 20+
- pnpm 9+
- Wrangler CLI (`npm install -g wrangler`), optional for deployment

### Installation

```bash
git clone <repo-url>
cd smart-document-reader

# Install all dependencies
pnpm install

# Copy environment templates
cp .env.example .env
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
cp apps/web/.env.local.example apps/web/.env.local
```

### Environment variables

| Variable | Required | Source | Purpose |
|----------|----------|--------|---------|
| `GEMINI_OCR_API_KEY` | For real OCR | `.dev.vars` | Gemini Vision API for text extraction |
| `GEMINI_EXTRACTION_API_KEY` | For real extraction | `.dev.vars` | Gemini API for structured data extraction |
| `NEXT_PUBLIC_API_URL` | Yes | `.env.local` / `.env.production` | Worker API base URL |
| `NEXT_PUBLIC_APP_URL` | Yes | `.env.local` / `.env.production` | Web app URL |
| `CLOUDFLARE_ACCOUNT_ID` | For deploy | `.env` | Wrangler Cloudflare account |
| `CLOUDFLARE_API_TOKEN` | For deploy | `.env` | Wrangler API token |
| `CLOUDFLARE_D1_DATABASE_ID` | For deploy | `.env` | Remote D1 database ID |

**Fallback behavior**: Without `GEMINI_OCR_API_KEY`, the pipeline uses simulated Tesseract OCR (returns raw text extracted from PDF bytes or a placeholder). Without `GEMINI_EXTRACTION_API_KEY`, extraction falls back to regex pattern matching. Full pipeline testing is possible without any API keys.

### Local development

```bash
# Start both frontend and worker concurrently
pnpm dev
```

- Frontend: http://localhost:3000
- Worker: http://localhost:8787
- D1, R2, and Queues are simulated locally via Miniflare
- AI API calls (Gemini) reach real endpoints — internet required

### Database

```bash
# Generate Drizzle migrations (run after schema changes)
pnpm db:generate

# Apply migrations locally
pnpm db:migrate:local

# Apply migrations to remote D1
pnpm db:migrate
```

Migrations are stored in `apps/worker/migrations/`. On every request, `ensureTables()` runs `CREATE TABLE IF NOT EXISTS` for all 5 tables — no manual migration apply needed in development.

## Deployment

### Worker

```bash
cd apps/worker

# Set secrets
wrangler secret put GEMINI_OCR_API_KEY
wrangler secret put GEMINI_EXTRACTION_API_KEY

# Deploy
npm run deploy
```

### Production environment variables

The production web frontend at `apps/web/.env.production` targets:

```
NEXT_PUBLIC_API_URL=https://smart-document-reader.ahmadhasan151202.workers.dev
```

Create D1, R2, and Queue resources in the Cloudflare dashboard before first deploy. Update `wrangler.toml` with the correct resource IDs.

### Frontend

```bash
cd apps/web
pnpm build
# Output in apps/web/out/ — deploy to Cloudflare Pages or any static host
```

## API overview

Base URL: `http://localhost:8787` (dev) or deployed worker URL.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | Service status |
| GET | `/health/db` | D1 connectivity |
| POST | `/upload/request` | Create document record + signed upload URL |
| PUT | `/upload/:id/file` | Upload file directly to R2 |
| GET | `/documents` | List with pagination, search, status filter |
| GET | `/documents/:id` | Single document |
| GET | `/documents/:id/extraction` | Extraction result with parsed JSON |
| GET | `/documents/:id/status` | Processing status + confidence (for polling) |
| DELETE | `/documents/:id` | Delete document + R2 file |
| POST | `/documents/:id/process` | Queue async processing |
| POST | `/documents/:id/process-direct` | Process synchronously |
| GET | `/review/:id` | Get extraction for human review |
| PUT | `/review/:id` | Update extraction + mark completed |
| POST | `/export` | Download CSV or JSON export |
| POST | `/export/preview` | Receipt count preview |

All responses follow `ApiResponse` shape: `{ success: boolean, data?: T, error?: { code, message, details? } }`.

## Queue processing

Documents are processed asynchronously through a 6-stage pipeline:

1. **Validate** — File type (JPEG, PNG, TIFF, WebP, PDF), size (max 50 MB), R2 existence
2. **Preprocess** — Copy to `processed/` key; count PDF pages
3. **OCR** — Gemini Flash 2.5 Vision API → fallback to Tesseract (simulated)
4. **Extraction** — Gemini 2.5 Flash → fallback to regex key-value parsing
5. **Confidence** — Weighted recalculation with document-type adjustments
6. **Persistence** — Write extraction + line items to D1; set status to `completed` (confidence ≥ 0.4) or `review_required` (< 0.4)

Each stage logs to `processing_logs`. On failure: document marked `failed`, audit log written. Max 3 retries with 10-second delay.

## Export

The export endpoint accepts an array of document IDs and format (`csv` or `json`):

- **CSV**: Flat rows with per-line-item granularity — source file, receipt index, type, vendor, date, line item details, financial summary
- **JSON**: Structured array with nested line items and per-receipt records
- Multi-receipt documents produce one row per receipt in the output
- Files are streamed as blob downloads with proper Content-Disposition headers

The export page (`/export`) provides a multi-select document picker with date/status/confidence filters and format selection.

## Prompt strategy

### OCR prompt

Sent to Gemini Flash 2.5 Vision as a text part alongside the image inline_data:

```
Extract all text from this document image or PDF. Return only the raw text content —
preserve numbers, dates, amounts, and layout as much as possible. Do not add commentary.
```

Design rationale: Instructs the model to return verbatim text without interpretation or formatting — the extraction stage handles structuring. The "no commentary" constraint prevents Gemini from adding explanatory text around the extracted content.

### Extraction system prompt

Sent to Gemini 2.5 Flash as a text-only generation request (45-second timeout, truncated to 8000 characters):

```
Extract structured JSON from OCR receipt/invoice text.

RETURN ONLY JSON — no markdown, no comments, no explanation.
Missing fields → null. Remove currency symbols. Numeric values only.
Confidence 0-1.

CRITICAL: The "documents" array must contain ONE OBJECT PER RECEIPT. If the OCR text
contains 2 receipts, documents array must have 2 items. If 3 receipts, 3 items.

Root object fields: vendorName, invoiceNumber, invoiceDate, total, subtotal, tax,
paymentMethod, currency, lineItems[{description, quantity, unitPrice, totalPrice}].

documents: [{...}, {...}]

The root-level fields should reflect the FIRST/SINGLE receipt. The documents array
holds ALL receipts.

Extract ALL items exhaustively from ALL pages and ALL receipts.
Indonesian: handle "Rp" → number, "Qty"/"Jml" → quantity, "Nama Barang" → name.
Skip repeated subtotals/totals, barcodes, promo text, membership IDs.
Default missing qty to 1.
```

Design rationale:
- **Multi-receipt handling** — The `documents[]` array instructs the model to split multiple receipts within a single upload into separate structured objects
- **Locale awareness** — Explicit Indonesian receipt conventions (Rp, Qty/Jml, Nama Barang) because sample test files include Indonesian retail receipts
- **Exhaustive extraction** — "ALL pages and ALL receipts" prevents the model from summarizing or skipping items
- **Noise filtering** — Instructions to skip repeated subtotals, barcodes, promo text, and membership IDs reduce hallucinated line items
- **JSON-only constraint** — Minimizes parsing errors by preventing markdown fences or explanatory text in the response

### Regex fallback strategy

When Gemini is unavailable (no API key, quota exceeded, timeout, parse failure), extraction falls back to regex:

- **Field extraction** — 30+ prefix patterns per field (e.g., `vendorName` matches `Vendor:`, `Store:`, `From:`, `MERCHANT`)
- **Line item extraction** — Price-anchored matching: scans lines for trailing currency amounts (`/[$€£¥]?\s*(\d+[.,]\d{2})\s*$/`), then uses preceding text as description
- **Document type detection** — Keyword scoring (`INVOICE` → invoice, `RECEIPT`/`KASIR` → receipt, `RESTAURANT`/`CAFE` → receipt)
- **Multi-currency support** — Handles `$`, `€`, `£`, `¥`, `Rp` prefixes

## Decision reasoning

| Decision | Rationale |
|----------|-----------|
| Gemini Flash 2.5 for both OCR and extraction | Single model handles both vision (OCR) and text generation (extraction). No separate fine-tuned models needed. 2.5 Flash provides sufficient accuracy for document text extraction at lower latency than Pro variants. |
| Linear fallback chain (no parallel retry) | Simpler error handling and predictable latency. If Gemini OCR fails, Tesseract is a cheap fallback. If extraction fails, regex is instant. Parallel retry would double API costs with marginal reliability gain. |
| Multi-receipt via `documents[]` array rather than separate uploads | Reduces upload friction for real-world scenarios (e.g., a user photographs multiple receipts in one session). The extraction prompt handles splitting; the UI renders per-receipt tabs. |
| Confidence score computed at two stages (extraction service + worker handler) | The extraction service computes an initial score to include in the `ExtractionResult`. The worker handler recalculates with document-type awareness and stronger weight normalization before persistence. This separation allows the confidence logic to evolve independently from AI provider code. |
| Threshold gap: `needsReview()` at 0.7 vs persistence at 0.4 | `needsReview()` flags documents for optional UI review. The hard 0.4 threshold in persistence prevents the system from holding documents hostage to unrealistic confidence standards — most extractions fall between 0.4 and 0.7 and are still useful. |
| 45-second extraction timeout (vs 30s for OCR) | Extraction involves a longer generation (structured JSON output) than OCR (raw text). The 45s timeout balances Gemini API latency against the worker's 30s CPU limit, using `AbortController` to fail fast. |
| `ensureTables()` on every pipeline run | Eliminates manual migration steps in development. The `CREATE TABLE IF NOT EXISTS` guard makes it idempotent. In production, explicit SQL migrations provide schema change control. |
| Static Next.js export | Removes server-side rendering overhead. The app is fully client-rendered with API calls directly to the worker, so a static host (Cloudflare Pages) is sufficient. |
| Cloudflare Workers over traditional backend | Zero cold starts (V8 isolates), native D1/R2/Queue bindings, global edge distribution. Tradeoff: Node.js API limitations (no `fs`, `net`), 128 MB memory limit, 30-second CPU time per request (mitigated by async queue processing). |
| Turborepo monorepo | Single build orchestration, dependency graph for correct build order (`shared` → everything else), parallel task execution. Tradeoff: workspace complexity, occasional cache invalidation issues. |
| Provider-based OCR abstraction via `OcrService` | Swap providers by registering a new class implementing `OcrProvider` — no changes to pipeline code. Tradeoff: abstraction overhead for a currently linear fallback chain. |
| Zustand over Redux | Minimal boilerplate for 2 small stores (document selection, UI state). Tradeoff: less suitable for deeply nested state with middleware needs. |
| Simulated Tesseract | Full pipeline testable without API keys. The simulated provider extracts raw text from PDF bytes but does not run actual Tesseract.js. |
| Polling over WebSockets for status | Simpler infrastructure (no persistent connections on edge), sufficient for the polling intervals used (2s / 30s). |
| Drizzle ORM over raw SQL | Type-safe queries, schema-as-code shared between frontend and backend via `@smart-doc/shared`. Tradeoff: D1-specific driver constraints. |

## Assumptions

**Document assumptions**
- Documents are receipts, invoices, or financial records in JPEG, PNG, TIFF, WebP, or PDF format
- Single files may contain multiple receipts; they will be stacked sequentially in the same image/page
- PDFs are text-based or contain embedded images (the system does not render PDF pages to images)
- Indonesian retail receipts (struk) follow common conventions: `Rp` currency, `Qty`/`Jml` for quantity, `Nama Barang` for item names
- Documents are primarily horizontal (no guaranteed rotation correction)
- Maximum 50 MB per file; larger files must be split before upload

**Environment assumptions**
- Gemini API keys, if provided, are for `gemini-2.5-flash` model access via `generativelanguage.googleapis.com`
- Without API keys, the pipeline degrades gracefully but extraction quality is significantly lower
- Local development uses Miniflare which simulates D1, R2, and Queues in memory
- Internet access is required when Gemini API keys are configured (API calls go to real endpoints)
- The worker runs in the `us-east-1` Cloudflare data center by default (D1 first-read latency is ~100ms for cross-region access)

**Usage assumptions**
- No authentication — all users are treated as `anonymous`
- Single-user or demo usage pattern (no multi-tenant isolation)
- The review workflow assumes a human will verify and correct extraction results before export
- Polling at 2s intervals is acceptable for status updates (no real-time requirement)
- Exported data does not require encryption at rest (D1 and R2 are within Cloudflare's security boundary)

**Technical assumptions**
- `crypto.randomUUID()` is available in the Workers runtime (supported since 2024)
- D1 `prepare().bind().run()` pattern is the primary query interface (not Drizzle ORM in worker — Drizzle schema is used for type generation and migrations)
- R2 `createSignedUrl` may not be available in Miniflare; the proxy route handles this gracefully
- Queue message acknowledgment (`message.ack()`) is called after successful processing; retries use fixed 10-second delay
- Max 3 retries per message before dead-lettering (document marked failed)

## Sample files

The `samples/` directory contains test documents for pipeline development:

- `invoice_multi_page.pdf` — Multi-page invoice
- `invoice_rotate.jpeg` — Rotated invoice image
- `struk1.jpeg`, `struk2.jpeg` — Indonesian retail receipts (struk belanja)

## Screenshots

| View | Preview |
|------|---------|
| Dashboard | ![dashboard](./screenshots/dashboard.png) |
| Document list | ![document history](./screenshots/document_history.png) |
| Upload | ![upload](./screenshots/upload.png) |
| Review editor | ![review](./screenshots/review.png) |
| Export | ![export](./screenshots/export.png) |
| Export result | ![export result](./screenshots/export_result.png) |

## Future improvements

1. **Real Tesseract.js integration** — Replace simulated Tesseract with actual OCR. *Why it matters: eliminates dependency on Gemini for basic OCR, enables offline processing, and provides a reliable fallback when API quota is exhausted (accuracy).*

2. **PDF page-to-image extraction** — Render PDF pages to images before OCR. *Why it matters: current pipeline only reads raw text from PDFs; image-based extraction would capture scanned PDFs and improve accuracy on multi-page documents (accuracy).*

3. **Authentication layer** — Replace anonymous user with real auth. *Why it matters: currently all users share the same namespace, making multi-tenant deployment impossible and audit logs meaningless (security, scalability).*

4. **Test scripts per package + CI workflow** — Add Jest/Vitest across all packages with GitHub Actions. *Why it matters: zero test coverage means regressions are detected only at runtime; CI gates would prevent breaking changes from landing (reliability).*

5. **WebSocket-based processing status** — Replace polling with persistent connections. *Why it matters: 2s polling is wasteful for long-running documents and doesn't scale well to many concurrent users; push updates reduce latency and bandwidth (UX, scalability).*

6. **Signed URL upload flow hardening** — Add expiry validation, size enforcement before upload, and idempotency keys. *Why it matters: current signed URLs have no upload completion verification, leaving dangling document records if the client disconnects (reliability, security).*

7. **Multi-language OCR prompt optimization** — Tune the OCR/extraction prompts for non-English documents (Arabic, Chinese, Japanese). *Why it matters: the system can already handle Indonesian receipts, but lacks prompt guidance for other script systems, limiting global use (accuracy, UX).*

8. **Rate limiting on API routes** — Add per-IP or per-key throttling. *Why it matters: the worker has no protection against abuse; a single user could exhaust Gemini API quota or saturate D1 write capacity (security, scalability).*

## Production URLs

| Service | URL |
|---------|-----|
| Worker API | `https://smart-document-reader.ahmadhasan151202.workers.dev` |
| Frontend | `https://e0b9b17c.smart-document-reader-8gz.pages.dev`' |

## Author

Built as an AI-powered document processing system for receipt and invoice extraction. Architecture focuses on edge-native execution, provider abstraction, and a confidence-scored human-review workflow.
