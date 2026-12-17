import { invoke } from '@tauri-apps/api/core';
import { buildSuggestedOutputFilename } from '../utils/units';

export const MAX_PDF_BYTES = 100 * 1024 * 1024;

export interface PdfInput {
  id: string;
  name: string;
  source: string | File;
}

export async function readPdf(source: string | File): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof source === 'string') {
    return new Uint8Array(await invoke<ArrayBuffer>('read_pdf', { path: source }));
  }
  if (source.size > MAX_PDF_BYTES) throw new Error('The PDF exceeds 100 MB. Split it into smaller files.');
  return new Uint8Array(await source.arrayBuffer());
}

export async function savePdf(bytes: Uint8Array, name: string, folder: string | null) {
  const filename = buildSuggestedOutputFilename(name, 'pdf');
  if (folder) {
    const metadata = new TextEncoder().encode(JSON.stringify({ filename, folder }));
    const payload = new Uint8Array(4 + metadata.length + bytes.length);
    new DataView(payload.buffer).setUint32(0, metadata.length, true);
    payload.set(metadata, 4);
    payload.set(bytes, 4 + metadata.length);
    return invoke<string>('save_pdf', payload.buffer);
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
