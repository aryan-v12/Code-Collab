export const MAX_CODE_BYTES = 25 * 1024;
export const MAX_STDIN_BYTES = 20 * 1024;

const utf8Encoder = new TextEncoder();

/**
 * Computes exact UTF-8 byte length consistently across Node and browser runtimes.
 */
export function getUtf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength;
}

export function exceedsMaxCodeBytes(code: string): boolean {
  return getUtf8ByteLength(code) > MAX_CODE_BYTES;
}
