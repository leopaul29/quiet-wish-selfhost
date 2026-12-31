/**
 * Client-Side Encryption for Quiet Wish
 *
 * Two browser-only secrets, G (group) and M (member link), each 128 random
 * bits. Every value the server sees is derived one-way from them (HKDF), so
 * nothing it stores can decrypt a wish. See docs/ENCRYPTION.md.
 */

const KEY_LENGTH = 256;
const IV_LENGTH = 12; // 96 bits for AES-GCM

const SALT = 'quiet-wish-v2';
const SECRET_BYTES = 16;

function toBase64Url(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)), c => c.charCodeAt(0));
}

function toBase64(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes));
}

/** A fresh 128-bit secret (G or M), as 22 Base64url chars. */
export function newSecret(): string {
    return toBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
}

/** A link secret (G or M) is 22 Base64url chars. */
export function isLinkSecret(fragment: string): boolean {
    return /^[A-Za-z0-9_-]{22}$/.test(fragment);
}

type Label = 'qw2/wish' | 'qw2/join' | 'qw2/auth' | 'qw2/wrap';

async function hkdfBase(secret: string): Promise<CryptoKey> {
    return crypto.subtle.importKey('raw', fromBase64Url(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
}

function hkdfParams(label: Label): HkdfParams {
    const encoder = new TextEncoder();
    return { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(SALT), info: encoder.encode(label) };
}

async function deriveBytes(secret: string, label: Label): Promise<Uint8Array> {
    return new Uint8Array(await crypto.subtle.deriveBits(hkdfParams(label), await hkdfBase(secret), 256));
}

async function deriveAesKey(secret: string, label: Label): Promise<CryptoKey> {
    return crypto.subtle.deriveKey(hkdfParams(label), await hkdfBase(secret), { name: 'AES-GCM', length: KEY_LENGTH }, false, ['encrypt', 'decrypt']);
}

/** Sent as `token` on every call; the server stores only its SHA-256. 43 chars. */
export async function deriveAuthToken(memberSecret: string): Promise<string> {
    return toBase64Url(await deriveBytes(memberSecret, 'qw2/auth'));
}

/** Sent on create/join-group; the server stores only its SHA-256. */
export async function deriveJoinProof(groupSecret: string): Promise<string> {
    return toBase64Url(await deriveBytes(groupSecret, 'qw2/join'));
}

/** The AES-GCM key for a group's wishes. Never leaves the browser. */
export function deriveWishKey(groupSecret: string): Promise<CryptoKey> {
    return deriveAesKey(groupSecret, 'qw2/wish');
}

async function sealBytes(key: CryptoKey, plaintext: Uint8Array<ArrayBuffer>, aad: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const ct = new Uint8Array(await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) }, key, plaintext
    ));
    const combined = new Uint8Array(iv.length + ct.length);
    combined.set(iv, 0);
    combined.set(ct, iv.length);
    return toBase64(combined);
}

async function openBytes(key: CryptoKey, sealed: string, aad: string): Promise<Uint8Array> {
    const combined = Uint8Array.from(atob(sealed), c => c.charCodeAt(0));
    return new Uint8Array(await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: combined.slice(0, IV_LENGTH), additionalData: new TextEncoder().encode(aad) },
        key,
        combined.slice(IV_LENGTH)
    ));
}

const WRAP_AAD = 'qw2/wrapped';

/** G encrypted under a key only M can derive; stored server-side per member. */
export async function wrapSecret(memberSecret: string, groupSecret: string): Promise<string> {
    return sealBytes(await deriveAesKey(memberSecret, 'qw2/wrap'), fromBase64Url(groupSecret), WRAP_AAD);
}

export async function unwrapSecret(memberSecret: string, wrappedKey: string): Promise<string> {
    return toBase64Url(await openBytes(await deriveAesKey(memberSecret, 'qw2/wrap'), wrappedKey, WRAP_AAD));
}

/**
 * Binds a wish to its group and recipient, so a ciphertext moved to another
 * recipient fails to decrypt. Not the sender: existing ciphertexts were sealed
 * without it.
 */
export type WishContext = { groupId: string; toId: string };
const wishAad = ({ groupId, toId }: WishContext) => `${groupId}|${toId}`;

export async function encryptWish(wishKey: CryptoKey, plaintext: string, ctx: WishContext): Promise<string> {
    return sealBytes(wishKey, new TextEncoder().encode(plaintext), wishAad(ctx));
}

export async function decryptWish(wishKey: CryptoKey, ciphertext: string, ctx: WishContext): Promise<string> {
    return new TextDecoder().decode(await openBytes(wishKey, ciphertext, wishAad(ctx)));
}
