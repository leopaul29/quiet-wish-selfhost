'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Chevron, PostalBoxes, PrintArt, Stamp } from '@/components/nengajo';
import { cn, useEscape } from '@/lib/utils';
import { useT } from '@/lib/i18n';
import type { ExportedWish } from '@/lib/export';

interface CardReaderProps {
    cards: ExportedWish[];
    /** Who 'Me' is in the cards */
    myName: string;
    onClose: () => void;
}

/** Stamps shown at once under the pile */
const GROUP = 6;
const STAMP_WIDTH = 44;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** The mail as a pile of cards, each in a sleeve: pull the sleeve down to read, flick to the next card. */
export function CardReader({ cards, myName, onClose }: CardReaderProps) {
    const { t } = useT();
    const [index, setIndex] = useState(0);
    const [group, setGroup] = useState(0);
    const [open, setOpen] = useState<Record<number, boolean>>({}); // a key means the card was read
    const [leaving, setLeaving] = useState<number | null>(null); // the card a jump started from
    const [settled, setSettled] = useState(false); // the render right after a jump must not animate
    const last = cards.length - 1;
    const lastGroup = Math.floor(last / GROUP);

    const goTo = (to: number) => {
        const next = clamp(to, 0, last);
        setLeaving(Math.abs(next - index) > 1 ? index : null);
        setSettled(false);
        setIndex(next);
        setGroup(Math.floor(next / GROUP));
    };
    const showGroup = (to: number) => setGroup(clamp(to, 0, lastGroup));

    useEffect(() => {
        if (leaving === null) return;
        const id = setTimeout(() => { setLeaving(null); setSettled(true); }, 460); // just after the 450ms move
        return () => clearTimeout(id);
    }, [leaving, index]);

    const pile = useDrag((x, y) => {
        if (x) goTo(index + (x < 0 ? 1 : -1));
        else setOpen({ ...open, [index]: y > 0 });
    });
    const strip = useDrag(x => { if (x) showGroup(group + (x < 0 ? 1 : -1)); });

    useEscape(true, onClose);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') goTo(index + 1);
            if (e.key === 'ArrowLeft') goTo(index - 1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    // 'Me' is a data marker from resolveWishNames and backups, not display text
    const show = (name: string) => name === 'Me' ? myName : name;
    const sender = (card: ExportedWish) => card.isSelfWish ? t.yourself : show(card.from);

    // The last group is filled up with earlier stamps, so it is never two or three alone
    const firstStamp = clamp(group * GROUP, 0, Math.max(0, cards.length - GROUP));
    const arrow = 'flex h-12 w-11 items-center justify-center disabled:opacity-35';

    return (
        <main className="min-h-dvh overflow-x-hidden bg-vermilion text-white">
            <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-[22px] pt-[22px] pb-6">
                <div className="flex items-start gap-1">
                    <button onClick={onClose} aria-label={t.back} className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"><Chevron back /></button>
                    <h1 className="pt-1 font-mincho text-[min(31px,8vw)] font-extrabold leading-[1.1] text-balance">{t.mailHere}</h1>
                </div>
                <p className="mt-0.5">{t.pullToRead}</p>

                <div {...pile.handlers} className="relative mx-4 mt-7 mb-6 min-h-[420px] flex-1 touch-none select-none">
                    {cards.map((card, i) => (
                        <SleevedCard
                            key={i}
                            card={card}
                            sender={sender(card)}
                            fromLabel={card.to === 'Me' ? t.fromLabel : t.toFromLabel(card.to)}
                            isOpen={!!open[i]}
                            isCurrent={i === index}
                            pull={i === index ? pile.y : 0}
                            dragging={pile.dragging}
                            place={placeInPile({ i, index, last, x: pile.x, leaving, still: settled || pile.dragging })}
                            onToggle={() => setOpen({ ...open, [index]: !open[index] })}
                        />
                    ))}
                </div>

                <div {...strip.handlers} className="-mx-[22px] flex touch-pan-y justify-center select-none">
                    {lastGroup > 0 && <button onClick={() => showGroup(group - 1)} disabled={group === 0} aria-label={t.earlierStamps} className={arrow}><Chevron back /></button>}
                    <div className="shrink-0 overflow-hidden" style={{ width: Math.min(cards.length, GROUP) * STAMP_WIDTH }}>
                        <div
                            className={cn('flex w-max', !strip.dragging && 'transition-transform duration-400 ease-out')}
                            style={{ transform: `translateX(${strip.x - firstStamp * STAMP_WIDTH}px)` }}
                        >
                            {cards.map((card, i) => (
                                <button
                                    key={i}
                                    onClick={() => goTo(i)}
                                    aria-label={t.readFrom(sender(card))}
                                    aria-current={i === index}
                                    // Focus on a hidden stamp would scroll the strip out of place
                                    inert={i < firstStamp || i >= firstStamp + GROUP}
                                    className="flex h-12 items-center justify-center"
                                    style={{ width: STAMP_WIDTH }}
                                >
                                    <span className={cn('h-6 w-5 border-2 border-white transition-transform', !(i in open) && 'bg-white', i === index && 'scale-130')} />
                                </button>
                            ))}
                        </div>
                    </div>
                    {lastGroup > 0 && <button onClick={() => showGroup(group + 1)} disabled={group === lastGroup} aria-label={t.laterStamps} className={arrow}><Chevron /></button>}
                </div>
                <p aria-live="polite" className="mt-1 text-center font-bold">
                    {t.position(index + 1, cards.length)}
                    <span className="sr-only">, {sender(cards[index])}</span>
                </p>
            </div>
        </main>
    );
}

/** Follows one finger along the first axis it moves on. onEnd gets the distance when it was a real swipe. */
function useDrag(onEnd: (x: number, y: number) => void) {
    const start = useRef<{ x: number; y: number; axis?: 'x' | 'y' } | null>(null);
    const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

    const stop = () => {
        start.current = null;
        setOffset(null);
    };
    const handlers = {
        onPointerDown: (e: PointerEvent) => {
            if (e.isPrimary && e.button === 0) start.current = { x: e.clientX, y: e.clientY };
        },
        onPointerMove: (e: PointerEvent) => {
            const from = start.current;
            if (!from || !e.isPrimary) return;
            const x = e.clientX - from.x;
            const y = e.clientY - from.y;
            if (!from.axis) {
                if (Math.hypot(x, y) < 8) return;
                from.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
                // Capturing also keeps the drag from ending as a click on the card
                e.currentTarget.setPointerCapture(e.pointerId);
            }
            setOffset(from.axis === 'x' ? { x, y: 0 } : { x: 0, y });
        },
        onPointerUp: (e: PointerEvent) => {
            if (!e.isPrimary) return;
            if (offset && Math.abs(offset.x + offset.y) > 45) onEnd(offset.x, offset.y);
            stop();
        },
        onPointerCancel: stop, // the browser took over, to scroll a long message
    };
    return { handlers, x: offset?.x ?? 0, y: offset?.y ?? 0, dragging: offset !== null };
}

interface Place { card: CSSProperties; shade: CSSProperties }

/** Where card i lies: flicked away on the left, on top, or tilted underneath. */
function placeInPile({ i, index, last, x, leaving, still }: { i: number; index: number; last: number; x: number; leaving: number | null; still: boolean }): Place {
    const depth = i - index;
    // The last card has nothing under it: it resists instead of leaving
    const pulled = Math.min(0, index === last ? x / 4 : x);
    const lift = index === last ? 0 : clamp(-x / 220, 0, 1);
    const jumpsBack = leaving !== null && leaving > index;
    const isLeaving = i === leaving;

    let transform = `rotate(${depth === 1 ? 3.5 * (1 - lift) : depth === 2 ? -5 + 8.5 * lift : -5}deg)`;
    let opacity = 1;
    if (depth === 0) transform = `translateX(${pulled}px) rotate(${pulled / 24}deg)`;
    if (depth < 0) {
        // Dragging right brings the previous card back
        const back = depth === -1 ? Math.max(0, x) : 0;
        transform = `translateX(min(0px, -130% + ${back * 1.6}px)) rotate(${Math.min(0, -20 + back / 15)}deg)`;
        opacity = clamp(back / 60, 0, 1);
    }
    if (isLeaving && jumpsBack) transform = 'none';

    // A jump over several cards moves one card only; the rest of the pile stays put
    const moves = leaving === null ? !still : jumpsBack ? depth === 0 : isLeaving;
    return {
        card: {
            transform,
            opacity,
            zIndex: jumpsBack && depth === 0 ? last + 3 : jumpsBack && isLeaving ? last + 2 : last + 1 - i,
            visibility: isLeaving || (depth >= -1 && depth <= 3) ? 'visible' : 'hidden',
            transition: moves ? 'transform .45s cubic-bezier(.2,.8,.2,1), opacity .45s' : 'none',
        },
        shade: {
            opacity: depth <= 0 || isLeaving ? 0 : depth === 1 ? 1 - lift : 1,
            backgroundColor: depth > 1 ? '#d98f86' : '#e3b9b2',
            transition: moves ? 'opacity .3s, background-color .3s' : 'none',
        },
    };
}

/** Bottom part of the sleeve that stays on the card once pulled down */
const SLEEVE_REST = 124;

/** The size at which a name still fits in SLEEVE_REST. Japanese characters, M and W count double. */
function nameSize(name: string) {
    const width = [...name].reduce((sum, c) => sum + (/[mw\u2e80-\uffff]/i.test(c) ? 2 : 1), 0);
    return width <= 8 ? 'line-clamp-1 text-[min(56px,15vw)]' : width <= 28 ? 'line-clamp-2 text-[34px]' : 'line-clamp-3 text-[23px]';
}

const TEXT_SIZES = [23, 19, 17];

/** The wish, at the largest size that fits. Past the smallest one it scrolls, and fades out while there is more below. */
function Message({ text, isOpen }: { text: string; isOpen: boolean }) {
    const box = useRef<HTMLDivElement>(null);
    const content = useRef<HTMLParagraphElement>(null);

    const markMore = () => {
        const el = box.current;
        if (el) el.toggleAttribute('data-more', el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    };

    useLayoutEffect(() => {
        const el = box.current;
        const p = content.current;
        if (!el || !p) return;
        const fit = () => {
            for (const size of TEXT_SIZES.slice(text.length > 130 ? 1 : 0)) {
                p.style.fontSize = `${size}px`;
                if (el.scrollHeight <= el.clientHeight) break;
            }
            markMore();
        };
        // Runs at once, then when the card changes size or the web font replaces the fallback
        const observer = new ResizeObserver(fit);
        observer.observe(el);
        observer.observe(p);
        return () => observer.disconnect();
    }, [text]);

    return (
        <div
            ref={box}
            inert={!isOpen}
            onScroll={markMore}
            className="absolute inset-x-6 top-24 touch-pan-y overflow-y-auto pb-3 data-more:[mask-image:linear-gradient(#000_calc(100%-64px),transparent)]"
            style={{ bottom: SLEEVE_REST }}
        >
            <p ref={content} className="font-mincho font-medium leading-[1.6] whitespace-pre-wrap text-pretty [overflow-wrap:anywhere]">{text}</p>
        </div>
    );
}

interface SleevedCardProps {
    card: ExportedWish;
    sender: string;
    fromLabel: string;
    isOpen: boolean;
    isCurrent: boolean;
    pull: number;
    dragging: boolean;
    place: Place;
    onToggle: () => void;
}

function SleevedCard({ card, sender, fromLabel, isOpen, isCurrent, pull, dragging, place, onToggle }: SleevedCardProps) {
    const down = `100% - ${SLEEVE_REST}px`;
    return (
        // The sleeve button is the keyboard way in; its click bubbles up to here
        <div inert={!isCurrent} onClick={onToggle} className="absolute inset-0 cursor-pointer overflow-hidden bg-white text-sumi" style={place.card}>
            <div className="absolute inset-x-6 top-4 flex items-start justify-between"><Stamp className="w-[52px]" /><PostalBoxes className="w-32" /></div>
            <Message text={card.content} isOpen={isOpen} />
            <button
                aria-expanded={isOpen}
                className="absolute inset-x-0 top-[92px] bottom-0 flex flex-col items-start border-t-6 border-sumi bg-[#f3deda] px-6 pt-3 pb-6 text-left -outline-offset-8"
                style={{
                    transform: `translateY(clamp(0px, ${isOpen ? down : '0px'} + ${pull}px, ${down}))`,
                    transition: dragging ? 'none' : 'transform .55s cubic-bezier(.2,.8,.2,1)',
                }}
            >
                <span className="max-w-full truncate leading-snug">{fromLabel}</span>
                <span className={cn('max-w-full shrink-0 font-mincho font-extrabold [overflow-wrap:anywhere]', nameSize(sender), 'pb-1.5 leading-[1.1]')}>{sender}</span>
                <span className="mt-4 flex min-h-0 w-full flex-1 items-end justify-center"><PrintArt print={card.print} className="max-h-full w-full" /></span>
            </button>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={place.shade} />
        </div>
    );
}
