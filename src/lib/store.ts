// Client-side Interface for the API DB
// We keep the Types

import {
    newSecret, isLinkSecret, deriveAuthToken, deriveJoinProof,
    deriveWishKey, wrapSecret, unwrapSecret, encryptWish, decryptWish,
} from './crypto';
import { currentT } from './i18n';
import { utcOffsetMinutes } from './reveal';

export type Wish = {
    id: string
    groupId: string
    fromId: string
    toId: string
    content: string
    isSelfWish: boolean
    print: number  // which picture is on the card, see PRINTS in components/nengajo.tsx
    undecryptable?: boolean  // content then holds a localized notice, not the wish
}

export type GroupMember = {
    userId: string
    displayName: string
}

export type Group = {
    id: string
    name: string
    creatorId?: string  // the only one who can remove people
    members: GroupMember[]
    reveal_at?: string
    year?: number
    // The group secret G, unwrapped from the member's link and held only in the
    // browser: what follows `#` in the invite link, and the wish key material.
    // Undefined when it could not be recovered.
    inviteSecret?: string
}

export type GroupStats = {
    totalMembers: number;
    completedMembers: number;
    expectedWishes?: number;
    isReady: boolean;
    isUserReady?: boolean;
    receivedCount?: number;  // other members who wrote to this user
};

export type User = {
    id: string
    name: string
    email: string
}

// API Helpers
const API_URL = '/api';

// ---- Member token store -------------------------------------------------
// The secret in a member's private link is the only proof of identity (no
// accounts, no passwords). We persist one per group so group-scoped requests
// are authenticated automatically. It is the link secret M, from which the
// wire token is derived (the server never sees M).
function tokenKey(groupId: string) {
    return `qw_token_${groupId}`;
}

export function saveToken(groupId: string | undefined, token: string | undefined) {
    if (typeof window === 'undefined' || !groupId || !token) return;
    localStorage.setItem(tokenKey(groupId), token);
}

export function getStoredToken(groupId: string | undefined): string | null {
    if (typeof window === 'undefined' || !groupId) return null;
    return localStorage.getItem(tokenKey(groupId));
}

// Group names next to the tokens, so the home page can list this device's
// groups: the way back for someone who lost their private link.
export function saveGroupName(groupId: string, name: string | undefined) {
    if (!name) return;
    try { localStorage.setItem(`qw_name_${groupId}`, name); } catch { /* storage blocked */ }
}

// Whether this member said they saved their private link, so the board stops asking
const linkSavedKey = (groupId: string) => `qw_saved_${groupId}`;

export function markLinkSaved(groupId: string) {
    try { localStorage.setItem(linkSavedKey(groupId), '1'); } catch { /* storage blocked: asks again next time */ }
}

export function isLinkSaved(groupId: string) {
    try { return localStorage.getItem(linkSavedKey(groupId)) === '1'; } catch { return false; }
}

// A group whose link the server no longer knows (purged, or a link from before
// a reset) leaves the home page list.
function forgetGroup(groupId: string) {
    try {
        localStorage.removeItem(tokenKey(groupId));
        localStorage.removeItem(`qw_name_${groupId}`);
        localStorage.removeItem(linkSavedKey(groupId));
    } catch { /* storage blocked */ }
}

export function getSavedGroups(): { id: string; name: string; token: string }[] {
    if (typeof window === 'undefined') return [];
    try {
        return Object.keys(localStorage)
            .filter(k => k.startsWith('qw_token_'))
            .map(k => {
                const id = k.slice('qw_token_'.length);
                return { id, name: localStorage.getItem(`qw_name_${id}`) || id, token: localStorage.getItem(k)! };
            });
    } catch {
        return [];
    }
}

// Message and HTTP status of the last failed call, so screens can say why an
// action failed. Status 0 means the request never got an answer (network).
export let lastApiError = '';
export let lastApiStatus = 0;

// A link the server rejected, as opposed to a network or server problem
export const isLinkRejected = () => lastApiStatus === 401 || lastApiStatus === 403;

const wireTokens = new Map<string, Promise<string>>();
function toWireToken(linkSecret: string): Promise<string> {
    if (!wireTokens.has(linkSecret)) wireTokens.set(linkSecret, deriveAuthToken(linkSecret));
    return wireTokens.get(linkSecret)!;
}

// A member credential: a fresh private link secret M and what the server
// stores for it (the derived token, and the group secret wrapped under M).
async function newMemberCredential(groupSecret: string) {
    const linkSecret = newSecret();
    return {
        linkSecret,
        authToken: await deriveAuthToken(linkSecret),
        wrappedKey: await wrapSecret(linkSecret, groupSecret),
    };
}

// The credential each recovery link is being exchanged for. Kept for a retry: when the
// answer to a claim that worked gets lost, the same credential still opens the seat.
const claims = new Map<string, ReturnType<typeof newMemberCredential>>();

// Identity comes only from the member token; the server mints user ids.
type Payload = { token?: string | null; groupId?: string; [key: string]: unknown };

async function sendAction(action: string, payload: Payload = {}) {
    lastApiStatus = 0;
    try {
        // Prefer an explicitly passed link secret; otherwise look one up for the target group.
        const { token: explicitToken, ...restPayload } = payload;
        const linkSecret = explicitToken || getStoredToken(restPayload.groupId);
        const token = linkSecret && isLinkSecret(linkSecret) ? await toWireToken(linkSecret) : null;

        const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action,
                data: { ...restPayload, ...(token ? { token } : {}) }
            })
        });

        if (!res.ok) {
            lastApiStatus = res.status;
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'API Error');
        }

        const json = await res.json();
        return json.data;
    } catch (error) {
        console.error("API action failed:", error);
        lastApiError = error instanceof Error ? error.message : String(error);
        return null;
    }
}

export const mockDb = {
    // Public view for the join screen (name only); members use getBoard
    getGroup: async (id: string) => {
        return await sendAction('get-group', { groupId: id });
    },

    // The group secret G and the creator's link secret are made here and never
    // sent. Returns { id, token } where token is the private link secret.
    createGroup: async (name: string, displayName: string) => {
        const groupSecret = newSecret();
        const { linkSecret, authToken, wrappedKey } = await newMemberCredential(groupSecret);
        const group = await sendAction('create-group', {
            name, displayName, authToken, wrappedKey, joinProof: await deriveJoinProof(groupSecret)
        });
        if (!group?.id) return null;
        saveToken(group.id, linkSecret);
        return { id: group.id as string, token: linkSecret };
    },

    // `inviteSecret` is the invite link's fragment, the group secret G.
    // Returns { token } with the new private link secret.
    joinGroup: async (groupId: string, inviteSecret: string, displayName: string) => {
        if (!isLinkSecret(inviteSecret)) {
            lastApiError = 'Invalid invite link';
            return null;
        }

        const { linkSecret, authToken, wrappedKey } = await newMemberCredential(inviteSecret);
        const result = await sendAction('join-group', {
            groupId, displayName, authToken, wrappedKey, joinProof: await deriveJoinProof(inviteSecret)
        });
        if (!result?.joined) return null;
        // Whoever used this device before saved their own link, not this one
        try { localStorage.removeItem(linkSavedKey(groupId)); } catch { /* storage blocked */ }
        saveToken(groupId, linkSecret);
        return { token: linkSecret };
    },

    // Returns null on failure. Never sends plaintext.
    createWish: async (wish: Wish, group: Group) => {
        let message: string;
        try {
            if (!group.inviteSecret) throw new Error('No key for this group');
            message = await encryptWish(await deriveWishKey(group.inviteSecret), wish.content, { groupId: wish.groupId, toId: wish.toId });
        } catch (error) {
            console.error('[store] Encryption failed, wish not sent:', error);
            return null;
        }

        return await sendAction('upsert-wish', {
            groupId: wish.groupId,
            toUserId: wish.toId,
            message,
            backgroundId: wish.print
        });
    },

    // Creator only. Deletes the cards this member wrote and received too. Null on failure.
    removeMember: (groupId: string, memberId: string) => sendAction('remove-member', { groupId, memberId }),

    // Creator only. Returns the fragment of a one-time recovery link: a code made here,
    // then the group secret, which the new private link has to wrap again. Null on failure.
    createRecovery: async (group: Group, memberId: string) => {
        if (!group.inviteSecret) return null;
        const code = newSecret();
        const result = await sendAction('create-recovery', { groupId: group.id, memberId, recoveryToken: await deriveAuthToken(code) });
        return result?.created ? `${code}.${group.inviteSecret}` : null;
    },

    // Exchange a recovery link for a new private link, made here like any other.
    // Returns { token }, or null on failure.
    claimRecovery: async (groupId: string, fragment: string) => {
        const [code, groupSecret = ''] = fragment.split('.');
        if (!isLinkSecret(code) || !isLinkSecret(groupSecret)) {
            lastApiStatus = 403; // cut short: as useless as a used one
            return null;
        }
        if (!claims.has(fragment)) claims.set(fragment, newMemberCredential(groupSecret));
        const { linkSecret, authToken, wrappedKey } = await claims.get(fragment)!;
        const result = await sendAction('claim-recovery', { groupId, recoveryToken: await deriveAuthToken(code), authToken, wrappedKey });
        if (!result?.claimed && !(isLinkRejected() && await sendAction('get-board', { groupId, token: linkSecret }))) return null;
        try { localStorage.removeItem(linkSavedKey(groupId)); } catch { /* storage blocked */ }
        saveToken(groupId, linkSecret);
        return { token: linkSecret };
    },

    // Everything a member screen needs in one call: identity, group (with members
    // and the key held in the browser), decrypted wishes sent and received, and
    // stats. `token` is the private link secret. Null when it is invalid or not
    // for this group.
    getBoard: async (groupId: string, token: string) => {
        // A URL without its #fragment falls back to the link saved on this device;
        // the same secret must then unwrap the key, not the empty fragment.
        const linkSecret = token || getStoredToken(groupId) || '';
        // The offset lets the server open received wishes at this viewer's midnight
        const board = await sendAction('get-board', { groupId, token: linkSecret, utcOffsetMinutes: utcOffsetMinutes() });
        if (!board?.identity?.groupId) {
            if (lastApiStatus === 401 && linkSecret && getStoredToken(groupId) === linkSecret) forgetGroup(groupId);
            return null;
        }

        // Persist the token against its group so later calls (upsert-wish)
        // are authenticated automatically.
        saveToken(board.identity.groupId, linkSecret);
        saveGroupName(board.identity.groupId, board.group?.name);

        // Unwrap G with the link secret; only this member's link can.
        let inviteSecret: string | undefined;
        try {
            inviteSecret = await unwrapSecret(linkSecret, board.identity.wrappedKey);
        } catch (error) {
            console.error('[store] Could not unwrap the group key:', error);
        }
        const wishKey = inviteSecret ? await deriveWishKey(inviteSecret) : null;

        const group: Group = {
            ...board.group,
            creatorId: board.group.created_by,
            inviteSecret,
            members: (board.members ?? []).map((m: { user_id: string; profile?: { display_name?: string } }) => ({
                userId: m.user_id,
                displayName: m.profile?.display_name || m.user_id
            }))
        };

        // Received wishes never include self-wishes (the server excludes them), so dedupe is a safety net
        const rows: { id: string; message: string; from_user_id: string; to_user_id: string; background_id: number }[] =
            [...(Array.isArray(board.sent) ? board.sent : []), ...(board.received?.wishes ?? [])];
        const unique = rows.filter((w, i) => rows.findIndex(o => o.id === w.id) === i);

        // Never falls back to showing ciphertext: a wish that fails to decrypt
        // (or a group key that failed to unwrap) shows a notice instead.
        const readMessage = async (w: typeof rows[number]): Promise<{ content: string; undecryptable?: boolean }> => {
            try {
                if (!wishKey) throw new Error('No key for this group');
                return { content: await decryptWish(wishKey, w.message, { groupId, toId: w.to_user_id }) };
            } catch {
                return { content: currentT().wishUnreadable, undecryptable: true };
            }
        };

        const wishes: Wish[] = await Promise.all(unique.map(async w => ({
            id: w.id,
            groupId,
            ...await readMessage(w),
            fromId: w.from_user_id,
            toId: w.to_user_id,
            isSelfWish: w.to_user_id === w.from_user_id,
            print: w.background_id
        })));

        return {
            identity: board.identity as { userId: string; groupId: string; displayName: string },
            group,
            wishes,
            stats: board.stats as GroupStats,
        };
    }
};
