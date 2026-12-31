export interface StatsWish {
    from_user_id: string | null;
    to_user_id: string | null;
}

export interface GroupStatsResult {
    totalMembers: number;
    completedMembers: number;
    expectedWishes: number;
    isReady: boolean;
    isUserReady: boolean;
    /** Other members who wrote to this user (their self-wish not counted). */
    receivedCount: number;
}

/**
 * Completion math, keyed on user ids only. Display names are presentation-only
 * and two members can share one, which used to collapse them into one member.
 *
 * A group is ready when every member has written a wish for every member,
 * themselves included: N*N distinct from->to pairs, N = member rows.
 * Wishes from or to a non-member (someone who left the group) are ignored.
 */
export function computeGroupStats(
    memberIds: string[],
    wishes: StatsWish[],
    userId: string,
): GroupStatsResult {
    const members = new Set(memberIds);
    const N = members.size;

    const pairs = new Set<string>();
    const sendersToMe = new Set<string>();

    for (const w of wishes) {
        if (!w.from_user_id || !w.to_user_id) continue;
        if (!members.has(w.from_user_id) || !members.has(w.to_user_id)) continue;
        pairs.add(`${w.from_user_id}->${w.to_user_id}`);
        if (w.to_user_id === userId) sendersToMe.add(w.from_user_id);
    }

    const expectedWishes = N * N;

    return {
        totalMembers: N,
        // Distinct from->to pairs written, not a member count (kept for the existing UI contract).
        completedMembers: pairs.size,
        expectedWishes,
        isReady: N > 0 && pairs.size >= expectedWishes,
        isUserReady: N > 0 && sendersToMe.size >= N,
        receivedCount: [...sendersToMe].filter(id => id !== userId).length,
    };
}
