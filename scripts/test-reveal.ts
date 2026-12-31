/**
 * Self-check for the local-midnight reveal (run: npx tsx scripts/test-reveal.ts).
 * No network, no DB: the server gate and the browser countdown are pure.
 */
import { isRevealPassed, viewerOffsetMinutes } from '../src/server/reveal';
import { localRevealTime } from '../src/lib/reveal';

function check(label: string, ok: boolean) {
    if (!ok) throw new Error(label);
    console.log(`✅ ${label}`);
}

const revealAt = '2027-01-01T00:00:00Z';
const at = (iso: string) => new Date(iso);
const JST = 9 * 60, PARIS = 60;

check('Tokyo opens at its midnight (15:00 UTC the day before)',
    !isRevealPassed(revealAt, JST, at('2026-12-31T14:59:59Z')) && isRevealPassed(revealAt, JST, at('2026-12-31T15:00:00Z')));
check('Paris opens at its midnight (23:00 UTC), 8 hours after Tokyo',
    !isRevealPassed(revealAt, PARIS, at('2026-12-31T22:59:59Z')) && isRevealPassed(revealAt, PARIS, at('2026-12-31T23:00:00Z')));
check('no offset means UTC midnight',
    !isRevealPassed(revealAt, undefined, at('2026-12-31T23:59:59Z')) && isRevealPassed(revealAt, undefined, at('2027-01-01T00:00:00Z')));
check('offsets are clamped to real time zones', viewerOffsetMinutes(100_000) === 14 * 60 && viewerOffsetMinutes(-100_000) === -12 * 60);
check('a non-number offset is ignored', viewerOffsetMinutes('540') === 0 && viewerOffsetMinutes(NaN) === 0);
check('a faked offset opens at most 14 hours before UTC midnight', !isRevealPassed(revealAt, 100_000, at('2026-12-31T09:59:59Z')));

// The browser's countdown ends exactly when the server opens for this machine's zone.
const local = localRevealTime(revealAt);
const offsetThere = -local.getTimezoneOffset();
check('local reveal is midnight on the reveal date here', local.getHours() === 0 && local.getDate() === 1 && local.getMonth() === 0);
check('browser and server agree on the moment',
    !isRevealPassed(revealAt, offsetThere, new Date(local.getTime() - 1)) && isRevealPassed(revealAt, offsetThere, local));
