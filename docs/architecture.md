# Architecture

## Overview

Smart Document Reader is a monorepo with three packages and two applications:

```
smart-document-reader/
├── apps/
│   ├── web/          # Next.js frontend
│   └── worker/       # Cloudflare Workers API + Queue consumer
├── packages/
│   ├── shared/       # Types, validators, constants
│   ├── ai/           # OCR, extraction, confidence services
│   └── ui/           # Shared React components
```

## Data Flow

```
User Upload → R2 Signed URL → Queue → Validation → Preprocessing
→ OCR → AI Extraction → Confidence Scoring → D1 → Review → Export
```

### Pipeline Stages

1. **Upload** - Frontend requests signed URL from worker, uploads directly to R2
2. **Queue** - Worker sends message to document-processing queue
3. **Validation** - Verify file type, size, existence in R2
4. **Preprocessing** - Optimize image quality for OCR
5. **OCR** - Extract text via provider (Gemini > Mistral > Tesseract)
6. **Extraction** - LLM structures OCR text into typed fields
7. **Confidence Scoring** - Weighted scoring across all extraction fields
8. **Persistence** - Save results to D1 database
9. **Review** - Human review for low-confidence documents
10. **Export** - CSV/Excel export of structured data

## Key Decisions

### Monorepo with Turborepo
Single codebase enables shared types between frontend and backend, consistent tooling.

### Cloudflare Workers over traditional server
Edge computing eliminates cold starts, integrates natively with D1/R2/Queues.

### Provider-based OCR abstraction
Swap OCR providers without changing pipeline code. Fallback chain ensures resilience.

### Zustand over Redux
Lightweight state management appropriate for this app's complexity.

### Drizzle ORM over Prisma
Better D1 compatibility, SQLite-native, lighter bundle for Workers.
