'use client';

import { useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Chevron, Plum, Sheep, Sunrise } from '@/components/nengajo';
import type { Night, Shape } from '@/components/YearbookPdf';
import { readPhoto, type Photo } from '@/lib/ink';
import { cn, useEscape } from '@/lib/utils';
import { useT } from '@/lib/i18n';
import windows from '@/pictures/night-windows.svg';
import fireworks from '@/pictures/night-fireworks.svg';
import shrine from '@/pictures/night-shrine.svg';
import toast from '@/pictures/night-toast.svg';

interface KeepCardsProps {
    onClose: () => void;
    year: number | string;
    /** Cards received from others */
    friendCards: number;
    /** Undefined until the member can read their mail */
    onYearbook?: (night: Night, shape: Shape) => Promise<void>;
    onBackup: () => void;
}

const PICTURES = [
    { src: windows.src as string, key: 'pictureWindows' },
    { src: fireworks.src as string, key: 'pictureFireworks' },
    { src: shrine.src as string, key: 'pictureShrine' },
    { src: toast.src as string, key: 'pictureToast' },
] as const;

// The screen, not the window: a small window on a computer still gets the wide book, a turned phone the tall one
const deviceShape = (): Shape => Math.min(screen.width, screen.height) < 600 ? 'tall' : 'wide';

export function KeepCards({ onClose, year, friendCards, onYearbook, onBackup }: KeepCardsProps) {
    const { t } = useT();
    const [pdf, setPdf] = useState<'idle' | 'busy' | 'failed'>('idle');
    const [photo, setPhoto] = useState<Photo>();
    const [photoFailed, setPhotoFailed] = useState(false);
    const [picture, setPicture] = useState<string>(PICTURES[0].src);
    const [line, setLine] = useState('');
    const [shape, setShape] = useState(deviceShape);
    useEscape(true, onClose);

    const pickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // so the same photo can be picked again
        if (!file) return;
        readPhoto(file).then(p => { setPhoto(p); setPicture(p.src); setPhotoFailed(false); }, () => setPhotoFailed(true));
    };

    const makePdf = async () => {
        if (!onYearbook) return;
        setPdf('busy');
        try {
            const chosen = photo?.src === picture ? photo : await fetch(picture).then(r => r.blob()).then(readPhoto);
            await onYearbook({ photo: chosen, line: line.trim() }, shape);
            setPdf('idle');
        } catch {
            setPdf('failed');
        }
    };

    const card = (Art: typeof Sheep, tilt: string) => (
        <div className={cn('-mx-2 flex h-[150px] w-[104px] items-end justify-center bg-white pb-3.5 shadow-md', tilt)}><Art className="w-[84px]" /></div>
    );

    const tile = (src: string, label: string) => (
        <button
            key={src}
            aria-label={label}
            aria-pressed={picture === src}
            onClick={() => setPicture(src)}
            className={cn('aspect-square overflow-hidden', picture === src && 'outline-3 outline-offset-2 outline-vermilion')}
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing or a local data URL */}
            <img src={src} alt="" className="h-full w-full object-cover" />
        </button>
    );

    const tall = shape === 'tall';

    return (
        <section aria-label={t.keepTitle} className="fixed inset-0 z-40 overflow-y-auto bg-ground">
            <div className="mx-auto w-full max-w-md px-[22px] pt-4 pb-10">
                <button autoFocus onClick={onClose} aria-label={t.backToBoard} className="-ml-3 flex h-11 w-11 items-center justify-center"><Chevron back /></button>
                <h1 className="mt-2 font-mincho text-4xl font-extrabold leading-[1.12]">{t.keepTitle}</h1>
                <p className="mt-2 mb-5 leading-normal">{t.keepText}</p>

                <section aria-label={t.yearbook} className="bg-white p-[18px] shadow-sm">
                    <h2 className="text-[19px] font-bold">{t.yearbook}</h2>
                    <p className="mt-0.5 text-[15px] leading-snug">{onYearbook ? t.yearbookHint : t.yearbookLocked}</p>
                    {!onYearbook ? (
                        <div aria-hidden="true" className="mt-3 flex h-[180px] justify-center pt-4">
                            {card(Sunrise, '-rotate-9')}{card(Sheep, 'z-10 -rotate-1')}{card(Plum, 'rotate-8')}
                        </div>
                    ) : (
                        <>
                            <div role="group" aria-label={t.bookShape} className="mt-3.5 grid grid-cols-2 border border-sumi">
                                {(['tall', 'wide'] as const).map(s => (
                                    <button key={s} aria-pressed={shape === s} onClick={() => setShape(s)} className={cn('min-h-11 px-1 text-[15px] font-bold', shape === s && 'bg-sumi text-white')}>{s === 'tall' ? t.shapeTall : t.shapeWide}</button>
                                ))}
                            </div>

                            {/* The page of the night, in the chosen shape */}
                            <div aria-hidden="true" className="-mx-[18px] my-3.5 flex justify-center bg-[#d9dddc] py-5">
                                <div className={cn('flex shadow-lg', tall ? 'h-[248px] w-[130px] flex-col' : 'h-[191px] w-[270px]')}>
                                    <div className={cn('flex flex-col items-center justify-center gap-2.5 bg-ground px-2', tall ? 'h-[143px]' : 'w-1/2')}>
                                        <div className="-rotate-3 bg-white p-1 pb-3">
                                            {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing or a local data URL */}
                                            <img src={picture} alt="" className={tall ? 'max-h-[78px] max-w-[88px]' : 'max-h-[104px] max-w-[96px]'} />
                                        </div>
                                        {line.trim() && <p className="line-clamp-2 text-center font-mincho text-[9px] font-extrabold leading-tight [overflow-wrap:anywhere]">{line}</p>}
                                    </div>
                                    <p className={cn('flex-1 bg-vermilion p-3 font-mincho font-extrabold leading-tight text-white', tall ? 'text-[11px]' : 'text-[13px]')}>
                                        {friendCards ? t.pdfWrote(friendCards, year) : t.pdfHappy(year)}
                                    </p>
                                </div>
                            </div>

                            <h3 id="night-picture" className="text-[15px] font-bold">{t.nightPicture}</h3>
                            <div role="group" aria-labelledby="night-picture" className={cn('mt-2 grid gap-2', photo ? 'grid-cols-5' : 'grid-cols-4')}>
                                {photo && tile(photo.src, t.yourPhoto)}
                                {PICTURES.map(p => tile(p.src, t[p.key]))}
                            </div>
                            {/* The input covers the button, so it keeps its own keyboard and screen reader behaviour */}
                            <label className="relative mt-3 flex min-h-[46px] items-center justify-center border border-sumi text-[15px] font-bold has-focus-visible:outline-3 has-focus-visible:outline-offset-2">
                                {photo ? t.changePhoto : t.addPhoto}
                                <input type="file" accept="image/*" onChange={pickPhoto} className="absolute inset-0 cursor-pointer opacity-0" />
                            </label>
                            {photoFailed && <p role="alert" className="mt-3 font-bold text-vermilion">{t.photoFailed}</p>}
                            <p className="mt-2.5 text-sm leading-snug text-muted">{t.nightHint}</p>

                            <label htmlFor="night-line" className="mt-4 block text-[15px] font-bold">{t.nightLine}</label>
                            <input id="night-line" value={line} onChange={e => setLine(e.target.value)} maxLength={80} placeholder={t.nightExample} autoComplete="off" className="mt-1.5 h-[50px] w-full border border-sumi bg-white px-3 text-[17px] placeholder:text-dash" />

                            <Button className="mt-4 w-full" disabled={pdf === 'busy'} onClick={makePdf}>{pdf === 'busy' ? t.makingYearbook : t.downloadYearbook}</Button>
                            {pdf === 'failed' && <p role="alert" className="mt-3 font-bold text-vermilion">{t.pdfFailed}</p>}
                        </>
                    )}
                </section>

                <section aria-label={t.backupFile} className="mt-6 flex items-center gap-4">
                    <div className="flex-1"><h2 className="text-[17px] font-bold">{t.backupFile}</h2><p className="mt-0.5 text-[15px] leading-snug">{t.backupHint}</p></div>
                    <button aria-label={`${t.download}: ${t.backupFile}`} onClick={onBackup} className="flex min-h-[46px] w-[116px] shrink-0 items-center justify-center border border-sumi bg-white px-1 text-[15px] font-bold">{t.download}</button>
                </section>
            </div>
        </section>
    );
}
