export const MAX_NAME_LENGTH = 50;
export const MAX_GROUP_NAME_LENGTH = 80;
// Encrypted form of a 500-char wish (MAX_WISH in CardWriter.tsx)
export const MAX_MESSAGE_LENGTH = 2048;

/** Hex SHA-256. Only hashes of the member tokens and join proofs are stored. */
export async function sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Buffer.from(digest).toString('hex');
}

/** An auth token or join proof: 32 HKDF bytes the browser derived, as Base64url. */
export function isDerivedSecret(value: unknown): value is string {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/** A member's wrapped group secret (Base64 IV + ciphertext + tag); opaque to the server. */
export function isWrappedKey(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 100 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

/** Group ids are UUIDs made by this server. Checked before one becomes part of a Redis key. */
export function isGroupId(value: unknown): value is string {
    return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
}

/** Trimmed string within [1, max] chars, or null. */
export function cleanText(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    return text.length > 0 && text.length <= max ? text : null;
}
