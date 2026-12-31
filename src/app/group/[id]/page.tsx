'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/LangToggle';
import { EmptyStamp, LoadingScreen, PostalBoxes, ReturnedCard } from '@/components/nengajo';
import { mockDb, getStoredToken, isLinkRejected, lastApiError, lastApiStatus } from '@/lib/store';
import { copyText, isInAppBrowser, shareLink } from '@/lib/utils';
import { useT } from '@/lib/i18n';

// Invite link: /group/{groupId}#{inviteSecret}, the group secret. The fragment
// never reaches a server log or the API. People keep opening it from their chat, so a
// device that already joined goes to its own page. `?new` lets someone else join here.
export default function JoinGroupPage() {
    const params = useParams();
    const router = useRouter();
    const { t } = useT();
    const groupId = params.id as string;
    const [groupName, setGroupName] = useState<string | null>(null);
    const [inviteSecret, setInviteSecret] = useState('');
    const [joinName, setJoinName] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<'groupNotFound' | 'inviteIncomplete' | 'connectionError' | null>(null);
    const [failure, setFailure] = useState('');
    const [isJoining, setIsJoining] = useState(false);
    const [existing, setExisting] = useState<{ name: string; token: string } | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const code = window.location.hash.slice(1);
        const load = async () => {
            const token = getStoredToken(groupId);
            if (token) {
                const board = await mockDb.getBoard(groupId, token);
                if (board && window.location.search !== '?new') {
                    router.replace(`/g/${groupId}?back#${token}`);
                    return;
                }
                if (board) setExisting({ name: board.identity.displayName, token });
                // Never offer a second seat because the first could not be checked.
                // A rejected link (someone removed) is forgotten, and can join again.
                else if (!isLinkRejected()) {
                    setError('connectionError');
                    setLoading(false);
                    return;
                }
            }
            const group = await mockDb.getGroup(groupId);
            if (!group) {
                // No answer, or a server fault: the group may well exist
                setError(lastApiStatus === 0 || lastApiStatus === 429 || lastApiStatus >= 500 ? 'connectionError' : 'groupNotFound');
            } else if (!code) {
                setError('inviteIncomplete');
            } else {
                setGroupName(group.name);
                setInviteSecret(code);
            }
            setLoading(false);
        };
        load();
        // Pasting the full invite link after an incomplete one only changes the fragment, which does not remount
        const onHashChange = () => window.location.reload();
        window.addEventListener('hashchange', onHashChange);
        return () => window.removeEventListener('hashchange', onHashChange);
    }, [groupId, router]);

    const handleJoin = async (e: FormEvent) => {
        e.preventDefault();
        if (!joinName.trim() || isJoining) return;
        setIsJoining(true);
        setFailure('');

        const result = await mockDb.joinGroup(groupId, inviteSecret, joinName.trim());

        if (result?.token) {
            // Replaced, so the Back button does not land here and bounce to the board
            router.replace(`/g/${groupId}#${result.token}`);
        } else {
            setFailure(t.joinFailed(lastApiError || t.unknownError));
            setIsJoining(false);
        }
    };

    if (loading) return <LoadingScreen label={t.loading} />;

    if (error) return (
        <ReturnedCard title={t[`${error}Title`]} text={t[error]} stampLabel={t.returnToSender}>
            {error === 'connectionError' && <Button onClick={() => window.location.reload()}>{t.tryAgain}</Button>}
            <Button variant={error === 'connectionError' ? 'plain' : 'primary'} onClick={() => router.push('/')}>{t.backHome}</Button>
        </ReturnedCard>
    );

    return (
        <main className="min-h-dvh bg-vermilion text-white">
            <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-[22px] pt-4 pb-10">
                <LangToggle className="-mr-3 self-end" />
                <h1 className="font-mincho text-4xl font-extrabold leading-[1.12] [overflow-wrap:anywhere]">{t.joinTitle(groupName ?? '')}</h1>
                <p className="mt-3 text-[17px] leading-normal">{t.joinSubtitle}</p>

                {existing && (
                    <section className="mt-5 flex flex-col gap-2.5 bg-sumi p-[18px]">
                        <p className="leading-snug [overflow-wrap:anywhere]">{t.deviceTaken(existing.name)}</p>
                        <Button variant="outline" onClick={async () => setCopied(await copyText(shareLink(`/g/${groupId}`, existing.token), t.copyByHand))}>
                            {copied ? t.linkCopied : t.copyPrivateLink}
                        </Button>
                        <a href={`/g/${groupId}#${existing.token}`} className="flex min-h-11 items-center justify-center text-center underline underline-offset-4">{t.openCardsOf(existing.name)}</a>
                    </section>
                )}

                {!existing && isInAppBrowser() && (
                    <section className="mt-5 flex flex-col gap-2.5 bg-sumi p-[18px]">
                        <p className="leading-snug">{t.inAppNotice}</p>
                        <Button variant="outline" onClick={async () => setCopied(await copyText(shareLink(`/group/${groupId}`, inviteSecret), t.copyByHand))}>
                            {copied ? t.linkCopied : t.copyInviteLink}
                        </Button>
                    </section>
                )}

                <form onSubmit={handleJoin} className="flex flex-1 flex-col">
                    <div className="mx-5 my-6 flex min-h-[340px] flex-1 flex-col bg-white p-[22px] text-sumi">
                        <div className="flex items-start justify-between"><EmptyStamp className="w-14" /><PostalBoxes className="w-[136px]" /></div>
                        <div className="flex flex-1 flex-col justify-center">
                            <label htmlFor="join-name" className="font-bold">{t.yourName}</label>
                            <input
                                id="join-name"
                                autoComplete="given-name"
                                maxLength={50}
                                value={joinName}
                                onChange={e => setJoinName(e.target.value)}
                                className="h-16 w-full border-b-2 border-sumi bg-transparent font-mincho text-[38px] font-extrabold outline-none focus:border-b-4"
                            />
                            <p className="mt-3 text-[15px] leading-snug">{t.joinNameHint}</p>
                            {!existing && <p className="mt-2 text-[15px] leading-snug">{t.alreadyJoined}</p>}
                        </div>
                    </div>
                    {failure && <p role="alert" className="mb-3 font-bold">{failure}</p>}
                    <Button type="submit" variant="ink" disabled={!joinName.trim() || isJoining}>
                        {isJoining ? t.joining : t.joinGroup}
                    </Button>
                </form>
            </div>
        </main>
    );
}
