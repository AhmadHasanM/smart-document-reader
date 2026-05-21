import type { R2Bucket } from '@cloudflare/workers-types';

export async function getSignedUploadUrl(
  bucket: R2Bucket,
  key: string,
  expirySeconds = 3600,
): Promise<string> {
  return (bucket as any).createSignedUrl(key, {
    expiry: expirySeconds,
    method: 'PUT',
  });
}

export async function getSignedDownloadUrl(
  bucket: R2Bucket,
  key: string,
  expirySeconds = 3600,
): Promise<string> {
  return (bucket as any).createSignedUrl(key, {
    expiry: expirySeconds,
    method: 'GET',
  });
}

export async function deleteFile(
  bucket: R2Bucket,
  key: string,
): Promise<void> {
  await bucket.delete(key);
}

export function generateStorageKey(
  prefix: string,
  documentId: string,
  filename: string,
): string {
  const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${prefix}/${documentId}/${sanitized}`;
}
