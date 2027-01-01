'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/LangToggle';
import { LoadingScreen, ReturnedCard } from '@/components/nengajo';
import { mockDb, getStoredToken, isLinkRejected, lastApiStatus } from '@/lib/store';
import { copyText, isInAppBrowser, shareLink } from '@/lib/utils';
import { useT } from '@/lib/i18n';

// Recovery link: /recover/{groupId}#{code}.{groupSecret}, sent by the creator to someone who lost
// their private link. It works once, so it waits for a tap: opening the page does not use it up.
export default function RecoverPage() {
    const params = useParams();
    const router = useRouter();
    const { t } = useT();
    const groupId = params.id as string;
    const [groupName, setGroupName] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<'groupNotFound' | 'recoveryUsed' | 'connectionError' | null>(null);
    const [isOpening, setIsOpening] = useState(false);
    const [failed, setFailed] = useState(false);
    const [existing, setExisting] = useState<{ name: string; token: string } | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const load = async () => {
            const group = await mockDb.getGroup(groupId);
            if (!group) {
                setError(lastApiStatus === 404 ? 'groupNotFound' : 'connectionError');
                setLoading(false);
                return;
            }
            // This device may hold someone else's only link, which the new one replaces
            const token = getStoredToken(groupId);
            const board = token ? await mockDb.getBoard(groupId, token) : null;
            if (token && board) setExisting({ name: board.identity.displayName, token });
            else if (token && !isLinkRejected()) setError('connectionError');
            setGroupName(group.name);
            setLoading(false);
        };
        load();
        const onHashChange = () => window.location.reload();
        window.addEventListener('hashchange', onHashChange);
        return () => window.removeEventListener('hashchange', onHashChange);
    }, [groupId]);

    const copy = async (link: string) => setCopied(await copyText(link, t.copyByHand));

    const open = async () => {
        setIsOpening(true);
        setFailed(false);
        const result = await mockDb.claimRecovery(groupId, window.location.hash.slice(1));
        if (result) {
            router.replace(`/g/${groupId}#${result.token}`);
            return;
        }
        if (isLinkRejected()) setError('recoveryUsed');
        else setFailed(true);
        setIsOpening(false);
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
                <h1 className="font-mincho text-4xl font-extrabold leading-[1.12] [overflow-wrap:anywhere]">{t.recoverTitle(groupName)}</h1>
                <p className="mt-3 text-[17px] leading-normal">{t.recoverText}</p>

                {existing ? (
                    <section className="mt-5 flex flex-col gap-2.5 bg-sumi p-[18px]">
                        <p className="leading-snug [overflow-wrap:anywhere]">{t.recoverDeviceTaken(existing.name)}</p>
                        <Button variant="outline" onClick={() => copy(shareLink(`/g/${groupId}`, existing.token))}>{copied ? t.linkCopied : t.copyPrivateLink}</Button>
                        <a href={`/g/${groupId}#${existing.token}`} className="flex min-h-11 items-center justify-center text-center underline underline-offset-4">{t.openCardsOf(existing.name)}</a>
                    </section>
                ) : isInAppBrowser() && (
                    <section className="mt-5 flex flex-col gap-2.5 bg-sumi p-[18px]">
                        <p className="leading-snug">{t.recoverInApp}</p>
                        <Button variant="outline" onClick={() => copy(shareLink(`/recover/${groupId}`, window.location.hash.slice(1)))}>{copied ? t.linkCopied : t.copyLink}</Button>
                    </section>
                )}

                <div className="mt-auto flex flex-col pt-8">
                    {failed && <p role="alert" className="mb-3 font-bold">{t.connectionError}</p>}
                    <Button variant="ink" onClick={open} disabled={isOpening}>{isOpening ? t.loading : t.openMyCards}</Button>
                </div>
            </div>
        </main>
    );
}
