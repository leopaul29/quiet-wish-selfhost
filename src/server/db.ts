/**
 * Storage: one Redis hash per group, `group:{id}`, with these fields.
 *   meta               name, reveal date, hash of the join proof, who created the group
 *   member:{userId}    display name and wrapped group key
 *   token:{sha256}     which member a token belongs to
 *   wish:{from}:{to}   ciphertext and picture
 * Every card is its own field, so members can save at the same time without
 * overwriting each other.
 */
import { Redis } from '@upstash/redis';
import { sha256 } from './validate';

export type Meta = { name: string; year: number; reveal_at: string; invite_hash: string; created_by?: string };
export type Member = { displayName: string; wrappedKey: string };
export type StoredWish = { message: string; background_id: number };
type Token = { userId: string };
type Field = Meta | Member | StoredWish | Token;
export type GroupHash = Record<string, Field>;

const DAYS_KEPT_AFTER_REVEAL = 30;

// Created on first use: the build must work before a database is connected
let client: Redis | undefined;
const redis = () => client ??= Redis.fromEnv();

export const groupKey = (id: string) => `group:${id}`;

/** All fields of a group, or null when it does not exist or has expired. */
export const readGroup = (id: string) => redis().hgetall<GroupHash>(groupKey(id));

// One script is one atomic command: no field is ever stored without the expiry
const WRITE_FIELDS = `
redis.call('HSET', KEYS[1], unpack(ARGV, 2))
return redis.call('EXPIREAT', KEYS[1], ARGV[1])`;

/**
 * Write fields of a group and set its expiry in one step. The date comes
 * from the reveal, so it never moves, and a write that lands just after the
 * group expired is deleted at once instead of bringing back a group with no expiry.
 */
export async function writeFields(id: string, revealAt: string, fields: GroupHash) {
    const expiresAt = Date.parse(revealAt) / 1000 + DAYS_KEPT_AFTER_REVEAL * 86_400;
    await redis().eval(WRITE_FIELDS, [groupKey(id)], [expiresAt, ...Object.entries(fields).flat()]);
}

/** One command, so a member and their cards go together. */
export const deleteFields = (id: string, fields: string[]) => redis().hdel(groupKey(id), ...fields);

// Requests per IP per window. Creating and joining write new members, so they get
// a much tighter budget. A family or party on one Wi-Fi shares an IP, hence 30 joins
// an hour rather than a handful.
const RATE_LIMITS = {
    all: { limit: 300, windowSeconds: 60 },
    write: { limit: 30, windowSeconds: 3600 },
};

/**
 * Count one request for this IP; false once over the limit. The IP is stored
 * hashed, never in clear.
 */
export async function withinRateLimit(ip: string, bucket: keyof typeof RATE_LIMITS): Promise<boolean> {
    const { limit, windowSeconds } = RATE_LIMITS[bucket];
    const window = Math.floor(Date.now() / 1000 / windowSeconds);
    const key = `rate:${bucket}:${await sha256(ip)}:${window}`;
    const [hits] = await redis().pipeline().incr(key).expire(key, windowSeconds).exec<[number, number]>();
    return hits <= limit;
}
