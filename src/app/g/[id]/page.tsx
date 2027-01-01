'use client';

import { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/LangToggle';
import { CardWriter, type Draft } from '@/components/CardWriter';
import { KeepCards } from '@/components/KeepCards';
import { EmptyStamp, LoadingScreen, PostalBoxes, ReturnedCard, Sheep, Stamp, VerticalName } from '@/components/nengajo';
import { mockDb, getStoredToken, isLinkRejected, isLinkSaved, markLinkSaved, type Group, type GroupStats, type User, type Wish } from '@/lib/store';
import { useRevealLogic } from '@/lib/useRevealLogic';
import { localRevealTime } from '@/lib/reveal';
import { findWishTo, getReceivedWishes } from '@/lib/wishHelpers';
import { cn, copyText, isInAppBrowser, shareLink } from '@/lib/utils';
import { exportWishesToJson, exportWishesToPdf } from '@/lib/export';
import { useT } from '@/lib/i18n';

// Hours until the reveal at this viewer's midnight
const hoursUntilReveal = (revealAt: string) => (localRevealTime(revealAt).getTime() - Date.now()) / 3_600_000;

// Browsers cannot add a page to favorites from a button, so tell people where theirs keeps it
const favoriteHint = (): 'favoriteInApp' | 'favoriteIphone' | 'favoriteAndroid' | 'favoriteMac' | 'favoritePc' => {
    const ua = navigator.userAgent;
    if (isInAppBrowser()) return 'favoriteInApp';
    if (/Android/.test(ua)) return 'favoriteAndroid';
    // iPads present themselves as Macs
    if (/iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return 'favoriteIphone';
    return /Mac/.test(ua) ? 'favoriteMac' : 'favoritePc';
};

export default function PrivateGroupPage() {
    const params = useParams();
    const router = useRouter();
    const { t, lang } = useT();
    const [group, setGroup] = useState<Group | null>(null);
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<'invalidLink' | 'connectionError' | null>(null);
    const [wishes, setWishes] = useState<Wish[]>([]);
    const [stats, setStats] = useState<GroupStats | null>(null);

    // What covers the board on a phone: the card being written (a member id) or the keep screen
    const [panel, setPanel] = useState<{ writeTo: string } | 'keep' | null>(null);
    // Unposted text per member id, so changing card or going back never loses a wish
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [justPosted, setJustPosted] = useState<string | null>(null);
    const [copied, setCopied] = useState<'private' | 'invite' | null>(null);
    const [linkSaved, setLinkSaved] = useState(true);
    const [fromInvite, setFromInvite] = useState(false);
    const footer = useRef<HTMLElement>(null);
    const [skippedBundle, setSkippedBundle] = useState(false);

    const groupId = params.id as string;

    // Opening a panel adds a history entry, so the phone's Back button closes it instead of leaving the group
    useEffect(() => {
        const onPop = () => setPanel(null);
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);
    const openPanel = (next: { writeTo: string } | 'keep') => {
        if (!panel) window.history.pushState(null, '');
        setPanel(next);
    };
    const closePanel = () => { if (panel) window.history.back(); };

    // Load Data & Identity
    useEffect(() => {
        // Private link is /g/{id}#{token}: the fragment never reaches a server log
        const token = window.location.hash.slice(1);
        // A link that differs only in the fragment does not remount the page (shared family device)
        const onHashChange = () => window.location.reload();
        window.addEventListener('hashchange', onHashChange);

        let loaded = false;
        let revealTimer: ReturnType<typeof setTimeout> | undefined;
        // Only the first load can fail the page: a later failed refresh (e.g. a mobile network blip)
        // must not replace the board, or a wish being typed in the dialog would be lost
        const fail = (message: 'invalidLink' | 'connectionError') => {
            if (loaded) return;
            setError(message);
            setLoading(false);
        };

        const loadData = async () => {
            try {
                // One call: identity, group, wishes (decrypted) and stats
                const board = await mockDb.getBoard(groupId, token);
                if (!board) {
                    // Only a link the server rejected is "invalid"; a network or server
                    // failure must not tell someone their link is dead
                    fail(isLinkRejected() ? 'invalidLink' : 'connectionError');
                    return;
                }
                const g = board.group;

                // Opened without its fragment, the page fell back to the link saved on this device.
                // Put it back in the address, or a favorite made here would not open anywhere else.
                if (!window.location.hash) window.history.replaceState(null, '', `#${getStoredToken(groupId)}`);

                // The invite page sent this member here. Say it once, and keep the address clean for a favorite.
                if (window.location.search === '?back') {
                    setFromInvite(true);
                    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
                }

                setCurrentUser({
                    id: board.identity.userId,
                    name: board.identity.displayName,
                    email: '' // Not used
                });
                setGroup(g);
                setWishes(board.wishes);
                setStats(board.stats);
                setLinkSaved(isLinkSaved(groupId));

                // Received wishes unlock at midnight on the reveal date, this viewer's time:
                // reload once then, so a page left open over midnight opens without a manual
                // refresh. The 5s floor absorbs a client clock running ahead of the server's;
                // the random 0-60s spread keeps every group from hitting the API in the same
                // second. Beyond setTimeout's ~24-day range, the user will have reopened the
                // page by then.
                const untilReveal = g.reveal_at ? localRevealTime(g.reveal_at).getTime() - Date.now() : 0;
                if (!loaded && untilReveal > 0 && untilReveal < 2 ** 31 - 65_000) {
                    revealTimer = setTimeout(loadData, untilReveal + 5_000 + Math.random() * 60_000);
                }

                loaded = true;
                setLoading(false);
            } catch (err) {
                console.error('Failed to load private link data:', err);
                fail('connectionError');
            }
        };

        // No polling: the reveal depends only on the date (timer above) and on this user's own
        // self-wish (reloaded after saving). Other members' progress refreshes when the tab is
        // shown again, which is when someone would look at it.
        loadData();
        const onVisible = () => { if (!document.hidden) loadData(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearTimeout(revealTimer);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('hashchange', onHashChange);
        };
    }, [groupId]);

    const privateLink = () => shareLink(`/g/${groupId}`, window.location.hash.slice(1));
    const copyPrivateLink = async () => {
        if (await copyText(privateLink(), t.copyByHand)) setCopied('private');
    };
    const sendPrivateLink = () =>
        navigator.share({ title: t.privateShareTitle(group?.name ?? ''), url: privateLink() }).catch(() => {});
    const showPrivateLink = () => {
        flushSync(() => setLinkSaved(false));
        footer.current?.scrollIntoView({ block: 'end' });
    };

    const shareInviteLink = async () => {
        // The invite secret travels in the fragment so it never reaches a server log
        if (!group?.inviteSecret) return;
        const url = shareLink(`/group/${groupId}`, group.inviteSecret);
        // Phones open the share sheet (WhatsApp, LINE...); cancelling it is not an error
        if (navigator.share) {
            await navigator.share({ title: t.shareTitle(group.name), url }).catch(() => {});
            return;
        }
        if (await copyText(url, t.copyByHand)) setCopied('invite');
    };

    // Use centralized reveal logic
    const { canReveal, hasSelfWish, isRevealDatePassed } = useRevealLogic({
        group,
        wishes,
        currentUserId: currentUser?.id
    });

    if (loading) return <LoadingScreen label={t.entering} />;

    if (error || !group || !currentUser) {
        const reason = error ?? 'connectionError';
        return (
            <ReturnedCard title={t[`${reason}Title`]} text={t[reason]} stampLabel={t.returnToSender}>
                {reason === 'connectionError' && <Button onClick={() => window.location.reload()}>{t.tryAgain}</Button>}
                <Button variant={reason === 'connectionError' ? 'plain' : 'primary'} onClick={() => router.push('/')}>{t.backHome}</Button>
            </ReturnedCard>
        );
    }

    const myId = currentUser.id;
    const isAlone = group.members.length === 1;
    const receivedCount = stats?.receivedCount ?? 0;
    const friendCount = group.members.length - 1;
    const hasWritten = (id: string) => !!findWishTo(wishes, myId, id);

    // An order that posting a card does not change, so the arrows of the writer keep their place. You close the row.
    const members = [...group.members].sort((a, b) =>
        Number(a.userId === myId) - Number(b.userId === myId)
        || a.displayName.localeCompare(b.displayName) || a.userId.localeCompare(b.userId));
    const left = members.filter(m => !hasWritten(m.userId));

    // A wide screen always shows a card to write: the first one left, or yours while it holds back the mail
    const openCard = panel && panel !== 'keep' ? panel.writeTo : null;
    const target = members.find(m => m.userId === openCard) ?? (isRevealDatePassed && !hasSelfWish ? undefined : left[0]) ?? members[members.length - 1];
    const position = members.indexOf(target);
    const savedWish = findWishTo(wishes, myId, target.userId);
    const draft: Draft = drafts[target.userId] ?? {
        content: savedWish && !savedWish.undecryptable ? savedWish.content : '',
        print: savedWish?.print ?? 1,
    };

    const refresh = () => mockDb.getBoard(group.id, window.location.hash.slice(1)).then(board => {
        if (!board) return;
        setGroup(board.group);
        setWishes(board.wishes);
        setStats(board.stats);
    });

    const handlePost = async () => {
        const toId = target.userId;
        const newWish: Wish = {
            id: '', // Handled by backend
            groupId: group.id,
            fromId: myId,
            toId,
            content: draft.content,
            isSelfWish: toId === myId,
            print: draft.print
        };

        // Encrypt and send; on failure the draft stays and the panel says so
        const saved = await mockDb.createWish(newWish, group);
        if (!saved) return false;

        setWishes(all => [...all.filter(w => !(w.fromId === myId && w.toId === toId)), newWish]);
        setDrafts(all => Object.fromEntries(Object.entries(all).filter(([id]) => id !== toId)));
        setJustPosted(toId);
        closePanel();

        // Refresh the progress, and the mail that a card to yourself may just have unlocked
        refresh();
        return true;
    };

    const handleRemove = async () => {
        const { userId } = target;
        if (!await mockDb.removeMember(group.id, userId)) return false;

        setGroup({ ...group, members: group.members.filter(m => m.userId !== userId) });
        setWishes(all => all.filter(w => w.fromId !== userId && w.toId !== userId));
        closePanel();
        refresh();
        return true;
    };

    const handleNewLink = async () => {
        const fragment = await mockDb.createRecovery(group, target.userId);
        return fragment && shareLink(`/recover/${group.id}`, fragment);
    };

    const openMail = () => router.push(`/g/${groupId}/wishes${window.location.hash}`);
    const inviteButton = !isAlone && group.inviteSecret && (
        <Button variant="outline" size="sm" className="shrink-0" onClick={shareInviteLink}>{copied === 'invite' ? t.linkCopied : t.invite}</Button>
    );

    const welcomeBack = fromInvite && (
        <p className="relative z-10 flex flex-wrap items-center gap-x-3 bg-sumi px-[22px] text-[15px] text-white xl:px-14">
            <span className="min-w-0 py-2 [overflow-wrap:anywhere]">{t.welcomeBack(currentUser.name)}</span>
            {group.inviteSecret && <a href={`/group/${groupId}?new#${group.inviteSecret}`} className="flex min-h-11 items-center underline underline-offset-4">{t.notYou}</a>}
        </p>
    );

    const covered = panel === 'keep' ? 'invisible' : panel ? 'max-xl:invisible' : '';

    // After midnight, the mail stays tied until you have written to yourself
    const isBundled = isRevealDatePassed && !hasSelfWish && receivedCount > 0 && !skippedBundle;

    return (
        <div className="flex min-h-dvh">
            {isBundled ? (
                <main className={cn('min-w-0 flex-1 bg-vermilion text-white', covered)}>
                    {welcomeBack}
                    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-[22px] pt-4 pb-10">
                        <LangToggle className="-mr-3 self-end" />
                        <h1 className="max-w-[260px] font-mincho text-[40px] font-extrabold leading-[1.1]">{t.mailWaiting}</h1>
                        <div className="relative mx-[62px] my-9 min-h-[250px] flex-1">
                            <div aria-hidden="true" className="absolute inset-0 -rotate-5 bg-[#e3b9b2]" />
                            <div aria-hidden="true" className="absolute inset-0 rotate-3 bg-[#f3deda]" />
                            <div aria-hidden="true" className="absolute inset-0 flex items-start justify-between bg-white p-4"><Stamp className="w-11" /><PostalBoxes className="w-[106px]" /></div>
                            <p className="absolute -inset-x-4 top-[42%] flex h-[84px] items-center justify-center bg-sumi font-mincho text-[32px] font-extrabold">{t.bundle(receivedCount)}</p>
                        </div>
                        <h2 className="font-mincho text-[23px] font-extrabold">{t.firstToYourself}</h2>
                        <p className="mt-2 mb-[18px] leading-normal">{t.firstToYourselfText(group.year)}</p>
                        <Button variant="ink" onClick={() => openPanel({ writeTo: myId })}>{t.writeToMyself}</Button>
                        <Button variant="plain" size="sm" className="mt-1" onClick={() => setSkippedBundle(true)}>{t.seeGroup}</Button>
                    </div>
                </main>
            ) : (
                <main className={cn('relative flex min-w-0 flex-1 flex-col overflow-hidden', covered)}>
                    {welcomeBack}
                    {isRevealDatePassed ? (
                        <header className="bg-vermilion px-[22px] pt-4 pb-6 text-white xl:px-14 xl:pt-8">
                            <LangToggle className="-mr-3 justify-end" />
                            <h1 className="font-mincho font-extrabold">
                                <span className="block text-[min(68px,17.5vw)] leading-[1.04] tracking-[-.02em] text-balance xl:text-[96px]">{t.happyNewYear}</span>{' '}
                                <span className="mt-3 block text-2xl leading-tight [overflow-wrap:anywhere]">{currentUser.name}</span>
                            </h1>
                            <div className="mt-1 flex max-w-md items-center justify-between gap-3.5">
                                <p className="min-w-0 [overflow-wrap:anywhere]">{group.name}</p>
                                {inviteButton}
                            </div>
                            {canReveal ? (
                                <>
                                    {!isAlone && <p className="mt-2.5 leading-normal">{t.wroteToYou(receivedCount, friendCount)}</p>}
                                    <Button variant="ink" className="mt-[18px] w-full max-w-md" onClick={openMail}>{t.readMyCards}</Button>
                                </>
                            ) : (
                                <>
                                    <p className="mt-2.5 max-w-md leading-normal">{t.firstToYourselfText(group.year)}</p>
                                    <Button variant="ink" className="mt-[18px] w-full max-w-md" onClick={() => openPanel({ writeTo: myId })}>{t.writeToMyself}</Button>
                                </>
                            )}
                        </header>
                    ) : (
                        <header className="relative">
                            <div aria-hidden="true" className="absolute -top-[76px] -right-[118px] h-[290px] w-[290px] rounded-full bg-vermilion" />
                            <Sheep onSun className="absolute top-[84px] right-3.5 w-[138px]" />
                            <LangToggle className="absolute top-3 right-3 z-10" />
                            <div className="relative px-[22px] pt-[30px] xl:px-14 xl:pt-10">
                                <h1>
                                    <span className="block font-mincho text-[74px] font-extrabold leading-[.9] tracking-[-.02em] xl:text-[96px]">{group.year}</span>
                                    <span className="mt-3.5 block max-w-[210px] text-[17px] font-bold [overflow-wrap:anywhere] sm:max-w-md">{group.name}</span>
                                </h1>
                                <p className="mt-1 max-w-[180px] text-[15px] leading-snug sm:max-w-none">{group.reveal_at && t.deliveredIn(hoursUntilReveal(group.reveal_at))}</p>
                                {inviteButton && <div className="mt-3">{inviteButton}</div>}
                            </div>
                        </header>
                    )}

                    {/* Alone, inviting comes before everything else */}
                    {isAlone && group.inviteSecret && (
                        <section className={cn('relative bg-sumi px-[22px] py-[22px] text-white xl:px-14', !isRevealDatePassed && 'mt-7')}>
                            <div className="flex max-w-md flex-col gap-2.5">
                                <h2 className="font-mincho text-[23px] font-extrabold">{t.inviteTitle}</h2>
                                <p className="leading-snug">{t.inviteText}</p>
                                <Button onClick={shareInviteLink}>{copied === 'invite' ? t.linkCopied : t.shareInvite}</Button>
                            </div>
                        </section>
                    )}

                    <div className="px-[22px] pt-7 pb-8 xl:px-14">
                        <h2 className="mb-3 font-mincho text-[21px] font-extrabold xl:text-2xl">
                            {isRevealDatePassed ? (left.length > 0 ? t.stillTime : t.cardsLeft(0)) : isAlone && !hasSelfWish ? t.startWithSelf : t.cardsLeft(left.length)}
                        </h2>
                        <ul className={cn('grid gap-3 xl:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] xl:gap-[18px]', members.length > 9 ? 'grid-cols-4 gap-2 sm:grid-cols-5' : 'grid-cols-3 sm:grid-cols-4')}>
                            {members.map(member => {
                                const isMe = member.userId === myId;
                                return (
                                    <MemberCard
                                        key={member.userId}
                                        name={isMe ? t.yourself : member.displayName}
                                        written={hasWritten(member.userId)}
                                        justPosted={justPosted === member.userId}
                                        compact={members.length > 9}
                                        onWrite={() => openPanel({ writeTo: member.userId })}
                                    />
                                );
                            })}
                            {isAlone && (
                                <li className="col-span-2 flex items-center justify-center border border-dashed border-dash px-5 text-center font-bold leading-snug">{t.friendsAppear}</li>
                            )}
                        </ul>
                        {!isRevealDatePassed && !hasSelfWish && <p className="mt-3.5 text-[15px] leading-snug">{t.selfUnlocks}</p>}
                        {wishes.length > 0 && (
                            <Button variant={canReveal ? 'outline' : 'plain'} size={canReveal ? 'default' : 'sm'} className={cn('mt-5', canReveal ? 'w-full max-w-md bg-white' : '-ml-4 underline')} onClick={() => openPanel('keep')}>
                                {t.keepMyCards}
                            </Button>
                        )}
                    </div>

                    <footer ref={footer} className="mt-auto bg-sumi px-[22px] pt-[18px] pb-10 text-white xl:px-14">
                        {!linkSaved ? (
                            <div className="flex max-w-md flex-col gap-2.5">
                                <h2 className="font-mincho text-[23px] font-extrabold">{t.saveLinkTitle}</h2>
                                <p className="leading-snug">{t.saveLinkText}</p>
                                {'share' in navigator && <Button onClick={sendPrivateLink}>{t.sendToMyself}</Button>}
                                <Button variant={'share' in navigator ? 'outline' : 'primary'} onClick={copyPrivateLink}>{copied === 'private' ? t.linkCopied : t.copyPrivateLink}</Button>
                                <p className="mt-1 text-[15px] leading-snug">{t[favoriteHint()]}</p>
                                <Button variant="plain" size="sm" onClick={() => { markLinkSaved(groupId); setLinkSaved(true); }}>{t.savedIt}</Button>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between gap-3.5">
                                <p className="text-[15px] leading-snug">
                                    {!isRevealDatePassed && <strong className="block">{t.postOfficeHolds(receivedCount)}</strong>}
                                    {!isAlone && t.friendsInGroup(friendCount)}
                                </p>
                                <Button variant="outline" size="sm" className="shrink-0 hover:bg-white/10" onClick={showPrivateLink}>{t.myPrivateLink}</Button>
                            </div>
                        )}
                    </footer>
                </main>
            )}

            <CardWriter
                isOpen={!!openCard}
                onClose={closePanel}
                recipientId={target.userId}
                recipientName={target.displayName}
                isSelf={target.userId === myId}
                myName={currentUser.name}
                position={t.cardOf(position + 1, members.length)}
                onPrevious={position > 0 ? () => openPanel({ writeTo: members[position - 1].userId }) : undefined}
                onNext={position < members.length - 1 ? () => openPanel({ writeTo: members[position + 1].userId }) : undefined}
                draft={draft}
                onDraft={next => setDrafts(all => ({ ...all, [target.userId]: next }))}
                onPost={handlePost}
                onRemove={group.creatorId === myId && target.userId !== myId ? handleRemove : undefined}
                onNewLink={group.creatorId === myId && target.userId !== myId && group.inviteSecret ? handleNewLink : undefined}
            />

            {/* Files hold only what this member may see: wishes they wrote and, after the reveal, received */}
            {panel === 'keep' && (
                <KeepCards
                    onClose={closePanel}
                    year={group.year ?? ''}
                    friendCards={getReceivedWishes(wishes, myId).filter(w => !w.isSelfWish).length}
                    onYearbook={canReveal ? (night, shape) => exportWishesToPdf(group, wishes, currentUser, night, shape, lang) : undefined}
                    onBackup={() => exportWishesToJson(group, wishes, currentUser)}
                />
            )}
        </div>
    );
}

interface MemberCardProps {
    name: string;
    written: boolean;
    justPosted: boolean;
    compact: boolean;
    onWrite: () => void;
}

function MemberCard({ name, written, justPosted, compact, onWrite }: MemberCardProps) {
    const { t } = useT();
    const size = name.length > 12 ? 'text-[15px]' : compact ? 'text-[17px]' : 'text-[21px]';
    const writeLabel = written ? t.editTo(name) : t.writeTo(name);

    return (
        <li className="min-w-0">
            <button onClick={onWrite} aria-label={writeLabel} className={cn('flex w-full flex-col bg-white p-2 text-left shadow-sm transition-shadow hover:shadow-md', compact ? 'h-40' : 'h-[194px]', 'xl:h-[220px]')}>
                <span className="flex w-full items-start justify-between gap-1">
                    {written ? <Stamp className={cn(compact ? 'w-5' : 'w-[30px]', justPosted && 'animate-stamp')} /> : <EmptyStamp className={compact ? 'w-5' : 'w-7'} />}
                    <PostalBoxes className={compact ? 'w-9' : 'w-[52px]'} />
                </span>
                <VerticalName name={name} className={size} />
                <span className={cn('text-sm font-bold', written ? 'text-muted' : 'text-vermilion')}>{written ? t.edit : t.write}</span>
            </button>
        </li>
    );
}
