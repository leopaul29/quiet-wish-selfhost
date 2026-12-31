/**
 * The reveal opens at midnight on the reveal date in the viewer's own time zone.
 * groups.reveal_at holds that date at 00:00 UTC; the server applies the same rule
 * with the UTC offset getBoard sends (src/server/reveal.ts).
 */
export function localRevealTime(revealAt: string): Date {
    const date = new Date(revealAt);
    return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Minutes east of UTC, as the server's reveal gate expects. */
export const utcOffsetMinutes = () => -new Date().getTimezoneOffset();
