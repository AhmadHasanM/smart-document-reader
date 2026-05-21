# D1 Database Configuration

## Setup

1. Create the D1 database:
```bash
pnpm wrangler d1 create smart-document-reader
```

2. Update `database_id` in `apps/worker/wrangler.toml` with the output ID.

3. Run migrations:
```bash
pnpm db:migrate:local   # For local dev
pnpm db:migrate         # For production
```

## Schema

Tables:
- `documents` - Uploaded document metadata
- `extractions` - OCR and AI extraction results
- `line_items` - Extracted line items from invoices/receipts
- `audit_logs` - User action audit trail
- `processing_logs` - Document processing pipeline logs

## Commands

```bash
# Generate migration from schema
pnpm db:generate

# Apply migrations locally
pnpm db:migrate:local

# Apply migrations to production
pnpm db:migrate
```
