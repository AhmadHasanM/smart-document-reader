# API Reference

Base URL: `http://localhost:8787` (dev) or your Cloudflare Workers domain (prod)

## Health

### `GET /health`
Returns service health status.

### `GET /health/db`
Returns database connection status.

## Upload

### `POST /upload/request`
Request a signed URL for direct-to-R2 upload.

**Request:**
```json
{
  "filename": "invoice.pdf",
  "fileType": "application/pdf",
  "fileSize": 245760
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "documentId": "uuid",
    "uploadUrl": "https://r2-signed-url",
    "expiresAt": "2024-01-01T00:00:00.000Z"
  }
}
```

## Documents

### `GET /documents`
List documents with pagination and filtering.

**Query params:** `page`, `limit`, `status`, `search`

### `GET /documents/:id`
Get single document details.

### `DELETE /documents/:id`
Delete document and associated files.

### `GET /documents/:id/status`
Get processing status (used for polling).

### `POST /documents/:id/process`
Trigger processing for an uploaded document.

## Review

### `GET /review/:documentId`
Get extraction data for review.

### `PUT /review/:documentId`
Update extraction data after human review.

**Request:** Partial extraction update with corrected fields.

## Export

### `POST /export`
Export documents in CSV or Excel format.

**Request:**
```json
{
  "documentIds": ["uuid1", "uuid2"],
  "format": "csv"
}
```

## Error Responses

All errors follow this format:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": {}
  }
}
```

Error codes: `VALIDATION_ERROR`, `NOT_FOUND`, `UPLOAD_FAILED`, `PROCESSING_FAILED`, `EXPORT_FAILED`, `QUEUE_ERROR`, `RATE_LIMITED`, `INTERNAL_ERROR`
