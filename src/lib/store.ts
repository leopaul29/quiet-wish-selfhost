// Client-side Interface for the API DB
// We keep the Types

import { newSecret, isLinkSecret } from './secret';
import { utcOffsetMinutes } from './reveal';

export type Wish = {
    id: string
    groupId: string
    fromId: string
    toId: string
    content: string
    isSelfWish: boolean
    print: number  // which picture is on the card, see PRINTS in components/nengajo.tsx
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
    inviteSecret: string  // what follows `#` in the invite link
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
// are authenticated automatically.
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

// The new private link each recovery link is being exchanged for. Kept for a retry: when the
// answer to a claim that worked gets lost, the same link still opens the seat.
const claims = new Map<string, string>();

// Identity comes only from the member token; the server mints user ids.
type Payload = { token?: string | null; groupId?: string; [key: string]: unknown };

async function sendAction(action: string, payload: Payload = {}) {
    lastApiStatus = 0;
    try {
        // Prefer an explicitly passed link secret; otherwise look one up for the target group.
        const { token: explicitToken, ...restPayload } = payload;
        const linkSecret = explicitToken || getStoredToken(restPayload.groupId);
        const token = isLinkSecret(linkSecret) ? linkSecret : null;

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

    // The secrets of the invite link and of the creator's private link are made here.
    // Returns { id, token } where token is the private link secret.
    createGroup: async (name: string, displayName: string) => {
        const linkSecret = newSecret();
        const group = await sendAction('create-group', { name, displayName, newToken: linkSecret, inviteSecret: newSecret() });
        if (!group?.id) return null;
        saveToken(group.id, linkSecret);
        return { id: group.id as string, token: linkSecret };
    },

    // `inviteSecret` is the invite link's fragment.
    // Returns { token } with the new private link secret.
    joinGroup: async (groupId: string, inviteSecret: string, displayName: string) => {
        if (!isLinkSecret(inviteSecret)) {
            lastApiError = 'Invalid invite link';
            return null;
        }

        const linkSecret = newSecret();
        const result = await sendAction('join-group', { groupId, displayName, newToken: linkSecret, inviteSecret });
        if (!result?.joined) return null;
        // Whoever used this device before saved their own link, not this one
        try { localStorage.removeItem(linkSavedKey(groupId)); } catch { /* storage blocked */ }
        saveToken(groupId, linkSecret);
        return { token: linkSecret };
    },

    // Returns null on failure
    createWish: (wish: Wish) => sendAction('upsert-wish', {
        groupId: wish.groupId,
        toUserId: wish.toId,
        message: wish.content,
        backgroundId: wish.print
    }),

    // Creator only. Deletes the cards this member wrote and received too. Null on failure.
    removeMember: (groupId: string, memberId: string) => sendAction('remove-member', { groupId, memberId }),

    // Creator only. Returns the code of a one-time recovery link, or null on failure.
    createRecovery: async (groupId: string, memberId: string) => {
        const code = newSecret();
        const result = await sendAction('create-recovery', { groupId, memberId, recoveryCode: code });
        return result?.created ? code : null;
    },

    // Exchange a recovery link for a new private link, made here like any other.
    // Returns { token }, or null on failure.
    claimRecovery: async (groupId: string, code: string) => {
        if (!isLinkSecret(code)) {
            lastApiStatus = 403; // cut short: as useless as a used one
            return null;
        }
        const linkSecret = claims.get(code) ?? newSecret();
        claims.set(code, linkSecret);
        const result = await sendAction('claim-recovery', { groupId, recoveryCode: code, newToken: linkSecret });
        if (!result?.claimed && !(isLinkRejected() && await sendAction('get-board', { groupId, token: linkSecret }))) return null;
        try { localStorage.removeItem(linkSavedKey(groupId)); } catch { /* storage blocked */ }
        saveToken(groupId, linkSecret);
        return { token: linkSecret };
    },

    // Everything a member screen needs in one call: identity, group (with members
    // and the invite secret), wishes sent and received, and stats. `token` is the
    // private link secret. Null when it is invalid or not for this group.
    getBoard: async (groupId: string, token: string) => {
        // A URL without its #fragment falls back to the link saved on this device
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

        const group: Group = {
            ...board.group,
            creatorId: board.group.created_by,
            inviteSecret: board.group.invite_secret,
            members: (board.members ?? []).map((m: { user_id: string; profile?: { display_name?: string } }) => ({
                userId: m.user_id,
                displayName: m.profile?.display_name || m.user_id
            }))
        };

        // Received wishes never include self-wishes (the server excludes them), so dedupe is a safety net
        const rows: { id: string; message: string; from_user_id: string; to_user_id: string; background_id: number }[] =
            [...(Array.isArray(board.sent) ? board.sent : []), ...(board.received?.wishes ?? [])];
        const unique = rows.filter((w, i) => rows.findIndex(o => o.id === w.id) === i);

        const wishes: Wish[] = unique.map(w => ({
            id: w.id,
            groupId,
            content: w.message,
            fromId: w.from_user_id,
            toId: w.to_user_id,
            isSelfWish: w.to_user_id === w.from_user_id,
            print: w.background_id
        }));

        return {
            identity: board.identity as { userId: string; groupId: string; displayName: string },
            group,
            wishes,
            stats: board.stats as GroupStats,
        };
    }
};
