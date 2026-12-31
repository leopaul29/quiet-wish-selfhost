'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { CardReader } from '@/components/CardReader';
import { LoadingScreen, ReturnedCard } from '@/components/nengajo';
import { mockDb, isLinkRejected, type Group, type Wish } from '@/lib/store';
import { useRevealLogic } from '@/lib/useRevealLogic';
import { getReceivedWishes, createNameMap, resolveWish } from '@/lib/wishHelpers';
import { useT } from '@/lib/i18n';

// /g/{id}/wishes#{token}
export default function PrivateWishesPage() {
    const params = useParams();
    const router = useRouter();
    const { t } = useT();
    const groupId = params.id as string;
    const [board, setBoard] = useState<{ group: Group; wishes: Wish[]; me: { id: string; name: string } } | null>(null);
    const [error, setError] = useState<'invalidLink' | 'connectionError' | null>(null);

    useEffect(() => {
        const token = window.location.hash.slice(1);
        // One call: identity, group (names + decryption key) and decrypted wishes
        mockDb.getBoard(groupId, token).then(b => {
            if (b) setBoard({ group: b.group, wishes: b.wishes, me: { id: b.identity.userId, name: b.identity.displayName } });
            else setError(isLinkRejected() ? 'invalidLink' : 'connectionError');
        }).catch(err => {
            console.error('Failed to load wishes:', err);
            setError('connectionError');
        });
    }, [groupId]);

    const { canReveal } = useRevealLogic({ group: board?.group ?? null, wishes: board?.wishes ?? [], currentUserId: board?.me.id });
    const toBoard = () => router.push(`/g/${groupId}${window.location.hash}`);

    // Opened too early (a bookmark, a shared tab): the board says what is missing
    const tooEarly = !!board && !canReveal;
    useEffect(() => {
        if (tooEarly) router.replace(`/g/${groupId}${window.location.hash}`);
    }, [tooEarly, router, groupId]);

    if (error) return (
        <ReturnedCard title={t[`${error}Title`]} text={t[error]} stampLabel={t.returnToSender}>
            {error === 'connectionError' && <Button onClick={() => window.location.reload()}>{t.tryAgain}</Button>}
            <Button variant={error === 'connectionError' ? 'plain' : 'primary'} onClick={toBoard}>{t.backToBoard}</Button>
        </ReturnedCard>
    );

    if (!board || tooEarly) return <LoadingScreen label={t.preparing} />;

    // Friends first, your own card to close
    const cards = getReceivedWishes(board.wishes, board.me.id).sort((a, b) => Number(a.isSelfWish) - Number(b.isSelfWish));
    const nameMap = createNameMap(board.group.members);

    return (
        <CardReader
            cards={cards.map(w => resolveWish(w, nameMap, board.me.id))}
            myName={board.me.name}
            onClose={toBoard}
        />
    );
}
