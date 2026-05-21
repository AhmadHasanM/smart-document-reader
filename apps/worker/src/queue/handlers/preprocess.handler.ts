import type { ValidationResult } from './validate.handler';
import type { AppBindings } from '../../types';

export interface PreprocessResult {
  documentId: string;
  storageKey: string;
  fileType: string;
  processedKey: string;
  pageCount: number;
}

function decodePdfText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += String.fromCharCode(bytes[i]);
  }
  return result;
}

function findObject(raw: string, objNum: number): string | null {
  const regex = new RegExp(`\\b${objNum}\\s+\\d+\\s+obj\\b`);
  const match = regex.exec(raw);
  if (!match) return null;
  const start = match.index;
  const endMatch = raw.slice(start).match(/\bendobj\b/);
  if (!endMatch || endMatch.index === undefined) return null;
  return raw.slice(start, start + endMatch.index + 6);
}

function parseDictValue(dict: string, key: string): string | null {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`/${escapedKey}\\s+(\\d+)\\s+\\d+\\s+R`);
  const refMatch = regex.exec(dict);
  if (refMatch) return refMatch[1];
  const directRegex = new RegExp(`/${escapedKey}\\s+(\\d+)`);
  const directMatch = directRegex.exec(dict);
  if (directMatch) return directMatch[1];
  const nameRegex = new RegExp(`/${escapedKey}\\s+/(\\w+)`);
  const nameMatch = nameRegex.exec(dict);
  if (nameMatch) return nameMatch[1];
  return null;
}

function getTrailerRootObjNum(raw: string): number | null {
  const trailerMatch = raw.match(/\btrailer\b/);
  if (!trailerMatch) return null;
  const trailer = raw.slice(trailerMatch.index);
  const rootMatch = trailer.match(/\/Root\s+(\d+)\s+\d+\s+R/);
  if (rootMatch) return parseInt(rootMatch[1], 10);
  return null;
}

function getPageCountFromPdf(raw: string): number | null {
  const rootObjNum = getTrailerRootObjNum(raw);
  if (!rootObjNum) return null;

  const catalogObj = findObject(raw, rootObjNum);
  if (!catalogObj) return null;

  const pagesObjNum = parseDictValue(catalogObj, 'Pages');
  if (!pagesObjNum) return null;

  const pagesObj = findObject(raw, parseInt(pagesObjNum, 10));
  if (!pagesObj) return null;

  const countStr = parseDictValue(pagesObj, 'Count');
  if (!countStr) return null;

  const count = parseInt(countStr, 10);
  return Number.isFinite(count) && count >= 1 ? count : null;
}

async function getPdfPageCount(buffer: ArrayBuffer): Promise<{ pageCount: number; fallback: boolean }> {
  try {
    const raw = decodePdfText(buffer.slice(0, Math.min(buffer.byteLength, 1_000_000)));
    const count = getPageCountFromPdf(raw);
    if (count !== null) return { pageCount: count, fallback: false };
  } catch {
  }
  return { pageCount: 1, fallback: true };
}

export async function preprocessHandler(
  validation: ValidationResult,
  env: AppBindings['Bindings'],
): Promise<PreprocessResult> {
  const { documentId, storageKey, fileType } = validation;

  const processedKey = `processed/${documentId}/optimized`;
  const object = await env.DOCUMENTS.get(storageKey);
  if (!object) {
    throw new Error('Source file not found for preprocessing');
  }

  const fileBlob = await object.blob();
  let processedImage: Blob;
  let pageCount = 1;

  if (fileType === 'application/pdf') {
    const buffer = await fileBlob.arrayBuffer();
    const result = await getPdfPageCount(buffer);
    pageCount = result.pageCount;
    processedImage = fileBlob;
  } else {
    processedImage = fileBlob;
  }

  await env.DOCUMENTS.put(processedKey, processedImage, {
    httpMetadata: { contentType: fileType },
  });

  return {
    documentId,
    storageKey,
    fileType,
    processedKey,
    pageCount,
  };
}
