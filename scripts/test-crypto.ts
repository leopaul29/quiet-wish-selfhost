/**
 * Self-check for the wish encryption (run: npx tsx scripts/test-crypto.ts).
 * No network, no DB: everything is WebCrypto, which Node provides.
 */
import {
    newSecret, isLinkSecret, deriveAuthToken, deriveJoinProof, deriveWishKey,
    wrapSecret, unwrapSecret, encryptWish, decryptWish,
} from '../src/lib/crypto';

function check(label: string, ok: boolean) {
    if (!ok) throw new Error(label);
    console.log(`✅ ${label}`);
}

async function rejects(p: Promise<unknown>) {
    try { await p; return false; } catch { return true; }
}

async function main() {
    const G = newSecret();
    const M = newSecret();
    check('secrets are 22-char link secrets', G.length === 22 && isLinkSecret(G) && isLinkSecret(M));
    check('a UUID is not a link secret', !isLinkSecret(crypto.randomUUID()));
    check('secrets are random', G !== M);

    const authToken = await deriveAuthToken(M);
    const joinProof = await deriveJoinProof(G);
    check('authToken is 43 Base64url chars', /^[A-Za-z0-9_-]{43}$/.test(authToken));
    check('derivation is deterministic', authToken === await deriveAuthToken(M));
    check('labels separate outputs', (await deriveAuthToken(G)) !== joinProof);

    const wrapped = await wrapSecret(M, G);
    check('wrappedKey fits the 100-char column', wrapped.length <= 100);
    check('unwrap with M returns G', (await unwrapSecret(M, wrapped)) === G);
    check('unwrap with another M fails', await rejects(unwrapSecret(newSecret(), wrapped)));

    const key = await deriveWishKey(G);
    const ctx = { groupId: 'g1', toId: 'anon_b' };
    const sealed = await encryptWish(key, 'Bonne année 🎉', ctx);
    check('wish round-trips', (await decryptWish(await deriveWishKey(G), sealed, ctx)) === 'Bonne année 🎉');
    check('wish moved to another recipient fails', await rejects(decryptWish(key, sealed, { ...ctx, toId: 'anon_a' })));
    check('wish under another group key fails', await rejects(decryptWish(await deriveWishKey(newSecret()), sealed, ctx)));

    // Worst case for the 200-char UI limit: 100 surrogate pairs, 4 UTF-8 bytes each.
    const longest = await encryptWish(key, '🎉'.repeat(100), ctx);
    check('a maximal wish fits wishes_message_check (1000)', longest.length <= 1000);
    const bmp = await encryptWish(key, '€'.repeat(200), ctx);
    check('200 three-byte chars fit too', bmp.length <= 1000);
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
