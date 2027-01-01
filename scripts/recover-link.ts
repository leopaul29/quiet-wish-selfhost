/**
 * For the host: make a recovery link for anyone, including the creator of the group.
 * Needs the Redis variables of the deployed app. See "Lost links" in README.md.
 * Run: pnpm recover "<invite link>" "<member name or id>"
 */
import { deriveAuthToken, deriveJoinProof, isLinkSecret, newSecret } from '../src/lib/crypto';
import { readGroup, writeRecovery, type Member, type Meta } from '../src/server/db';
import { isGroupId, sha256 } from '../src/server/validate';

async function main() {
    const [link, who] = process.argv.slice(2);
    const url = URL.canParse(link) ? new URL(link) : null;
    const groupId = url?.pathname.match(/^\/group\/([^/]+)$/)?.[1];
    const groupSecret = url?.hash.slice(1) ?? '';
    if (!url || !isGroupId(groupId) || !isLinkSecret(groupSecret) || !who) {
        throw new Error('Usage: pnpm recover "<whole invite link>" "<member name or id>"');
    }
    const group = await readGroup(groupId);
    if (!group) throw new Error('Group not found in this database');
    const meta = group.meta as Meta;
    // A wrong secret would give a page whose cards cannot be read
    if (await sha256(await deriveJoinProof(groupSecret)) !== meta.invite_hash) throw new Error('This invite link is not valid for the group');

    const members = Object.entries(group).filter(([field]) => field.startsWith('member:'))
        .map(([field, value]) => ({ id: field.slice('member:'.length), name: (value as Member).displayName }));
    const found = members.filter(m => m.id === who || m.name === who);
    if (found.length !== 1) {
        throw new Error(`${found.length ? 'Several members have' : 'No member has'} this name. Use an id:\n${members.map(m => `  ${m.id}  ${m.name}`).join('\n')}`);
    }

    const code = newSecret();
    await writeRecovery(groupId, meta, found[0].id, await deriveAuthToken(code));
    console.log(`Recovery link for ${found[0].name}. It works once, for 7 days:\n${url.origin}/recover/${groupId}?openExternalBrowser=1#${code}.${groupSecret}`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
