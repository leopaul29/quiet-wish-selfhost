import { randomUUID } from 'node:crypto';
import { claimSeat, deleteFields, readGroup, writeFields, writeRecovery, type GroupHash, type Member, type Meta, type Recovery, type StoredWish } from './db';
import { computeGroupStats } from './groupStats';
import { isRevealPassed } from './reveal';
import {
    cleanText, isDerivedSecret, isGroupId, isWrappedKey, sha256,
    MAX_GROUP_NAME_LENGTH, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH,
} from './validate';

/** An error whose message is safe to show to the client. */
export class ApiError extends Error {
    constructor(message: string, readonly status = 400) { super(message); }
}

type Data = Record<string, unknown>;

const CREDENTIAL_ERROR = 'joinProof, authToken and wrappedKey are required (update the app)';

const metaOf = (group: GroupHash) => group.meta as Meta;

const publicGroup = (id: string, { name, year, reveal_at }: Meta) => ({ id, name, year, reveal_at });

function requireCredentials(data: Data) {
    const { joinProof, authToken, wrappedKey } = data;
    if (!isDerivedSecret(joinProof) || !isDerivedSecret(authToken) || !isWrappedKey(wrappedKey)) {
        throw new ApiError(CREDENTIAL_ERROR);
    }
    return { joinProof, authToken, wrappedKey };
}

const newUserId = () => `anon_${randomUUID()}`;

/**
 * The fields of a new member. The id is made here, so a client can never claim
 * someone else's. The member brings their own token (derived in the browser from
 * their private link), of which only the hash is stored, and their wrapped copy
 * of the group secret, which only that link can unwrap.
 */
async function newMemberFields(displayName: string, authToken: string, wrappedKey: string, userId = newUserId()): Promise<GroupHash> {
    return {
        [`member:${userId}`]: { displayName, wrappedKey },
        [`token:${await sha256(authToken)}`]: { userId },
    };
}

/**
 * The group and the member proven by the request's token. The token is the only
 * credential: identity never comes from the rest of the body. An unknown group
 * gets the same answer as a wrong token.
 */
async function authenticate(data: Data) {
    const { groupId, token } = data;
    if (!isDerivedSecret(token)) throw new ApiError('A valid access token is required for this action', 401);
    const group = isGroupId(groupId) ? await readGroup(groupId) : null;
    const owner = group?.[`token:${await sha256(token)}`] as { userId: string } | undefined;
    if (!group || !owner) throw new ApiError('Invalid or expired access token', 401);
    return { groupId: groupId as string, group, userId: owner.userId };
}

async function createGroup(data: Data) {
    const name = cleanText(data.name, MAX_GROUP_NAME_LENGTH);
    const displayName = cleanText(data.displayName, MAX_NAME_LENGTH);
    if (!name || !displayName) {
        throw new ApiError(`Group name (max ${MAX_GROUP_NAME_LENGTH}) and your name (max ${MAX_NAME_LENGTH}) are required`);
    }
    const { joinProof, authToken, wrappedKey } = requireCredentials(data);

    const id = randomUUID();
    const year = new Date().getUTCFullYear() + 1;
    // A date at 00:00 UTC; each viewer reaches it at their own midnight (see reveal.ts)
    const userId = newUserId();
    const meta: Meta = { name, year, reveal_at: `${year}-01-01T00:00:00Z`, invite_hash: await sha256(joinProof), created_by: userId };
    await writeFields(id, meta.reveal_at, { meta, ...await newMemberFields(displayName, authToken, wrappedKey, userId) });
    return { id };
}

/** Public: the join screen shows the group's name before anyone has a token. */
async function getGroup({ groupId }: Data) {
    const group = isGroupId(groupId) ? await readGroup(groupId) : null;
    if (!group) throw new ApiError('Group not found', 404);
    return publicGroup(groupId as string, metaOf(group));
}

/**
 * Requires the join proof derived from the secret part of the invite link, not
 * just the group id, which appears in every member's private link.
 */
async function joinGroup(data: Data) {
    const { groupId } = data;
    const displayName = cleanText(data.displayName, MAX_NAME_LENGTH);
    if (!displayName) throw new ApiError(`Your name (max ${MAX_NAME_LENGTH}) is required`);
    const { joinProof, authToken, wrappedKey } = requireCredentials(data);

    const group = isGroupId(groupId) ? await readGroup(groupId) : null;
    // No such group gets the same answer as a wrong proof, so the id alone reveals nothing
    if (!group || await sha256(joinProof) !== metaOf(group).invite_hash) {
        throw new ApiError('Invalid invite link', 403);
    }
    if (`token:${await sha256(authToken)}` in group) throw new ApiError('Already joined', 409);
    await writeFields(groupId as string, metaOf(group).reveal_at, await newMemberFields(displayName, authToken, wrappedKey));
    return { joined: true };
}

/** For the creator of the group only. Deletes the cards that person wrote and received too. */
async function removeMember(data: Data) {
    const { groupId, group, userId } = await authenticate(data);
    const { memberId } = data;
    if (typeof memberId !== 'string' || !memberId) throw new ApiError('Member ID is required');
    if (metaOf(group).created_by !== userId) throw new ApiError('Only the creator of the group can remove someone', 403);
    if (memberId === userId) throw new ApiError('The creator cannot leave the group');

    const theirs = [...tokensOf(group, memberId), ...Object.keys(group).filter(field => {
        const [, a, b] = field.split(':');
        return a === memberId || b === memberId;
    })];
    // Someone already removed is not an error: the result is what was asked for
    if (theirs.length) await deleteFields(groupId, theirs);
    return { removed: true };
}

const tokensOf = (group: GroupHash, memberId: string) => Object.entries(group)
    .filter(([field, value]) => field.startsWith('token:') && (value as { userId: string }).userId === memberId)
    .map(([field]) => field);

/**
 * For the creator only: let someone who lost their private link back into their seat.
 * The browser makes the code and sends only a token derived from it.
 */
async function createRecovery(data: Data) {
    const { groupId, group, userId } = await authenticate(data);
    const { memberId, recoveryToken } = data;
    if (!isDerivedSecret(recoveryToken)) throw new ApiError('recoveryToken is required');
    if (metaOf(group).created_by !== userId) throw new ApiError('Only the creator of the group can send a new private link', 403);
    if (typeof memberId !== 'string' || !(`member:${memberId}` in group)) throw new ApiError('This person is not a member of this group');
    await writeRecovery(groupId, metaOf(group), memberId, recoveryToken);
    return { created: true };
}

/** Requires the one-time code. The old private links stop working, so a code used by someone else gets noticed. */
async function claimRecovery(data: Data) {
    const { groupId, recoveryToken, authToken, wrappedKey } = data;
    if (!isDerivedSecret(recoveryToken) || !isDerivedSecret(authToken) || !isWrappedKey(wrappedKey)) {
        throw new ApiError('recoveryToken, authToken and wrappedKey are required');
    }
    const group = isGroupId(groupId) ? await readGroup(groupId) : null;
    const hash = await sha256(recoveryToken);
    const memberId = Object.entries(group ?? {}).find(([field, value]) =>
        field.startsWith('recovery:') && (value as Recovery).hash === hash && (value as Recovery).expires > Date.now()
    )?.[0].slice('recovery:'.length);
    const member = memberId && group?.[`member:${memberId}`] as Member | undefined;
    if (!group || !memberId || !member) throw new ApiError('Invalid or used recovery link', 403);
    if (`token:${await sha256(authToken)}` in group) throw new ApiError('Already joined', 409);

    const credentials = await newMemberFields(member.displayName, authToken, wrappedKey, memberId);
    if (!await claimSeat(groupId as string, memberId, credentials, tokensOf(group, memberId))) {
        throw new ApiError('Invalid or used recovery link', 403);
    }
    return { claimed: true };
}

/** Writing and editing stay open after the reveal: friends write on the day too. */
async function upsertWish(data: Data) {
    const { groupId, group, userId } = await authenticate(data);
    const { toUserId, message, backgroundId } = data;

    if (typeof message !== 'string' || !message || message.length > MAX_MESSAGE_LENGTH) {
        throw new ApiError('Message is missing or too long');
    }
    if (typeof toUserId !== 'string' || !(`member:${toUserId}` in group)) {
        throw new ApiError('Recipient is not a member of this group');
    }
    const background_id = typeof backgroundId === 'number' && Number.isInteger(backgroundId)
        && backgroundId >= 1 && backgroundId <= 10 ? backgroundId : 1;
    await writeFields(groupId, metaOf(group).reveal_at, { [`wish:${userId}:${toUserId}`]: { message, background_id } });
    return { saved: true };
}

/** Everything a member's screen needs, from one read of the group. */
async function getBoard(data: Data) {
    const { groupId, group, userId } = await authenticate(data);
    const meta = metaOf(group);

    const members: { user_id: string; profile: { display_name: string } }[] = [];
    const wishes: { id: string; from_user_id: string; to_user_id: string; message: string; background_id: number }[] = [];
    for (const [field, value] of Object.entries(group)) {
        const [kind, a, b] = field.split(':');
        if (kind === 'member') {
            members.push({ user_id: a, profile: { display_name: (value as Member).displayName } });
        // A card saved while its writer or reader was being removed can be left behind
        } else if (kind === 'wish' && `member:${a}` in group && `member:${b}` in group) {
            wishes.push({ id: `${a}:${b}`, from_user_id: a, to_user_id: b, ...(value as StoredWish) });
        }
    }

    // Both gates are enforced here: the reveal date must have passed in the viewer's
    // time zone AND they must have written the card to themselves.
    const hasSelfWish = `wish:${userId}:${userId}` in group;
    const isRevealed = isRevealPassed(meta.reveal_at, data.utcOffsetMinutes);
    const received = hasSelfWish && isRevealed
        ? wishes.filter(w => w.to_user_id === userId && w.from_user_id !== userId)
        : [];

    const me = group[`member:${userId}`] as Member;
    return {
        identity: { userId, groupId, displayName: me.displayName, wrappedKey: me.wrappedKey },
        group: { ...publicGroup(groupId, meta), created_by: meta.created_by },
        members,
        sent: wishes.filter(w => w.from_user_id === userId),
        received: { hasSelfWish, isRevealed, wishes: received },
        stats: computeGroupStats(members.map(m => m.user_id), wishes, userId),
    };
}

export const ACTIONS = new Map<unknown, (data: Data) => Promise<unknown>>([
    ['create-group', createGroup],
    ['get-group', getGroup],
    ['join-group', joinGroup],
    ['remove-member', removeMember],
    ['create-recovery', createRecovery],
    ['claim-recovery', claimRecovery],
    ['upsert-wish', upsertWish],
    ['get-board', getBoard],
]);

/** Actions that add a member, under the tighter rate limit. */
export const WRITE_ACTIONS = new Set<unknown>(['create-group', 'join-group']);
