'use client';

import { useMemo } from 'react';
import { Group, Wish } from './store';
import { localRevealTime } from './reveal';

/**
 * Centralized reveal gate, same as the server's get-received-wishes: midnight on
 * the reveal date (group.reveal_at) has passed in this viewer's time zone AND the
 * user wrote their self-wish. Recomputed whenever wishes change; the board reloads
 * them at local midnight, so the date check flips then.
 */
export function useRevealLogic({ group, wishes, currentUserId }: {
    group: Group | null;
    wishes: Wish[];
    currentUserId: string | undefined;
}) {
    return useMemo(() => {
        // The server always sends reveal_at; without it, stay locked
        const isRevealDatePassed = !!group?.reveal_at && new Date() >= localRevealTime(group.reveal_at);
        const hasSelfWish = !!currentUserId && wishes.some(w => w.fromId === currentUserId && w.isSelfWish);
        return {
            isRevealDatePassed,
            hasSelfWish,
            canReveal: !!group && isRevealDatePassed && hasSelfWish,
            incomingCount: currentUserId ? wishes.filter(w => w.toId === currentUserId).length : 0,
        };
    }, [group, wishes, currentUserId]);
}
