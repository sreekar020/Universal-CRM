// ─────────────────────────────────────────────────────────────
//  Universal CRM — Chunked SecureStore Session Adapter
//  Handles expo-secure-store key rules and ~2048-byte native limit
//  using UTF-8 byte-safe chunking, dual-generation (A/B) atomic
//  commits, and a serialized async mutex queue.
// ─────────────────────────────────────────────────────────────

export interface KeyValueStorageAdapter {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

export interface SecureStoreLike {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

type Generation = 'A' | 'B';

interface ChunkMeta {
  gen: Generation;
  count: number;
}

export const DEFAULT_MAX_CHUNK_BYTES = 1500;
const HARD_PLATFORM_LIMIT_BYTES = 2048;

/**
 * expo-secure-store restricts keys to [A-Za-z0-9._-].
 * Encodes underscores and any disallowed characters reversibly
 * so distinct keys never collide.
 */
export function encodeStorageKey(key: string): string {
  let out = '';
  for (let i = 0; i < key.length; i += 1) {
    const ch = key[i];
    if (ch === '_') {
      out += '__';
    } else if (/^[A-Za-z0-9.-]$/.test(ch)) {
      out += ch;
    } else {
      out += `_${key.charCodeAt(i).toString(16).padStart(2, '0')}`;
    }
  }
  return out || '_empty';
}

function utf8ByteLength(ch: string): number {
  const code = ch.codePointAt(0);
  if (code === undefined) return 0;
  if (code <= 0x7f) return 1;
  if (code <= 0x7ff) return 2;
  if (code <= 0xffff) return 3;
  return 4;
}

/**
 * Splits a string into chunks strictly bounded by UTF-8 byte length
 * without splitting multi-byte code points or surrogate pairs.
 */
export function splitUtf8ByByteLimit(
  value: string,
  maxBytes: number = DEFAULT_MAX_CHUNK_BYTES
): string[] {
  if (maxBytes < 4) {
    throw new Error('maxBytes must be at least 4 to hold any UTF-8 code point.');
  }
  if (maxBytes >= HARD_PLATFORM_LIMIT_BYTES) {
    throw new Error(
      `maxBytes (${maxBytes}) must stay below the ${HARD_PLATFORM_LIMIT_BYTES}-byte SecureStore limit.`
    );
  }
  if (value.length === 0) {
    return [''];
  }

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of value) {
    const bytes = utf8ByteLength(ch);
    if (currentBytes + bytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = bytes;
    } else {
      current += ch;
      currentBytes += bytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

function parseMeta(raw: string | null): ChunkMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ChunkMeta>;
    if (
      (parsed.gen === 'A' || parsed.gen === 'B') &&
      typeof parsed.count === 'number' &&
      Number.isInteger(parsed.count) &&
      parsed.count >= 0
    ) {
      return { gen: parsed.gen, count: parsed.count };
    }
    return null;
  } catch {
    return null;
  }
}

export function createChunkedSecureStorage(
  store: SecureStoreLike,
  options?: { maxChunkBytes?: number }
): KeyValueStorageAdapter {
  const maxChunkBytes = options?.maxChunkBytes ?? DEFAULT_MAX_CHUNK_BYTES;
  // Validate limit eagerly on construction.
  splitUtf8ByByteLimit('', maxChunkBytes);

  let tail: Promise<void> = Promise.resolve();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const run = tail.then(operation, operation);
    tail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  };

  const metaKey = (encoded: string) => `${encoded}.meta`;
  const chunkKey = (encoded: string, gen: Generation, index: number) =>
    `${encoded}.${gen}.${index}`;

  const clearGeneration = async (
    encoded: string,
    gen: Generation,
    knownCount: number
  ): Promise<void> => {
    for (let i = 0; i < knownCount; i += 1) {
      await store.deleteItemAsync(chunkKey(encoded, gen, i));
    }
  };

  return {
    getItem(key: string): Promise<string | null> {
      return enqueue(async () => {
        const encoded = encodeStorageKey(key);
        const meta = parseMeta(await store.getItemAsync(metaKey(encoded)));
        if (!meta) return null;

        let result = '';
        for (let i = 0; i < meta.count; i += 1) {
          const part = await store.getItemAsync(chunkKey(encoded, meta.gen, i));
          if (part === null) {
            // Never return a partial/corrupted session payload.
            return null;
          }
          result += part;
        }
        return result;
      });
    },

    setItem(key: string, value: string): Promise<void> {
      return enqueue(async () => {
        const encoded = encodeStorageKey(key);
        const previousMeta = parseMeta(await store.getItemAsync(metaKey(encoded)));
        const nextGen: Generation = previousMeta?.gen === 'A' ? 'B' : 'A';
        const chunks = splitUtf8ByByteLimit(value, maxChunkBytes);

        // Write full payload to the inactive generation first so the prior
        // valid generation stays intact if any write fails or the app crashes.
        try {
          for (let i = 0; i < chunks.length; i += 1) {
            await store.setItemAsync(chunkKey(encoded, nextGen, i), chunks[i]);
          }
          const nextMeta: ChunkMeta = { gen: nextGen, count: chunks.length };
          await store.setItemAsync(metaKey(encoded), JSON.stringify(nextMeta));
        } catch (err) {
          // Best-effort rollback of incomplete inactive generation chunks.
          for (let i = 0; i < chunks.length; i += 1) {
            try {
              await store.deleteItemAsync(chunkKey(encoded, nextGen, i));
            } catch {
              // Ignore rollback cleanup errors; surface original write failure.
            }
          }
          throw err;
        }

        // Clean up the retired generation after pointer commit succeeds.
        if (previousMeta) {
          try {
            await clearGeneration(encoded, previousMeta.gen, previousMeta.count);
          } catch {
            // Committed session is valid; stale inactive chunks will be overwritten next time.
          }
        }
      });
    },

    removeItem(key: string): Promise<void> {
      return enqueue(async () => {
        const encoded = encodeStorageKey(key);
        const meta = parseMeta(await store.getItemAsync(metaKey(encoded)));

        await store.deleteItemAsync(metaKey(encoded));

        if (meta) {
          await clearGeneration(encoded, meta.gen, meta.count);
        }

        // Clean up any leftover chunks in the opposite generation.
        const otherGen: Generation = meta?.gen === 'A' ? 'B' : 'A';
        for (let i = 0; i < (meta?.count ?? 8); i += 1) {
          const existing = await store.getItemAsync(chunkKey(encoded, otherGen, i));
          if (existing === null) break;
          await store.deleteItemAsync(chunkKey(encoded, otherGen, i));
        }
      });
    },
  };
}

/**
 * Safe web storage wrapper for Expo Web (expo-secure-store is native-only).
 * Falls back to an in-memory map during SSR/non-browser execution.
 */
export function createWebStorage(): KeyValueStorageAdapter {
  const memory = new Map<string, string>();

  const getLocalStorage = (): Storage | null => {
    try {
      if (typeof globalThis.window !== 'undefined' && globalThis.window.localStorage) {
        return globalThis.window.localStorage;
      }
      return null;
    } catch {
      return null;
    }
  };

  return {
    async getItem(key: string): Promise<string | null> {
      const ls = getLocalStorage();
      return ls ? ls.getItem(key) : (memory.get(key) ?? null);
    },
    async setItem(key: string, value: string): Promise<void> {
      const ls = getLocalStorage();
      if (ls) {
        ls.setItem(key, value);
      } else {
        memory.set(key, value);
      }
    },
    async removeItem(key: string): Promise<void> {
      const ls = getLocalStorage();
      if (ls) {
        ls.removeItem(key);
      } else {
        memory.delete(key);
      }
    },
  };
}

