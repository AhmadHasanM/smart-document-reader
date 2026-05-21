# Smart Document Reader — Architecture

## 1. System architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              Browser                                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐ │
│  │Dashboard │  │Documents │  │ Upload   │  │ Review   │  │ Export   │ │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘ │
│       └──────────────┴─────────────┴─────────────┴─────────────┘       │
│                                  │                                      │
│                     TanStack Query + Zustand                            │
└──────────────────────────────────┼──────────────────────────────────────┘
                                   │ HTTPS
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Cloudflare Worker (Hono) — api.smart-document-reader.workers.dev      │
│                                                                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
│  │ Health   │ │ Upload   │ │Documents │ │ Review   │ │ Export   │     │
│  │ Routes   │ │ Routes   │ │ Routes   │ │ Routes   │ │ Routes   │     │
│  └──────────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘     │
│                     │            │            │            │           │
│                     ▼            ▼            ▼            ▼           │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Queue consumer → processDocument() pipeline                   │   │
│  │                                                               │   │
│  │  Validate → Preprocess → OCR → Extraction → Confidence → Persist│   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  Bindings: DB (D1) · DOCUMENTS (R2) · DOCUMENT_QUEUE (Queue)          │
└─────────────────────────────────────────────────────────────────────────┘
```

The application follows a queue-driven, event-sourced architecture. Uploads are written directly to R2, then a pipeline processes them asynchronously. The frontend polls for status updates and renders results once processing completes.

## 2. Folder structure

```
smart-document-reader/
│
├── apps/
│   ├── web/                          # @smart-doc/web — Next.js 14 App Router
│   │   ├── app/
│   │   │   ├── layout.tsx            # Root layout with Providers + AppShell
│   │   │   ├── page.tsx              # Redirects to /dashboard
│   │   │   ├── providers.tsx         # TanStack Query client (staleTime 30s, retry 2)
│   │   │   ├── dashboard/page.tsx    # Stats cards + recent documents
│   │   │   ├── documents/page.tsx    # Document table with search/filter/pagination
│   │   │   ├── upload/page.tsx       # Dropzone upload with progress
│   │   │   ├── review/page.tsx       # Inline extraction editor
│   │   │   └── export/page.tsx       # Multi-select export with format picker
│   │   ├── components/
│   │   │   ├── documents/document-table.tsx
│   │   │   ├── export/export-dialog.tsx
│   │   │   ├── layout/app-shell.tsx, header.tsx, sidebar.tsx
│   │   │   ├── review/review-editor.tsx
│   │   │   ├── shared/confidence-badge.tsx, status-badge.tsx, etc.
│   │   │   └── ui/                   # shadcn primitives (button, card, table, dialog, tabs)
│   │   ├── hooks/
│   │   │   ├── use-documents.ts      # TanStack Query: list, get, delete
│   │   │   ├── use-extraction.ts     # TanStack Query: get, update (PUT /review)
│   │   │   ├── use-processing-status.ts  # Polling: 2s while processing, 30s otherwise
│   │   │   ├── use-upload.ts         # Upload mutation with progress tracking
│   │   │   └── use-toast.ts          # Custom toast state
│   │   ├── lib/
│   │   │   ├── api.ts                # Typed API client (documents, upload, extraction, export)
│   │   │   └── utils.ts              # cn(), formatFileSize, formatCurrency, confidenceToColor
│   │   └── stores/
│   │       ├── document-store.ts     # Zustand: selection, upload queue
│   │       └── ui-store.ts           # Zustand: sidebar, theme
│   │
│   └── worker/                       # @smart-doc/worker — Hono + Cloudflare Workers
│       ├── wrangler.toml             # D1, R2, Queue bindings; production + staging envs
│       ├── migrations/0001_initial.sql
│       └── src/
│           ├── index.ts              # Hono app, route registration, export { fetch, queue }
│           ├── types.ts              # AppBindings (DB, DOCUMENTS, DOCUMENT_QUEUE, API keys)
│           ├── routes/
│           │   ├── health.route.ts   # GET /, GET /db
│           │   ├── upload.route.ts   # POST /request, PUT /:id/file
│           │   ├── document.route.ts # CRUD + extraction + status + process
│           │   ├── review.route.ts   # GET /:id, PUT /:id
│           │   └── export.route.ts   # POST /, POST /preview, GET /json
│           ├── queue/
│           │   ├── consumer.ts       # MessageBatch iteration, retry logic (3 attempts, 10s)
│           │   ├── pipeline.ts       # processDocument() orchestrates 6 stages
│           │   ├── producer.ts       # QueueMessage factory
│           │   └── handlers/         # One file per pipeline stage
│           │       ├── validate.handler.ts
│           │       ├── preprocess.handler.ts
│           │       ├── ocr.handler.ts
│           │       ├── extraction.handler.ts
│           │       ├── confidence.handler.ts
│           │       ├── persistence.handler.ts
│           │       └── failed.handler.ts
│           ├── db/init.ts            # ensureTables() — CREATE TABLE IF NOT EXISTS
│           ├── middleware/error-handler.ts
│           └── utils/
│               ├── response.ts       # success(), paginated(), error() helpers
│               ├── storage.ts        # Signed URL generation, R2 put/delete
│               └── id.ts             # crypto.randomUUID wrappers
│
├── packages/
│   ├── shared/                       # @smart-doc/shared
│   │   ├── drizzle.config.ts        # SQLite + D1 driver
│   │   └── src/
│   │       ├── index.ts             # Re-exports all modules
│   │       ├── types/index.ts       # Document, Extraction, LineItem, ConfidenceScores,
│   │       │                        # ApiResponse, OcrResult, ExtractionResult, QueueMessage
│   │       ├── validators/index.ts  # Zod: upload, pagination, export, extractionUpdate
│   │       ├── constants/index.ts   # Thresholds, max sizes, provider names
│   │       └── db/
│   │           ├── schema.ts        # Drizzle tables: documents, extractions, line_items,
│   │           │                    #   audit_logs, processing_logs
│   │           └── seed.ts          # Sample invoice seed data
│   │
│   ├── ai/                          # @smart-doc/ai
│   │   └── src/
│   │       ├── index.ts             # Re-exports OCR, extraction, confidence
│   │       ├── ocr/
│   │       │   ├── index.ts         # OcrProvider interface, OcrService (provider registry,
│   │       │   │                    #   processWithProvider, processWithFallback)
│   │       │   └── providers.ts    # GeminiOcrProvider, TesseractOcrProvider (simulated)
│   │       ├── extraction/
│   │       │   └── index.ts        # ExtractionService — Gemini API → regex fallback,
│   │       │                        #   multi-receipt splitting, per-document confidence
│   │       └── confidence/
│   │           └── index.ts        # ConfidenceScoringService — weighted calculation,
│   │                                #   field/line item/totals scoring, needsReview()
│   │
│   └── ui/                          # @smart-doc/ui
│       └── src/
│           ├── index.ts             # Exports Spinner, EmptyState, PageHeader
│           ├── spinner.tsx
│           ├── empty-state.tsx
│           └── page-header.tsx
│
├── docs/                            # Documentation
│   ├── api.md                       # Full API reference
│   ├── architecture.md              # This file
│   └── development.md               # Setup, commands, architecture principles
│
├── samples/                         # Test documents
│   ├── invoice_multi_page.pdf
│   ├── invoice_rotate.jpeg
│   ├── struk1.jpeg
│   └── struk2.jpeg
│
└── screenshots/                     # Application screenshots
    ├── dashboard.png
    ├── document_history.png
    ├── upload.png
    ├── review.png
    ├── export.png
    └── export_result.png
```

## 3. Frontend architecture

### 3.1 Stack

- **Next.js 14 App Router** with static export (`output: 'export'`)
- **TanStack Query** for server state: 30s stale time, 2 retries, no refetch on window focus
- **Zustand** for client state: document selection (`Set<string>`), upload queue, sidebar, theme
- **shadcn/ui** primitives (Button, Input, Card, Table, Dialog, Tabs) with Radix UI and TailwindCSS
- **Path alias**: `@/` → `apps/web/`

### 3.2 Data flow

```
User action → React component → TanStack Query mutation → api.*() → Worker HTTP endpoint
                                                                              │
                                                                         D1 / R2
                                                                              │
TanStack Query polling ← ProcessingStatusResponse ← GET /documents/:id/status
        │
   Query resolves → component re-renders with data
```

### 3.3 Page breakdown

| Route | Page | State | Key components |
|-------|------|-------|----------------|
| `/dashboard` | Stats + recent docs | `useDocuments()` list query | StatCard, StatusBadge, ConfidenceBadge |
| `/documents` | Table with search/filter/pagination | `useDocuments()`, `document-store` | DocumentTable, SearchInput, StatusPills, DatePills |
| `/upload` | Dropzone upload | `useUpload()`, `document-store` | Dropzone, ProgressBar |
| `/review?documentId=` | Extraction editor | `useExtraction()` with polling | ReviewEditor (~893 lines), ConfidenceBar |
| `/export` | Multi-select export | `useDocuments()`, `document-store` | ExportDialog, FormatPicker |

### 3.4 API client

The `api` singleton in `lib/api.ts` provides typed methods:

- `api.documents.list(params)`, `.get(id)`, `.delete(id)`, `.processingStatus(id)`
- `api.upload.getUrl()`, `.uploadFile(file)` — orchestrates getUrl → PUT → POST /process
- `api.extraction.get(id)`, `.update(id, data)` — routes through `/review/:id`
- `api.export_.preview(ids)`, `.download(req)` — blob download with Content-Disposition parsing

### 3.5 State management boundaries

| State type | Tool | Scope |
|-----------|------|-------|
| Server data | TanStack Query | Documents, extractions, processing status |
| UI ephemeral | Zustand `ui-store` | Sidebar open/closed, theme (light/dark) |
| Selection | Zustand `document-store` | Selected document IDs, upload queue |
| Form state | React Hook Form (within ReviewEditor, ExportDialog) | Inline editing, export format selection |

## 4. Backend worker architecture

### 4.1 Entry point

`apps/worker/src/index.ts` creates a Hono app with:

```
app.use('*', logger())
app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'PUT', 'DELETE'] }))
app.onError(errorHandler)

app.route('/health', healthRouter)
app.route('/upload', uploadRouter)
app.route('/documents', documentRouter)
app.route('/review', reviewRouter)
app.route('/export', exportRouter)

export default { fetch: app.fetch, queue: queueConsumer }
```

The worker exports both `fetch` (HTTP handler) and `queue` (queue consumer) as required by Cloudflare Workers.

### 4.2 Binding types

```typescript
interface AppBindings {
  Bindings: {
    DB: D1Database;
    DOCUMENTS: R2Bucket;
    DOCUMENT_QUEUE: Queue<QueueMessage>;
    GEMINI_OCR_API_KEY?: string;
    GEMINI_EXTRACTION_API_KEY?: string;
    ENVIRONMENT: 'development' | 'production' | 'staging';
    OCR_PROVIDER?: string;
  };
  Variables: {
    userId: string;
    requestId: string;
  };
}
```

### 4.3 Route handlers

| Handler | Request validation | Database interaction | Response |
|---------|-------------------|---------------------|----------|
| `POST /upload/request` | `uploadRequestSchema` (Zod) | INSERT into `documents`, generate signed R2 URL | `{ documentId, uploadUrl, expiresAt }` |
| `PUT /upload/:id/file` | Path param, blob body | R2.put(storageKey, blob), no D1 write | `{ uploaded: true }` |
| `GET /documents` | `paginationSchema` | SELECT with WHERE + ORDER BY + LIMIT/OFFSET | `PaginatedResponse<Document>` |
| `GET /documents/:id/extraction` | Path param | SELECT + JSON.parse(structured_data, confidence_scores) | Extraction with parsed JSON |
| `POST /documents/:id/process` | Path param | UPDATE status='processing', `c.executionCtx.waitUntil(processDocument(...))` | `{ queued: true }` |
| `POST /documents/:id/process-direct` | Path param | Runs pipeline synchronously | `{ processed: true }` |
| `PUT /review/:id` | `extractionUpdateSchema` | UPDATE extractions + documents + INSERT audit_log | Updated extraction |
| `POST /export` | `exportRequestSchema` | SELECT documents + extractions JOIN, generate CSV/JSON | Response with Content-Disposition |

### 4.4 Response envelope

All endpoints use `response.ts` helpers:

```typescript
success(data, status?)    → Response({ success: true, data })
paginated(data, total, page, limit)  → Response({ success: true, data, pagination: { page, limit, total, totalPages } })
error(code, message, status?)  → Response({ success: false, error: { code, message } })
```

## 5. Queue processing flow

### 5.1 Sequence diagram

```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────┐
│ Upload   │    │ Queue    │    │ Pipeline │    │ D1       │    │ R2   │
│ Route    │    │ Consumer │    │          │    │          │    │      │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘    └──┬───┘
     │                │               │               │            │
     │  POST /process  │               │               │            │
     │───────────────►│               │               │            │
     │  UPDATE status='processing'    │               │            │
     │───────────────►│──────────────►│               │            │
     │                │               │               │            │
     │                │    processDocument(message)   │            │
     │                │──────────────►│               │            │
     │                │               │               │            │
     │                │               │  1. validate  │            │
     │                │               │──────────────►│───────────►│
     │                │               │               │            │
     │                │               │  2. preprocess│            │
     │                │               │──────────────►│───────────►│
     │                │               │               │            │
     │                │               │  3. ocr       │            │
     │                │               │─── Gemini ──►│            │
     │                │               │  (or Tesseract)            │
     │                │               │               │            │
     │                │               │  4. extraction│            │
     │                │               │─── Gemini ──►│            │
     │                │               │  (or regex)   │            │
     │                │               │               │            │
     │                │               │  5. confidence│            │
     │                │               │──────────────►│            │
     │                │               │               │            │
     │                │               │  6. persist   │            │
     │                │               │──────────────►│            │
     │                │               │  INSERT extractions        │
     │                │               │  INSERT line_items         │
     │                │               │  UPDATE documents.status    │
     │                │               │               │            │
     │                │    message.ack()              │            │
     │                │◄──────────────│               │            │
```

### 5.2 Consumer retry logic

Located in `apps/worker/src/queue/consumer.ts`:

```typescript
for (const message of batch.messages) {
  try {
    await processDocument(message.body, env);
    message.ack();
  } catch (err) {
    const updatedAttempts = message.body.attempts + 1;
    if (updatedAttempts >= message.body.maxAttempts) {  // maxAttempts: 3
      await failedHandler(message.body, env, errorMessage);
      await env.DB.prepare(`UPDATE documents SET status = 'failed' ...`);
      message.ack();
    } else {
      message.retry({ delaySeconds: 10 });
    }
  }
}
```

On exhaustion: document marked `failed`, audit log entry written, message acknowledged (removed from queue).

### 5.3 Pipeline error handling

In `pipeline.ts`, the `runStage<T>()` wrapper catches errors per stage:

```typescript
async function runStage<T>(name, fn, log): Promise<T> {
  await log(name, 'started');
  try {
    const result = await fn();
    await log(name, 'completed');
    return result;
  } catch (err) {
    await log(name, 'failed', message);
    throw err;  // Propagates up to consumer for retry
  }
}
```

If any stage fails:
1. The exception propagates to `processDocument()`'s catch block
2. `failedHandler()` writes an audit log entry
3. Document status set to `failed`
4. Consumer catches and either retries (with 10s delay) or dead-letters

## 6. OCR pipeline

### 6.1 Provider architecture

```
OcrProvider (interface)
├── name: string
└── process(imageBuffer: ArrayBuffer, fileType: string): Promise<OcrResult>

OcrService
├── providers: Map<string, OcrProvider>
├── fallbackOrder: string[]
├── processWithProvider(name, buffer, fileType)
├── processWithFallback(buffer, fileType)
└── registerProvider(provider)
```

### 6.2 Provider chain

```
ocrHandler.ts:
  if (GEMINI_OCR_API_KEY configured) → OcrService with ['gemini', 'tesseract']
  else                               → OcrService with ['tesseract']
```

**GeminiOcrProvider** (`packages/ai/src/ocr/providers.ts`):
- Sends image/PDF to `gemini-2.5-flash` as base64 inline data
- Prompt: *"Extract all text from this document image or PDF..."*
- 30-second timeout via `AbortController`
- Returns extracted text, hardcoded confidence `0.92`, model metadata
- Image types: JPEG, PNG, TIFF, WebP; PDF handled natively

**TesseractOcrProvider** (simulated):
- For PDFs: attempts raw text extraction from buffer bytes (looks for PDF text operators `Tj`, parentheses content, and filters alphanumeric tokens)
- For images: returns `"No extractable text found in file"`
- Returns confidence `0.65`, marks `fallback: true`

### 6.3 OcrResult shape

```typescript
interface OcrResult {
  text: string;
  confidence: number;
  provider: string;
  processingTime: number;
  pages: Array<{ pageNumber: number; text: string; confidence: number }>;
  raw: unknown;
}
```

## 7. AI extraction pipeline

### 7.1 ExtractionService

Located in `packages/ai/src/extraction/index.ts` (492 lines).

```
ExtractionService.extract(ocrResult: OcrResult) → ExtractionResult

  1. If GEMINI_EXTRACTION_API_KEY set:
       callGeminiExtraction(ocrText)
         │
         ├── Success → parse JSON, split multi-receipt documents
         │             → return StructuredInvoice
         │
         └── Failure (quota, timeout, parse error) → extractRegex(ocrText)

  2. If no API key:
       extractRegex(ocrText)
```

### 7.2 Gemini extraction

- Model: `gemini-2.5-flash`
- 45-second timeout
- Text truncated to 8000 characters if longer
- System prompt requests 18-field structured JSON output
- Multi-receipt support via `documents[]` array in the prompt
- Response parsed: strips markdown fences, finds JSON boundaries (`{` / `}`)
- Handles Indonesian receipt conventions (Rp currency, Qty/Jml, Nama Barang)

### 7.3 Regex fallback extraction

- Parses OCR text line by line
- 30+ field prefixes for vendor, date, invoice number, totals (multi-currency: USD, EUR, GBP, JPY, MYR, IDR)
- Line item extraction via price pattern matching (`/[$€£¥]?\s*(\d+[.,]\d{2})\s*$/)`)
- Document type detection by keyword analysis (invoice vs receipt vs payment)
- Structured into the same `StructuredInvoice` type

### 7.4 Multi-receipt handling

```typescript
parseJsonResponse(content):
  raw = JSON.parse(cleaned)
  if raw.documents is array with length > 0:
    return { ...docs[0], documents: docs }  // First doc as root, all in array
  else:
    return { ...singleDoc, documents: [singleDoc] }
```

### 7.5 ExtractionResult shape

```typescript
interface ExtractionResult {
  rawOcrText: string;
  structuredData: StructuredInvoice;
  confidenceScores: ConfidenceScores;
  provider: string;
  processingTime: number;
}
```

## 8. Confidence scoring

### 8.1 Flow

```
extractionHandler returns ExtractionResult
         │
         ▼
confidenceHandler (worker) recalculates scores
         │
    ┌────┴────┐
    │         │
    ▼         ▼
persistenceHandler checks overall score
         │
    ┌────┴────────────┐
    │                 │
 overall < 0.4    overall >= 0.4
    │                 │
    ▼                 ▼
review_required    completed
```

### 8.2 Weighted calculation

Formula implemented in `confidence.handler.ts`:

```
overall = textExtraction × 0.20
        + avgFieldConfidence × 0.35
        + lineItemScore × 0.25
        + totalsScore × 0.20
```

Sub-scores adjusted by document type:

| Metric | Invoice | Receipt |
|--------|---------|---------|
| Field average | All fields filtered equally | Receipt-optional fields (customerName, vendorTaxId, dueDate, shippingTotal) penalized less |
| Line items | Items with prices + descriptions | Same |
| Totals | Missing subtotal: -0.05; missing tax: -0.03 | Missing subtotal: -0.03; missing tax: -0.02 |
| Baseline floor | 0.3 | 0.3 |

### 8.3 Field-level scoring

In `ConfidenceScoringService.scoreFields()`:

| Field type | Fields | Present | Absent |
|-----------|--------|---------|--------|
| Critical | vendorName, invoiceNumber, invoiceDate, total | 0.95 | 0 |
| Important | vendorAddress, vendorTaxId, dueDate, currency, subtotal | 0.85 | 0 |
| Line items count | — | >0: 0.9 | 0 |

Per-field confidence for individual fields in `ExtractionService.calculateFieldConfidence()`:
- 0.85 for populated fields
- 0 for missing critical fields
- 0.5 for receipt-optional fields (e.g., customerName on a receipt)

### 8.4 Thresholds

| Constant | Value | Usage |
|----------|-------|-------|
| `CONFIDENCE_THRESHOLDS.HIGH` | 0.9 | Badge: "high" |
| `CONFIDENCE_THRESHOLDS.MEDIUM` | 0.7 | Badge: "medium"; `needsReview()` threshold |
| `REVIEW_CONFIDENCE_THRESHOLD` | 0.4 | Auto-complete vs review_required status |
| `ConfidenceScoringService.needsReview()` | < 0.7 | Returns boolean |
| `persistenceHandler` | < 0.4 → `review_required` | ≥ 0.4 → `completed` |

Note the asymmetry: `needsReview()` checks < 0.7 (for UI prompting), but the persistence handler uses < 0.4 as the hard threshold for marking documents `review_required`. Documents between 0.4 and 0.7 are marked `completed` despite `needsReview()` returning true.

## 9. Database (D1)

### 9.1 Schema

5 tables defined in `packages/shared/src/db/schema.ts` with Drizzle ORM:

```
documents
├── id (TEXT PK)
├── user_id (TEXT, default 'anonymous')
├── filename (TEXT)
├── file_type (TEXT)
├── file_size (INTEGER)
├── storage_key (TEXT)
├── document_type (TEXT, nullable)
├── status (TEXT, default 'pending')
├── confidence (REAL, nullable)
├── confidence_level (TEXT, nullable)
├── page_count (INTEGER, nullable)
├── error_message (TEXT, nullable)
├── metadata (TEXT JSON, default '{}')
├── created_at (TEXT)
└── updated_at (TEXT)

extractions
├── id (TEXT PK)
├── document_id (TEXT FK → documents.id)
├── raw_ocr_text (TEXT, nullable)
├── structured_data (TEXT JSON, nullable)
├── confidence_scores (TEXT JSON, nullable)
├── provider (TEXT)
├── processing_time (INTEGER)
├── status (TEXT)
├── error_message (TEXT, nullable)
├── created_at (TEXT)
└── updated_at (TEXT)

line_items
├── id (TEXT PK)
├── extraction_id (TEXT FK → extractions.id)
├── description (TEXT)
├── quantity (REAL, nullable)
├── unit_price (REAL, nullable)
├── total_price (REAL, nullable)
├── tax_rate (REAL, nullable)
├── tax_amount (REAL, nullable)
├── confidence (REAL, nullable)
├── metadata (TEXT JSON, default '{}')
└── created_at (TEXT)

audit_logs
├── id (TEXT PK)
├── document_id (TEXT FK → documents.id)
├── action (TEXT)
├── user_id (TEXT)
├── details (TEXT JSON, default '{}')
└── created_at (TEXT)

processing_logs
├── id (TEXT PK)
├── document_id (TEXT FK → documents.id)
├── stage (TEXT)
├── status (TEXT)
├── message (TEXT, nullable)
├── duration (INTEGER, nullable)
├── metadata (TEXT JSON, default '{}')
└── created_at (TEXT)
```

### 9.2 JSON columns

Three TEXT columns store serialized JSON:

- `documents.metadata` — arbitrary key-value metadata
- `extractions.structured_data` — `StructuredInvoice` (18+ fields, line items, multi-receipt)
- `extractions.confidence_scores` — `ConfidenceScores` (overall, sub-scores, field-level)

All JSON columns are serialized with `JSON.stringify()` before write and parsed with `JSON.parse()` after read. The worker routes handle this explicitly in the extraction accessors.

### 9.3 Initialization

`ensureTables()` in `db/init.ts` runs on every pipeline invocation:

```typescript
for (const stmt of SCHEMA_SQL.split(';').filter(s => s.trim())) {
  await db.prepare(stmt + ';').run();  // CREATE TABLE IF NOT EXISTS
}
```

This is safe for repeated execution — `IF NOT EXISTS` prevents duplicate errors. In production, explicit migrations (`apps/worker/migrations/0001_initial.sql`) with indexes are applied via Drizzle Kit.

## 10. R2 usage

R2 bucket (`smart-document-reader`) stores uploaded files with key structure:

```
uploads/{documentId}/{filename}     → Original upload
processed/{documentId}/{filename}   → Preprocessing copy
```

### 10.1 Upload flow

```
1. POST /upload/request
   → INSERT into documents (status='pending')
   → Generate signed PUT URL (1-hour expiry) via R2.createSignedUrl()
   → Return { documentId, uploadUrl }

2. PUT {uploadUrl} with file blob (client-side)
   → R2.put(storageKey, blob)

3. POST /documents/:id/process
   → UPDATE status='processing'
   → c.executionCtx.waitUntil(processDocument())
   → Pipeline reads from R2, runs stages
```

### 10.2 Signed URL fallback

If the R2 binding doesn't support `createSignedUrl` (e.g., Miniflare local simulation):

```typescript
if (typeof c.env.DOCUMENTS.createSignedUrl === 'function') {
  uploadUrl = await c.env.DOCUMENTS.createSignedUrl(storageKey, { expiry: 3600, method: 'PUT' });
} else {
  uploadUrl = `${origin}/upload/${documentId}/file`;  // Local proxy
}
```

The proxy route (`PUT /upload/:id/file`) accepts the blob and writes directly to R2.

### 10.3 Deletion

`DELETE /documents/:id` performs:

```typescript
await Promise.all([
  c.env.DOCUMENTS.delete(document.storageKey),
  c.env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(id).run(),
]);
```

## 11. Export flow

### 11.1 Endpoints

| Endpoint | Request | Format | Behavior |
|----------|---------|--------|----------|
| `POST /export` | `{ documentIds, format: 'csv' }` | CSV | Streams flat rows with line items |
| `POST /export` | `{ documentIds, format: 'excel' }` | CSV (XLSX header) | Same payload as CSV, extension-based |
| `GET /export/json` | Query `?ids=uuid1,uuid2` | JSON | Structured array |
| `POST /export/preview` | `{ documentIds }` | JSON | Returns receipt count per document |

### 11.2 CSV generation

```
For each document in the selection:
  Parse extractions.structured_data (JSON text column)
  Extract receipts (supports multi-receipt "documents" array)
  For each receipt:
    For each line item:
      Emit row: [sourceFile, receiptIndex, type, vendorName, date, customer,
                 invoiceNumber, currency, itemName, qty, price, itemTotal,
                 subtotal, total, paymentMethod]
```

Financial summary fields (subtotal, total, paymentMethod) are emitted only on the first line item row of each receipt. Headers are always emitted.

### 11.3 Client-side download

```typescript
const blob = await response.blob();
const url = URL.createObjectURL(blob);
const anchor = document.createElement('a');
anchor.href = url;
anchor.download = filename;  // From Content-Disposition header
anchor.click();
URL.revokeObjectURL(url);
```

## 12. Review/edit flow

### 12.1 Sequence

```
User opens /review?documentId=X
  → useExtraction(X): GET /review/:id
    → Returns extraction with parsed structuredData + confidenceScores
  → ReviewEditor renders 18 editable fields + line items grid
  → User edits fields

User clicks "Save"
  → PUT /review/:id with updated extractionUpdateSchema fields
    → Worker:
      1. UPDATE extractions SET structured_data = ?
      2. UPDATE documents SET status = 'completed'
      3. INSERT audit_log (action: 'review_update')
    → Returns updated extraction
  → TanStack Query invalidates extraction query, refetches
```

### 12.2 ReviewEditor capabilities

- Inline text/number inputs for all 18 structured fields
- Line items: add, remove, edit (description, quantity, unit price, total price)
- Multi-receipt tabs when `documents[]` array has >1 entry
- Confidence breakdown per field with color-coded badges
- Raw OCR text viewer in an accordion panel
- Delete document action
- Processing status indicator (for in-progress documents)

## 13. Shared package

`@smart-doc/shared` serves as the contract layer between frontend and backend:

| Module | Contents | Consumed by |
|--------|----------|-------------|
| `types/index.ts` | All interfaces (Document, Extraction, LineItem, ConfidenceScores, ApiResponse, OcrResult, ExtractionResult, QueueMessage, etc.) | web, worker, ai |
| `validators/index.ts` | Zod schemas (upload, pagination, export, extraction update) | worker (route validation via `@hono/zod-validator`) |
| `constants/index.ts` | Status enums, thresholds, file type allowlist, provider names, error codes | web, worker, ai |
| `db/schema.ts` | Drizzle table definitions (documents, extractions, line_items, audit_logs, processing_logs) | worker (migrations, DB access) |
| `db/seed.ts` | Seed data for development | worker |

## 14. Deployment architecture

```
                           Cloudflare
┌──────────────────────────────────────────────────────────────────────┐
│                                                                       │
│  ┌──────────────┐     ┌──────────────────┐     ┌──────────────────┐ │
│  │ Cloudflare    │────►│ Cloudflare       │────►│ Cloudflare       │ │
│  │ Pages/DNS     │     │ Workers (Hono)   │     │ D1 (SQLite)      │ │
│  │ (static web)  │     │                  │     │                  │ │
│  │              │     │ Routes:          │     │ 5 tables        │ │
│  │ *.pages.dev  │     │ /health          │     │ Indexes:         │ │
│  │              │     │ /upload          │     │  idx_status      │ │
│  │              │     │ /documents       │     │  idx_user_id     │ │
│  │              │     │ /review          │     │  idx_created_at  │ │
│  │              │     │ /export          │     │  idx_document_type│ │
│  │              │     │                  │     │                  │ │
│  │              │     │ Queue consumer:  │     │  R2 Bucket       │ │
│  │              │     │ processDocument  │────►│  (smart-document-│ │
│  │              │     │ (6-stage pipe)   │     │   reader)        │ │
│  │              │     │                  │     │                  │ │
│  │              │     │ Secrets:         │     │  Queue           │ │
│  │              │     │ GEMINI_OCR_API   │     │  (document-      │ │
│  │              │     │ GEMINI_EXTRACT   │     │   processing)    │ │
│  └──────────────┘     └──────────────────┘     └──────────────────┘ │
│                                                                       │
│  External: Gemini API (generativelanguage.googleapis.com)             │
└──────────────────────────────────────────────────────────────────────┘
```

### 14.1 Environments

Three environments configured in `wrangler.toml`:

| Env | Worker name | D1 | R2 | Queue |
|-----|-------------|-----|-----|-------|
| Production | `smart-document-reader` | `smart-doc-db` (production) | `smart-document-reader` | `document-processing` |
| Staging | `smart-document-reader-staging` | `smart-doc-db` (staging) | `smart-document-reader-staging` | `document-processing-staging` |
| Development | N/A (Miniflare) | Local SQLite | Local mock | Local mock |

## 15. Scalability considerations

- **D1**: Each database has a 5 GB storage limit and 50,000 rows per query cap. Current schema fits well within these limits. For higher throughput, D1 read replicas can be configured.
- **R2**: No capacity limits; billed per GB stored and per million operations. Uploads are processed asynchronously so pipeline throughput is not bottlenecked by write throughput.
- **Queues**: Up to 100 messages per batch, 10 concurrent consumers. The 3-retry/10s-delay policy prevents thundering herd on downstream services.
- **Worker CPU time**: Pipeline stages run within the 30-second CPU time limit. The extraction handler has a 45-second timeout that aborts via `AbortController`. If the Gemini API exceeds this, the pipeline falls back to regex.
- **Gemini API rate limits**: The extraction handler catches 429 and 503 responses from Gemini and falls back to regex. No retry against Gemini — the pipeline degrades gracefully.

## 16. Performance considerations

- **Polling interval**: 2 seconds during active processing, 30 seconds otherwise. `refetchIntervalInBackground: true` keeps polling when tab is hidden.
- **OCR text truncation**: Gemini extraction input truncated to 8000 characters to stay within API context limits and reduce latency.
- **Base64 encoding**: OCR images are base64-encoded inline in the API request. This adds ~33% overhead. For large PDFs, streaming would be more efficient but is not supported by Gemini's current `generateContent` endpoint.
- **JSON column reads**: `structured_data` and `confidence_scores` are stored as TEXT and parsed with `JSON.parse()` on every read. For high-frequency access patterns, consider caching at the application layer.
- **Static export**: Next.js builds to static HTML/JS (`output: 'export'`), eliminating server-side rendering overhead. Images are unoptimized (`unoptimized: true`) since Cloudflare Pages serves static assets directly.

## 17. Security considerations

- **No authentication**: All requests default to `userId: 'anonymous'`. The `userId` is read from `c.get('userId')` but never set by middleware. This is a known limitation.
- **API keys**: Gemini API keys stored in `wrangler secret put` for production, `.dev.vars` for local development. Keys never exposed to the client — the worker proxies AI requests.
- **File upload validation**: Server-side validation checks file type (JPEG, PNG, TIFF, WebP, PDF only) and size (max 50 MB) in the validate handler before processing.
- **R2 access**: Uploads use signed PUT URLs with 1-hour expiry. Direct public access to R2 is not configured — all reads go through the worker.
- **CORS**: Wide-open CORS (`origin: '*'`) in development. Should be restricted to the frontend domain in production.

## 18. Error handling strategy

### 18.1 HTTP layer

The error handler middleware catches all unhandled exceptions:

```typescript
app.onError((err, c) => {
  if (err instanceof SyntaxError && 'status' in err) {
    return error('VALIDATION_ERROR', 'Invalid JSON', 400);
  }
  return error('INTERNAL_ERROR', err.message, 500);
});
```

### 18.2 API error response shape

```typescript
{
  success: false,
  error: {
    code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'UPLOAD_FAILED' | 'PROCESSING_FAILED'
        | 'EXPORT_FAILED' | 'QUEUE_ERROR' | 'RATE_LIMITED' | 'INTERNAL_ERROR',
    message: string,
    details?: unknown
  }
}
```

### 18.3 Pipeline error handling

| Stage | Error type | Recovery |
|-------|-----------|----------|
| Validation | File type/size violation | Pipeline fails immediately; document status → `failed` |
| Preprocess | R2 read failure | Retry (3 attempts, 10s delay) |
| OCR | Gemini API error | Falls back to Tesseract (simulated) |
| Extraction | Gemini API error/timeout | Falls back to regex |
| Confidence | Calculation error | Uses prior scores from extraction service |
| Persistence | D1 write failure | Retry; if exhausted → document status → `failed` |

### 18.4 Logging

- **Pipeline stages**: Each stage writes to `processing_logs` with stage name, status (`started`/`completed`/`failed`), message, and timestamp
- **Audit trail**: `audit_logs` records user actions: `upload`, `delete`, `review_update`, `processing_failed`, `seed_created`
- **Console**: Structured JSON logging (`{ event, documentId, ... }`) for Wrangler tail

## 19. Monorepo build orchestration

Orchestrated by Turborepo (`turbo.json`):

```json
{
  "tasks": {
    "build": { "dependsOn": ["^build"] },        // Shared → ai,ui → web,worker
    "dev": { "dependsOn": ["^build"], "persistent": true },
    "typecheck": { "dependsOn": ["^build"] },    // Requires build artifacts
    "lint": {},
    "test": { "dependsOn": ["^build"] }
  }
}
```

Key behaviors:
- `pnpm build` (turbo ^build) builds in dependency order: `@smart-doc/shared` first, then `@smart-doc/ai` and `@smart-doc/ui` in parallel, then `@smart-doc/web` and `@smart-doc/worker`
- `pnpm dev` starts Next.js dev server (+ HMR) and Wrangler dev server (+ Miniflare) concurrently
- `pnpm typecheck` requires build artifacts (declaration files), so it runs `^build` first
- Environment variables: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `CLOUDFLARE_*` forwarded to all tasks
