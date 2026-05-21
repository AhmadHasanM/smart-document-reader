# Queue Configuration

## Queue Setup

1. Create the queue:
```bash
pnpm wrangler queue create document-processing
```

2. The queue is bound in `apps/worker/wrangler.toml` as `DOCUMENT_QUEUE`.

## Message Format

```typescript
interface QueueMessage {
  documentId: string;
  userId: string;
  storageKey: string;
  fileType: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
}
```

## Processing Pipeline

1. **Validation** - Validate file type, size, existence
2. **Preprocessing** - Optimize image for OCR
3. **OCR** - Extract text via Gemini/Mistral/Tesseract
4. **Extraction** - AI-powered field extraction
5. **Confidence Scoring** - Score and validate results
6. **Persistence** - Save to D1 database
7. **Failed Handler** - Log and alert on failures

## Retry Policy

- Max 3 attempts per message
- 10-second retry delay
- After exhausting retries, document status set to `failed`
