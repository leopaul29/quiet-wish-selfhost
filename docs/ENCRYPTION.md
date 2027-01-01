# End-to-End Encryption in Quiet Wish

## Overview

Wish messages are encrypted in the browser with **AES-256-GCM** before they are sent, and decrypted in the browser when displayed. The keys exist only in browsers and in URL fragments. The API and the database hold ciphertext plus values derived one-way from the keys, and nothing that can decrypt a wish: "even we can't read your wishes" is true.

| | |
|---|---|
| Threats covered | A leaked database dump, backup or Redis token, and request logs. |
| Not covered | A hostile host or a compromised deployment: it serves the JavaScript that sees the plaintext (true of all browser E2EE). Metadata: names, and who wrote to whom. |

---

## Two browser secrets, everything else derived

There are two random secrets. Each is 16 bytes from `crypto.getRandomValues`, written as 22 Base64url characters, and each lives only in a URL fragment and `localStorage` (`qw_token_<groupId>` holds `M`):

- **`G`, the group secret.** The creator's browser generates it. It is carried in the invite link `/group/{id}#{G}`.
- **`M`, the member link secret.** Each member's browser generates its own at create or join time. It is carried in the private link `/g/{id}#{M}`.

Every other value is derived in the browser with **HKDF-SHA256** (salt `"quiet-wish-v2"`; the `info` labels keep the derived values independent of each other):

```
 G ──HKDF "qw2/wish"──▶ wishKey    AES-256-GCM key for wishes            (never leaves the browser)
   ──HKDF "qw2/join"──▶ joinProof  sent on create/join-group; stored as SHA-256 in meta.invite_hash

 M ──HKDF "qw2/auth"──▶ authToken  sent as `token` on every call; stored as SHA-256 in the name of a token:{hash} field
   ──HKDF "qw2/wrap"──▶ wrapKey    never leaves the browser
                          └─▶ wrappedKey = AES-GCM(wrapKey, G)   stored in the member:{userId} field
```

HKDF is one-way, so the server sees `authToken` and `joinProof` but can't get `M`, `G`, `wrapKey` or `wishKey` from them. What the database holds (hashes, wrapped keys and ciphertext) can't decrypt anything.

**Why HKDF and not PBKDF2.** PBKDF2's iterations only matter for low-entropy input such as passwords. With a 128-bit random secret they buy nothing and cost ~100 ms per derivation on a phone. For the same reason the salt is a constant, not the group id, which the creator's browser doesn't know yet when it derives the keys. The `v2`/`qw2` names tell this scheme apart from an older or future one.

**Wish ciphertext binds its recipient.** Encrypt with `additionalData = groupId|toUserId`. A server that moves a ciphertext to another recipient (for example, shows A's self-wish to B) fails the GCM check, and the board shows a "couldn't decrypt" notice (`Wish.undecryptable`) instead of the wrong wish. It never falls back to showing ciphertext. The sender is not bound, so a server could still swap two wishes addressed to the same person, or relabel their senders.

**Ciphertext format:** `Base64( 12-byte IV │ ciphertext │ 16-byte GCM tag )` in the `message` of a `wish:{from}:{to}` field. A worst-case 500-char wish is ≤ 1528 bytes, ≤ 2040 chars, under the 2048-char cap (`MAX_MESSAGE_LENGTH`).

---

## Flows

```
CREATE   browser: G, M ← random
         POST create-group { name, displayName, joinProof, authToken, wrappedKey }
         server:  meta.invite_hash = H(joinProof)
                  token:{H(authToken)} and member:{userId} = { displayName, wrappedKey }
         ◀── { id }            browser → /g/{id}#M

JOIN     /group/{id}#G   browser: M ← random
         POST join-group { groupId, joinProof, displayName, authToken, wrappedKey }
         server:  H(joinProof) == invite_hash ? add member : 403
         ◀── { joined }        browser → /g/{id}#M

BOARD    /g/{id}#M       browser: authToken, wrapKey ← M
         POST get-board { groupId, token: authToken }
         ◀── { identity: { …, wrappedKey }, group (no key material), members, sent, received, stats }
         browser: G = unwrap(wrapKey, wrappedKey) → wishKey → decrypt
         "Copy invite link" builds /group/{id}#G locally
```

```
RECOVER  creator:  R ← random code
         POST create-recovery { groupId, token, memberId, recoveryToken = HKDF(R, "qw2/auth") }
         server:   recovery:{userId} = { H(recoveryToken), end date }
         creator sends /recover/{id}#R.G
         member:   new M ← random
         POST claim-recovery { groupId, recoveryToken, authToken, wrappedKey }
         server:   deletes the code and the member's old tokens, stores the new ones
         ◀── { claimed }       browser → /g/{id}#M
```

The creator already has `G`, so recovery gives the server no key material. The creator never sees the new `M`, but could use `R` first. Then the member's old link and the recovery link both fail, which shows it.

Wrapping `G` per member keeps the private link to one 22-char value, and a member needs only that link to reopen the board on a new device.

## API contract (`POST /api`)

| Action | Behaviour |
|---|---|
| `create-group` | Requires `joinProof`, `authToken` (both 43-char Base64url, 32 bytes) and `wrappedKey` (≤ 100 chars); otherwise 400. Returns `{ id }` and no token: the browser already has `M`. |
| `join-group` | Same validation; then `H(joinProof)` must equal `invite_hash`, else 403 (also for an unknown group id). |
| `get-group` | Public: name, year, reveal date. No key material for anyone. |
| `get-board` | Needs the member's token. `identity.wrappedKey` is the caller's own; the member list never includes one. |
| `remove-member` | Creator only, else 403. Deletes the member with every card they wrote or received. `G` does not change, so someone who still has the invite link can join again. |
| `create-recovery` | Creator only, else 403. Stores the hash of a one-time code for a member, valid 7 days. A newer code replaces it. |
| `claim-recovery` | Needs the code, else 403. Gives the seat new credentials and deletes the old tokens in one step. |
| `upsert-wish` | Needs the member's token. The sender always comes from the token. |

The client picks its own credential (`authToken`). That's safe because the server still makes the `anon_<uuid>` user id, and a weak token only hurts the member who chose it. The server checks the format, and refuses a token already used in the group.

## Code

| Where | What |
|---|---|
| `src/lib/crypto.ts` | `newSecret`, `isLinkSecret`, `deriveAuthToken`, `deriveJoinProof`, `deriveWishKey`, `wrapSecret`/`unwrapSecret`, `encryptWish`/`decryptWish` |
| `src/lib/store.ts` | Generates `G`/`M` in `createGroup`/`joinGroup`; `sendAction` derives the wire token from the stored `M`; `getBoard` unwraps `G` and decrypts; `createWish` encrypts |
| `src/server/actions.ts` | As in the API contract |
| `src/server/db.ts` | What is stored, and its expiry |
| `scripts/test-crypto.ts` | Pure self-check: round trip, wrong recipient or key fails, wrap/unwrap, sizes |
| `scripts/verify-api.ts` | Responses carry no key material; wrong proof gets 403; malformed credentials get 400; a card round-trips through the API |

---

## Security properties

| Property | Status | Notes |
|---|---|---|
| Confidentiality vs. the server and DB readers | ✅ | Nothing stored or sent decrypts a wish |
| Confidentiality vs. other members' API calls | ✅ | the API checks the token before returning any data; received wishes only after the reveal gate |
| Integrity | ✅ | GCM tag; ciphertext bound to group and recipient |
| Per-recipient secrecy | ❌ | One key per group: a member who also gets a DB dump can read every wish in it |
| Forward secrecy / rotation | ❌ | `G` is never rotated, not even when a member is removed |
| Metadata privacy | ❌ | Who wrote to whom is plaintext; it feeds the progress count and the reveal gate |

## Trade-offs to accept

- **A lost link is replaced, not restored.** Losing both the private link and `localStorage` loses that seat's `M`, which nobody can restore. Someone who still has `G` can give the seat a new one: the creator, or the host with the invite link (`scripts/recover-link.ts`). The home page lists the groups saved on this device.
- **The web caveat.** The operator serves the JavaScript, so a malicious or compromised deploy could read secrets in the page. Only SRI or reproducible builds would narrow that.
- **The invite link is the key.** Anyone holding `/group/{id}#{G}` can join and decrypt; share it like a password.

## Revisit when

- **Members can be removed or groups get large.** One shared `G` means a removed member keeps the key. Rotating it would require re-wrapping for every member and re-encrypting every wish. Move to per-member X25519 keys with wishes encrypted to the recipient.
- **Anonymity becomes a promise.** Hiding who wrote to whom from the server needs sealed-sender-style metadata, a larger redesign.

---

## Why AES-GCM?

- Built into browsers (`crypto.subtle`) and Node, no dependency
- Authenticated: tampering is detected
- Hardware-accelerated and standard (TLS, Signal)
