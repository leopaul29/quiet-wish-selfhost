'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Chevron, PostalBoxes, PrintArt, PRINTS } from '@/components/nengajo';
import { cn, copyText, useEscape } from '@/lib/utils';
import { useT } from '@/lib/i18n';

/** In UTF-16 units. MAX_MESSAGE_LENGTH holds its encrypted size. */
const MAX_WISH = 500;

export type Draft = { content: string; print: number };

interface CardWriterProps {
    /** Fills the screen on a phone. On a wide screen the panel is always there, open or not. */
    isOpen: boolean;
    onClose: () => void;
    recipientId: string;
    recipientName: string;
    isSelf: boolean;
    myName: string;
    position: string;
    /** Undefined at the first and last card */
    onPrevious?: () => void;
    onNext?: () => void;
    draft: Draft;
    onDraft: (draft: Draft) => void;
    /** Resolves to false when the card could not be posted */
    onPost: () => Promise<boolean>;
    /** Only for the creator of the group, on someone else's card. Resolves to false when it failed. */
    onRemove?: () => Promise<boolean>;
    /** Same condition. Resolves to a one-time link that lets this person back in, or null when it failed. */
    onNewLink?: () => Promise<string | null>;
}

export function CardWriter({ isOpen, onClose, recipientId, recipientName, isSelf, myName, position, onPrevious, onNext, draft, onDraft, onPost, onRemove, onNewLink }: CardWriterProps) {
    const { t } = useT();
    const [isPosting, setIsPosting] = useState(false);
    const [failedFor, setFailedFor] = useState<string | null>(null);
    const [notRemoved, setNotRemoved] = useState<string | null>(null);
    // `url` is null when the link could not be made
    const [newLink, setNewLink] = useState<{ for: string; url: string | null } | null>(null);
    const [copied, setCopied] = useState(false);
    const text = useRef<HTMLTextAreaElement>(null);
    const usedArrow = useRef(false);
    const name = isSelf ? t.yourself : recipientName;

    useEscape(isOpen, onClose);
    useEffect(() => {
        // The arrows keep the focus, so they can be pressed again and the phone keyboard stays down
        if (isOpen && !usedArrow.current) text.current?.focus();
        usedArrow.current = false;
    }, [isOpen, recipientId]);

    const post = async () => {
        if (!draft.content.trim() || isPosting) return;
        setIsPosting(true);
        setFailedFor(null);
        if (!await onPost()) setFailedFor(recipientId);
        setIsPosting(false);
    };

    const remove = async () => {
        if (isPosting || !window.confirm(t.removeConfirm(recipientName))) return;
        setIsPosting(true);
        setNotRemoved(null);
        if (!await onRemove?.()) setNotRemoved(recipientId);
        setIsPosting(false);
    };

    const makeLink = async () => {
        if (!onNewLink || isPosting) return;
        setIsPosting(true);
        setCopied(false);
        setNewLink({ for: recipientId, url: await onNewLink() });
        setIsPosting(false);
    };
    // A tap of its own: browsers refuse to share or copy long after the tap that made the link
    const sendLink = async (url: string) => {
        if (navigator.share) await navigator.share({ title: t.recoverShareTitle(recipientName), url }).catch(() => {});
        else setCopied(await copyText(url, t.copyByHand));
    };
    const linkFor = newLink?.for === recipientId ? newLink : null;

    const arrow = (label: string, go: (() => void) | undefined, back?: boolean) => (
        <button onClick={() => { usedArrow.current = true; go?.(); }} disabled={!go || isPosting} aria-label={label} className="flex h-11 w-11 items-center justify-center disabled:opacity-35"><Chevron back={back} /></button>
    );

    return (
        <section
            aria-label={t.wishFor(name)}
            className={cn(
                'overflow-y-auto bg-ground xl:sticky xl:top-0 xl:z-auto xl:block xl:h-dvh xl:w-[440px] xl:shrink-0 xl:bg-vermilion',
                isOpen ? 'fixed inset-0 z-40' : 'hidden'
            )}
        >
            <div className="mx-auto flex min-h-full w-full max-w-md flex-col gap-4 px-[22px] pt-4 pb-10 xl:justify-center xl:pt-8">
                <div className="flex items-center justify-between xl:justify-center xl:text-white">
                    <Button variant="plain" size="sm" onClick={onClose} className="-ml-4 underline xl:hidden">{t.close}</Button>
                    <div className="-mr-3 flex items-center xl:mr-0">
                        {arrow(t.previousCard, onPrevious, true)}
                        <span aria-live="polite" className="text-[15px]">{position}<span className="sr-only">, {name}</span></span>
                        {arrow(t.nextCard, onNext)}
                    </div>
                </div>

                <div className="flex min-h-[400px] flex-1 flex-col bg-white p-[22px] shadow-sm xl:max-h-[540px] xl:p-7">
                    <div className="flex items-start justify-between gap-4">
                        <h2 className="line-clamp-2 min-w-0 pb-1 font-mincho text-[32px] font-extrabold leading-tight [overflow-wrap:anywhere]">{name}</h2>
                        <PostalBoxes className="w-[100px] shrink-0" />
                    </div>
                    <textarea
                        ref={text}
                        aria-label={t.wishFor(name)}
                        placeholder={isSelf ? t.selfPlaceholder : t.wishPlaceholder(recipientName)}
                        maxLength={MAX_WISH}
                        value={draft.content}
                        onChange={e => onDraft({ ...draft, content: e.target.value })}
                        className="mt-[18px] min-h-[170px] w-full flex-1 resize-none bg-transparent font-mincho text-xl font-medium leading-[1.7] outline-offset-6 placeholder:text-dash focus-visible:outline-1 focus-visible:outline-dash"
                    />
                    <div className="mt-2 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <span className="line-clamp-2 font-mincho text-xl font-extrabold [overflow-wrap:anywhere]">{myName}</span>
                            <span className="text-sm text-muted">{draft.content.length} / {MAX_WISH}</span>
                        </div>
                        <PrintArt print={draft.print} className="w-[130px] shrink-0" />
                    </div>
                </div>

                <div role="group" aria-label={t.print} className="flex items-center gap-2.5 xl:text-white">
                    <span className="flex-1 text-[15px] font-bold">{t.print}</span>
                    {PRINTS.map(({ id, key, Art }) => (
                        <button
                            key={id}
                            aria-label={t[key]}
                            aria-pressed={draft.print === id}
                            onClick={() => onDraft({ ...draft, print: id })}
                            className={cn('flex h-[60px] w-[72px] items-center justify-center border-[3px] bg-white', draft.print === id ? 'border-vermilion xl:border-sumi' : 'border-transparent')}
                        >
                            <Art className="w-[54px]" />
                        </button>
                    ))}
                </div>

                {failedFor === recipientId && <p role="alert" className="font-bold text-vermilion xl:text-white">{t.saveFailed}</p>}
                <Button onClick={post} disabled={!draft.content.trim() || isPosting} className="w-full xl:bg-sumi xl:hover:bg-[#34333a]">
                    {isPosting ? t.posting : t.post}
                </Button>
                {onNewLink && (linkFor?.url ? (
                    <section role="status" className="mt-2 flex flex-col gap-2.5 bg-sumi p-[18px] text-white">
                        <p className="leading-snug [overflow-wrap:anywhere]">{t.recoverReady(recipientName)}</p>
                        <Button variant="outline" onClick={() => linkFor.url && sendLink(linkFor.url)}>{copied ? t.linkCopied : t.sendLink}</Button>
                    </section>
                ) : (
                    <>
                        {linkFor && <p role="alert" className="font-bold text-vermilion xl:text-white">{t.recoverFailed}</p>}
                        <Button variant="plain" size="sm" onClick={makeLink} disabled={isPosting} className="mt-2 self-center underline xl:text-white">{t.recoverMember(recipientName)}</Button>
                    </>
                ))}
                {notRemoved === recipientId && <p role="alert" className="font-bold text-vermilion xl:text-white">{t.removeFailed(recipientName)}</p>}
                {onRemove && <Button variant="plain" size="sm" onClick={remove} disabled={isPosting} className="mt-2 self-center underline xl:text-white">{t.removeMember(recipientName)}</Button>}
            </div>
        </section>
    );
}
