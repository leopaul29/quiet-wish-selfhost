/**
 * Integration + security check of the API against a running app and its Redis.
 * Run: pnpm build && pnpm start, then `pnpm test:api` with the same Redis variables.
 * Use a local or test database: it creates groups, and deletes them at the end.
 */
import { Redis } from '@upstash/redis';
import { newSecret, deriveAuthToken, deriveJoinProof, deriveWishKey, wrapSecret, unwrapSecret, encryptWish, decryptWish } from '../src/lib/crypto';

const API_URL = `${process.env.APP_URL || 'http://localhost:3000'}/api`;
const redis = Redis.fromEnv();
const createdGroups: string[] = [];

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
    console.log(`${ok ? '✅' : '❌'} ${label}`);
    if (!ok) {
        failures++;
        if (detail !== undefined) console.log('   ', JSON.stringify(detail));
    }
}

// A random address per run, so that repeated runs do not hit the hourly limit
const randomIp = () => `test-${crypto.randomUUID()}`;
const runIp = randomIp();

async function call(action: string, data: Record<string, unknown> = {}, ip = runIp) {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-real-ip': ip },
        body: JSON.stringify({ action, data }),
    });
    return { status: res.status, body: await res.json() };
}

// A member as their browser would build them: a private link secret M, the
// token derived from it, and their wrapped copy of the group secret G.
async function newMember(G: string) {
    const M = newSecret();
    return { M, authToken: await deriveAuthToken(M), wrappedKey: await wrapSecret(M, G) };
}

async function createGroup(G: string, displayName: string) {
    const cred = await newMember(G);
    const created = await call('create-group', {
        name: `Test ${displayName}`, displayName, joinProof: await deriveJoinProof(G), authToken: cred.authToken, wrappedKey: cred.wrappedKey,
    });
    if (created.body.data?.id) createdGroups.push(created.body.data.id);
    return { created, cred, groupId: created.body.data?.id as string };
}

const leaksKeyMaterial = (body: unknown) => /invite_hash|token:|"token/.test(JSON.stringify(body));

async function main() {
    // --- Happy path -------------------------------------------------------
    const G = newSecret();
    const joinProof = await deriveJoinProof(G);
    const { created, cred: ownerCred, groupId } = await createGroup(G, 'Owner');
    check('create-group returns only the id', created.status === 200 && Object.keys(created.body.data).join() === 'id', created);
    const ownerToken = ownerCred.authToken;

    const memberCred = await newMember(G);
    const joined = await call('join-group', { groupId, joinProof, displayName: 'Member', authToken: memberCred.authToken, wrappedKey: memberCred.wrappedKey });
    check('join-group with the join proof succeeds', joined.body.data?.joined === true, joined);
    const memberToken = memberCred.authToken;

    const board = async (token: string, more = {}) => (await call('get-board', { groupId, token, ...more })).body.data;
    const owner = (await board(ownerToken)).identity;
    const member = (await board(memberToken)).identity;
    check('ids are made by the server', owner.userId.startsWith('anon_') && member.userId.startsWith('anon_') && owner.userId !== member.userId);
    check('names come from the membership', owner.displayName === 'Owner' && member.displayName === 'Member');
    check('each member gets only their own wrapped key', owner.wrappedKey === ownerCred.wrappedKey && member.wrappedKey === memberCred.wrappedKey);
    check('a member unwraps the group secret with their private link', await unwrapSecret(memberCred.M, member.wrappedKey) === G);

    const wishKey = await deriveWishKey(G);
    const toOwner = { groupId, toId: owner.userId };
    const send = async (token: string, toUserId: string, text: string) => call('upsert-wish', {
        groupId, token, toUserId, backgroundId: 2, message: await encryptWish(wishKey, text, { groupId, toId: toUserId }),
    });
    check('the longest card fits', (await send(memberToken, owner.userId, '🎍'.repeat(250))).status === 200);

    // --- Reveal -----------------------------------------------------------
    const setReveal = async (date: string) => {
        const meta = await redis.hget<Record<string, unknown>>(`group:${groupId}`, 'meta');
        await redis.hset(`group:${groupId}`, { meta: { ...meta, reveal_at: date } });
    };
    const today = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
    // A fixed date well ahead, so the check also passes on December 31st
    await setReveal(new Date(Date.parse(today) + 10 * 86_400_000).toISOString());

    let mine = await board(ownerToken, { utcOffsetMinutes: 0 });
    check('the owner sees that someone wrote, not the card', mine.stats.receivedCount === 1 && mine.received.wishes.length === 0, mine);
    await send(ownerToken, owner.userId, 'Bonne année');
    mine = await board(ownerToken, { utcOffsetMinutes: 100_000 });
    check('cards stay sealed before the date, even with a faked time zone', mine.received.hasSelfWish && mine.received.wishes.length === 0, mine);
    check('a board response carries no key material', !leaksKeyMaterial(mine), mine);
    check('a card round-trips encrypted', await decryptWish(wishKey, mine.sent[0].message, toOwner) === 'Bonne année' && mine.sent[0].background_id === 2);

    await setReveal(today);
    const opened = await board(ownerToken, { utcOffsetMinutes: 0 });
    check('after the date the card opens, signed', opened.received.wishes.length === 1 && opened.received.wishes[0].from_user_id === member.userId, opened);
    await send(ownerToken, member.userId, 'Hello');
    const noSelf = await board(memberToken, { utcOffsetMinutes: 0 });
    check('without a card to yourself, nothing opens', noSelf.stats.receivedCount === 1 && noSelf.received.wishes.length === 0, noSelf);

    // --- Simultaneous saves -----------------------------------------------
    const crowdG = newSecret();
    const crowd = await createGroup(crowdG, 'Host');
    const guests = await Promise.all(Array.from({ length: 15 }, () => newMember(crowdG)));
    const crowdProof = await deriveJoinProof(crowdG);
    await Promise.all(guests.map((g, i) => call('join-group', {
        groupId: crowd.groupId, joinProof: crowdProof, displayName: `Guest ${i}`, authToken: g.authToken, wrappedKey: g.wrappedKey,
    }, randomIp())));
    const host = { groupId: crowd.groupId, token: crowd.cred.authToken };
    const full = (await call('get-board', host)).body.data;
    check('15 people joining at once are all kept', full.members.length === 16, full.members.length);
    await Promise.all(guests.map(g => call('upsert-wish', { groupId: crowd.groupId, token: g.authToken, toUserId: full.identity.userId, message: 'x' })));
    const after = (await call('get-board', host)).body.data;
    check('15 cards saved at once are all kept', after.stats.receivedCount === 15, after.stats);

    // --- Removing someone -------------------------------------------------
    const [guest, other] = full.members.filter((m: { user_id: string }) => m.user_id !== full.identity.userId);
    const guestOf = async (userId: string) => {
        for (const g of guests) {
            const { body } = await call('get-board', { groupId: crowd.groupId, token: g.authToken });
            if (body.data.identity.userId === userId) return g.authToken;
        }
        throw new Error('guest not found');
    };
    const guestToken = await guestOf(guest.user_id);
    const otherToken = await guestOf(other.user_id);
    check('the board says who created the group', full.group.created_by === full.identity.userId, full.group);
    await call('upsert-wish', { ...host, toUserId: guest.user_id, message: 'x' });
    await call('upsert-wish', { ...host, toUserId: other.user_id, message: 'x' });
    const remove = async (token: string, memberId?: string) => (await call('remove-member', { groupId: crowd.groupId, token, memberId })).status;
    check('remove-member by someone else than the creator is rejected', await remove(otherToken, guest.user_id) === 403);
    check('remove-member with a token from another group is rejected', await remove(ownerToken, guest.user_id) === 401);
    check('the creator cannot remove themselves', await remove(host.token, full.identity.userId) === 400);
    check('the creator removes a member', await remove(host.token, guest.user_id) === 200);
    // As if the removed guest had saved a card at the same moment
    await redis.hset(`group:${crowd.groupId}`, { [`wish:${guest.user_id}:${full.identity.userId}`]: { message: 'x', background_id: 1 } });
    const left = (await call('get-board', host)).body.data;
    check('the cards they wrote and received are gone, the others stay',
        left.members.length === 15 && left.stats.receivedCount === 14 && left.sent.map((w: { to_user_id: string }) => w.to_user_id).join() === other.user_id, left);
    const fields = Object.keys(await redis.hgetall(`group:${crowd.groupId}`) ?? {});
    check('nothing else about them is stored', fields.filter(f => f.includes(guest.user_id)).length === 1 && fields.filter(f => f.startsWith('token:')).length === 15, fields);
    check('their private link stops working', (await call('get-board', { groupId: crowd.groupId, token: guestToken })).status === 401);

    // --- Lost link --------------------------------------------------------
    const lost = other.user_id;
    const recover = async (token: string, memberId: string, recoveryToken?: string) =>
        (await call('create-recovery', { groupId: crowd.groupId, token, memberId, recoveryToken })).status;
    const claim = async (recoveryToken: string, cred: { authToken: string; wrappedKey: string }) =>
        (await call('claim-recovery', { groupId: crowd.groupId, recoveryToken, authToken: cred.authToken, wrappedKey: cred.wrappedKey })).status;
    const newCode = () => deriveAuthToken(newSecret());
    const [firstCode, code] = [await newCode(), await newCode()];
    const [back, thief] = [await newMember(crowdG), await newMember(crowdG)];
    check('create-recovery by someone else than the creator is rejected', await recover(otherToken, full.identity.userId, code) === 403);
    check('create-recovery with a token from another group is rejected', await recover(ownerToken, lost, code) === 401);
    check('create-recovery for someone removed is rejected', await recover(host.token, guest.user_id, code) === 400);
    check('create-recovery without a code is rejected', await recover(host.token, lost) === 400);
    check('the creator makes a recovery link', await recover(host.token, lost, firstCode) === 200 && await recover(host.token, lost, code) === 200);
    check('a newer recovery link replaces the one before', await claim(firstCode, back) === 403);
    check('until it is used, the old private link works', (await call('get-board', { groupId: crowd.groupId, token: otherToken })).status === 200);
    check('a recovery claim cannot take a token already in use', await claim(code, { ...back, authToken: host.token }) === 409);
    const claimed = [await Promise.all([claim(code, back), claim(code, thief)]), await claim(code, thief)].flat();
    check('of several claims, only one gets the seat', claimed.slice(0, 2).sort().join() === '200,403' && claimed[2] === 403, claimed);
    const winner = claimed[0] === 200 ? back : thief;
    const seat = (await call('get-board', { groupId: crowd.groupId, token: winner.authToken })).body.data;
    check('the seat keeps its id, name and cards', seat.identity.userId === lost && seat.identity.displayName === other.profile.display_name && seat.sent.length === 1 && seat.stats.receivedCount === 1, seat);
    check('the new private link unwraps the group secret', await unwrapSecret(winner.M, seat.identity.wrappedKey) === crowdG);
    check('the old private link stops working', (await call('get-board', { groupId: crowd.groupId, token: otherToken })).status === 401);
    check('the group keeps its expiry', await redis.ttl(`group:${crowd.groupId}`) > 0);
    const expiredCode = await newCode();
    await recover(host.token, lost, expiredCode);
    const stored = await redis.hget<object>(`group:${crowd.groupId}`, `recovery:${lost}`);
    await redis.hset(`group:${crowd.groupId}`, { [`recovery:${lost}`]: { ...stored, expires: Date.now() - 1 } });
    check('a recovery link older than 7 days is rejected', await claim(expiredCode, await newMember(crowdG)) === 403);
    const removedCode = await newCode();
    await recover(host.token, lost, removedCode);
    await remove(host.token, lost);
    check('removing someone cancels their recovery link', await claim(removedCode, await newMember(crowdG)) === 403);

    // --- Expiry -----------------------------------------------------------
    const reveal = Date.parse((await call('get-group', { groupId: crowd.groupId })).body.data.reveal_at);
    const expected = (reveal + 30 * 86_400_000 - Date.now()) / 1000;
    check('a group expires 30 days after the reveal', Math.abs(await redis.ttl(`group:${crowd.groupId}`) - expected) < 5);
    // The date moved to the past makes this save land after the expiry
    await setReveal('2020-01-01T00:00:00Z');
    await send(ownerToken, owner.userId, 'Too late');
    check('a save after the expiry never brings the group back', await redis.exists(`group:${groupId}`) === 0);
    check('an expired group is gone for its members', (await call('get-board', { groupId, token: ownerToken })).status === 401);

    // --- Attacks ----------------------------------------------------------
    const target = crowd.groupId;
    const publicGroup = await call('get-group', { groupId: target });
    check('get-group gives the name and date only', Object.keys(publicGroup.body.data).sort().join() === 'id,name,reveal_at,year', publicGroup);
    check('an id that is not a UUID is not found', (await call('get-group', { groupId: '*' })).status === 404);

    const intruder = await newMember(newSecret());
    const join = async (more: object) => (await call('join-group', { groupId: target, displayName: 'Intruder', authToken: intruder.authToken, wrappedKey: intruder.wrappedKey, ...more })).status;
    check('join-group without a join proof is rejected', await join({}) === 400);
    check('join-group with the wrong join proof is rejected', await join({ joinProof: await deriveJoinProof(newSecret()) }) === 403);
    check('join-group with a malformed token is rejected', await join({ joinProof: crowdProof, authToken: 'password' }) === 400);
    check('join-group twice with the same token is rejected', await join({ joinProof: crowdProof, authToken: guests[0].authToken }) === 409);

    check('get-board without a token is rejected', (await call('get-board', { groupId: target })).status === 401);
    const stranger = await createGroup(newSecret(), 'Stranger');
    const strangerData = { groupId: target, token: stranger.cred.authToken };
    check('a token from another group cannot read', (await call('get-board', strangerData)).status === 401);
    check('a token from another group cannot write', (await call('upsert-wish', { ...strangerData, toUserId: full.identity.userId, message: 'x' })).status === 401);

    const write = async (more: object) => (await call('upsert-wish', { ...host, toUserId: full.identity.userId, message: 'x', ...more })).status;
    check('a card to a non-member is rejected', await write({ toUserId: 'anon_not_a_member' }) === 400);
    check('a card over 2048 characters is rejected', await write({ message: 'x'.repeat(2049) }) === 400);
    check('an unknown action is rejected', (await call('constructor')).status === 400);
    const badBody = await fetch(API_URL, { method: 'POST', body: 'not json' });
    check('a body that is not JSON is rejected', badBody.status === 400);

    const floodIp = randomIp();
    const flood = [];
    for (let i = 0; i < 31; i++) flood.push((await call('create-group', {}, floodIp)).status);
    check('the 31st group creation in an hour is refused', flood.slice(0, 30).every(s => s === 400) && flood[30] === 429, flood);
}

main()
    .catch(error => { failures++; console.error(error); })
    .finally(async () => {
        if (createdGroups.length) await redis.del(...createdGroups.map(id => `group:${id}`));
        console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
        process.exit(failures ? 1 : 0);
    });
