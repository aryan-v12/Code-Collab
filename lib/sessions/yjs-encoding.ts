/**
 * Encodes/decodes Uint8Array payloads for Supabase Realtime Broadcast (Base64)
 * and Postgres bytea PostgREST columns (hex string prefixed with "\x").
 */

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToHexBytea(bytes: Uint8Array): string {
  let hex = "\\x";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export function hexByteaToUint8Array(value: string | null | undefined): Uint8Array | null {
  if (!value) {
    return null;
  }
  if (value.startsWith("\\x") || value.startsWith("\\X")) {
    const hex = value.slice(2);
    if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
      return null;
    }
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }
  try {
    return base64ToUint8Array(value);
  } catch {
    return null;
  }
}
