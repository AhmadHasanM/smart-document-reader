# Development Guide

## Prerequisites

- Node.js >= 20
- pnpm >= 9
- Cloudflare account (for Workers, D1, R2, Queues — only needed for deployment)

## Getting Started

```bash
# Install dependencies
pnpm install

# Copy env files
cp .env.example .env
cp apps/worker/.dev.vars.example apps/worker/.dev.vars

# Start development (frontend :3000, worker :8787)
pnpm dev
```

The pipeline works fully without any API keys — OCR falls back to simulated text and
extraction falls back to regex parsing. Set the keys below for real AI processing.

## Environment Files

| File | Purpose | Used by |
|------|---------|---------|
| `.env` | Shared vars (frontend URLs, Cloudflare IDs) | Next.js + Wrangler |
| `apps/worker/.dev.vars` | Worker secrets (API keys) | Wrangler dev only |
| `apps/web/.env.local` | Web-specific overrides | Next.js |

### Where API keys go

Worker secrets (API keys) must be set in `apps/worker/.dev.vars`:

```
GEMINI_OCR_API_KEY=your_gemini_ocr_key_here
GEMINI_EXTRACTION_API_KEY=your_gemini_extraction_key_here
```

For production, set these via `wrangler secret put GEMINI_OCR_API_KEY` and `wrangler secret put GEMINI_EXTRACTION_API_KEY`.

## Project Commands

```bash
pnpm dev          # Start all apps in dev mode
pnpm build        # Build all packages and apps
pnpm lint         # Lint all projects
pnpm typecheck    # TypeScript type checking
pnpm clean        # Clean all build artifacts
```

## Database

```bash
# Generate migrations from schema
pnpm db:generate

# Apply migrations locally
pnpm db:migrate:local

# Apply migrations to production
pnpm db:migrate
```

## API Key Fallback Behavior

| Missing key | Effect |
|-------------|--------|
| `GEMINI_OCR_API_KEY` | OCR falls back to Tesseract (simulated) |
| `GEMINI_EXTRACTION_API_KEY` | Extraction uses regex pattern matching on OCR text |
| Both missing | Full pipeline runs with mock data; confidence < 0.7 → `review_required` |

## Worker

```bash
cd apps/worker
pnpm dev          # Start wrangler dev server
pnpm deploy       # Deploy to Cloudflare
```

## Adding shadcn/ui Components

```bash
cd apps/web
npx shadcn-ui@latest add button card dialog
```

## Architecture Principles

1. **Types first** - Share types between frontend and backend via `@smart-doc/shared`
2. **Provider abstraction** - OCR providers are swappable; AI models are configurable
3. **Pipeline pattern** - Document processing is a linear pipeline with stages
4. **Edge-native** - Minimize Node.js-specific APIs for Workers compatibility
