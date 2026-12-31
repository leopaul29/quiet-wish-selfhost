/**
 * Self-check for the group completion math (run: npx tsx scripts/test-group-stats.ts).
 * No network, no DB: computeGroupStats is pure.
 */
import { computeGroupStats } from '../src/server/groupStats';

function check(label: string, actual: unknown, expected: unknown) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

const pair = (from: string, to: string) => ({ from_user_id: from, to_user_id: to });

// Member count comes from member rows, so two members who share a display name
// still count as two (they used to collapse into one).
let s = computeGroupStats(['a', 'b'], [], 'a');
check('member rows counted, not names', s.totalMembers, 2);
check('expectedWishes = N*N', s.expectedWishes, 4);
check('empty group not ready', s.isReady, false);

// A full group: every member wrote for every member, self-wish included.
s = computeGroupStats(['a', 'b'], [pair('a', 'a'), pair('a', 'b'), pair('b', 'a'), pair('b', 'b')], 'a');
check('full group pairs', s.completedMembers, 4);
check('full group ready', s.isReady, true);
check('full group user ready', s.isUserReady, true);

// Duplicate wishes for the same recipient count once.
s = computeGroupStats(['a', 'b'], [pair('a', 'b'), pair('a', 'b')], 'b');
check('duplicate wishes count once', s.completedMembers, 1);
check('one sender is not everyone', s.isUserReady, false);
check('received count is other members only', s.receivedCount, 1);

// isUserReady is per-user: b has everyone's wish, a has only their own.
s = computeGroupStats(['a', 'b'], [pair('a', 'b'), pair('b', 'b'), pair('a', 'a')], 'b');
check('b has every wish', s.isUserReady, true);
check('a does not', computeGroupStats(['a', 'b'], [pair('a', 'b'), pair('b', 'b'), pair('a', 'a')], 'a').isUserReady, false);
check('a self-wish is not a received wish', computeGroupStats(['a', 'b'], [pair('a', 'a')], 'a').receivedCount, 0);

// Wishes from or to a non-member are ignored.
s = computeGroupStats(['a'], [pair('a', 'ghost'), pair('ghost', 'a'), pair('a', 'a')], 'a');
check('non-members ignored', s.completedMembers, 1);
check('solo group ready', s.isReady, true);

// Null ids and an empty group do not throw.
s = computeGroupStats(['a'], [{ from_user_id: 'a', to_user_id: null }], 'a');
check('null recipient ignored', s.completedMembers, 0);
s = computeGroupStats([], [], 'a');
check('empty group', s, { totalMembers: 0, completedMembers: 0, expectedWishes: 0, isReady: false, isUserReady: false, receivedCount: 0 });

console.log('group stats: all checks passed');
