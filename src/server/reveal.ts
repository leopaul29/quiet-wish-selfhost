/**
 * Wishes open at midnight on the reveal date in each viewer's own time zone.
 * The group's reveal_at holds that date at 00:00 UTC,
 * so a viewer at UTC+offset reaches it at reveal_at - offset.
 *
 * The offset comes from the viewer's browser, so it is clamped to real time
 * zones (UTC-12 to UTC+14): faking one can open the mailbox at most 14 hours
 * before the viewer's own midnight. Without one, UTC midnight applies.
 * Pure (no Next.js or Redis) so scripts/test-reveal.ts can run it under Node.
 */
const MIN_OFFSET = -12 * 60;
const MAX_OFFSET = 14 * 60;

export function viewerOffsetMinutes(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(Math.max(Math.round(value), MIN_OFFSET), MAX_OFFSET)
        : 0;
}

export function isRevealPassed(revealAt: string, utcOffsetMinutes: unknown, now: Date = new Date()): boolean {
    return now.getTime() >= new Date(revealAt).getTime() - viewerOffsetMinutes(utcOffsetMinutes) * 60_000;
}
