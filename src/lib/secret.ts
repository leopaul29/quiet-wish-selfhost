/**
 * The secrets that links carry after `#`: 128 random bits as 22 Base64url characters.
 * Made in the browser. No imports, so the server and the scripts can use it too.
 */
export function newSecret(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const isLinkSecret = (value: unknown): value is string =>
    typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);
