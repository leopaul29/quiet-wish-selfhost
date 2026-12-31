'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { CardReader } from '@/components/CardReader';
import { Chevron, PrintArt } from '@/components/nengajo';
import type { ExportedWish } from '@/lib/export';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

// The backup file written by exportWishesToJson (src/lib/export.tsx)
type Backup = {
    exportDate: string;
    group: { name: string; year?: number };
    user?: { name?: string };
    wishes: ExportedWish[];
};

// The file comes from the user's disk, so check what the screens rely on
const isBackup = (json: Backup | null): json is Backup =>
    typeof json?.group?.name === 'string' && Array.isArray(json.wishes)
    && json.wishes.every(w => [w?.from, w?.to, w?.content].every(v => typeof v === 'string'));

export default function ReplayPage() {
    const router = useRouter();
    const { t } = useT();
    const [backup, setBackup] = useState<Backup | null>(null);
    const [failed, setFailed] = useState(false);
    const [recipient, setRecipient] = useState<string | null>('Me'); // null is everyone
    const [reading, setReading] = useState(false);

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const json = await file.text().then(JSON.parse).catch(() => null);
        setFailed(!isBackup(json));
        if (isBackup(json)) setBackup(json);
    };

    const myName = backup?.user?.name || t.me;
    // 'Me' is a data marker from the export, not display text
    const show = (name: string) => name === 'Me' ? myName : name;
    const cards = backup?.wishes.filter(w => recipient === null || w.to === recipient) ?? [];
    const recipients = backup ? ['Me', ...new Set(backup.wishes.map(w => w.to).filter(n => n !== 'Me'))] : [];

    if (reading) return <CardReader cards={cards} myName={myName} onClose={() => setReading(false)} />;

    const filter = (value: string | null, label: string) => (
        <button
            key={label}
            aria-pressed={recipient === value}
            onClick={() => setRecipient(value)}
            className={cn('min-h-11 max-w-full truncate border border-sumi px-4 text-[15px] font-bold', recipient === value ? 'bg-sumi text-white' : 'bg-white')}
        >
            {label}
        </button>
    );

    return (
        <main className="mx-auto min-h-dvh w-full max-w-3xl px-[22px] pt-4 pb-10">
            <button onClick={() => router.back()} aria-label={t.backHome} className="-ml-3 flex h-11 w-11 items-center justify-center print:hidden"><Chevron back /></button>

            {!backup ? (
                <div className="max-w-md">
                    <h1 className="mt-6 font-mincho text-4xl font-extrabold leading-[1.12]">{t.openBackup}</h1>
                    <p className="mt-3 mb-6 text-[17px] leading-normal">{t.uploadHint}</p>
                    {/* The input covers the button, so it keeps its own keyboard and screen reader behaviour */}
                    <label className="relative flex min-h-14 items-center justify-center bg-vermilion px-5 text-[17px] font-bold text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-sumi">
                        {t.chooseFile}
                        <input type="file" accept=".json,application/json" onChange={handleFile} className="absolute inset-0 cursor-pointer opacity-0" />
                    </label>
                    {failed && <p role="alert" className="mt-4 font-bold text-vermilion">{t.invalidJson}</p>}
                </div>
            ) : (
                <>
                    <h1 className="mt-3 font-mincho text-4xl font-extrabold leading-[1.12] [overflow-wrap:anywhere]">{backup.group.name} {backup.group.year}</h1>
                    <p className="mt-2">{t.exportedOn(new Date(backup.exportDate).toLocaleDateString(), backup.wishes.length)}</p>

                    <div role="group" aria-label={t.whoseCards} className="mt-6 print:hidden">
                        <p className="mb-2 text-[15px] font-bold">{t.whoseCards}</p>
                        <div className="flex flex-wrap gap-2">
                            {recipients.map(name => filter(name, show(name)))}
                            {filter(null, t.everyone)}
                        </div>
                    </div>

                    {cards.length === 0 ? <p className="mt-8 text-[17px]">{t.noCards}</p> : (
                        <>
                            <Button className="mt-5 w-full max-w-md print:hidden" onClick={() => setReading(true)}>{t.readOneByOne}</Button>
                            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                                {cards.map((w, i) => (
                                    <li key={i} className="flex min-h-[230px] break-inside-avoid flex-col bg-white p-5 shadow-sm print:border print:border-sumi">
                                        <p className="font-mincho text-lg font-medium leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{w.content}</p>
                                        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                                            <span className="min-w-0 text-[15px] font-bold [overflow-wrap:anywhere]">{t.toFrom(show(w.to), show(w.from))}</span>
                                            <PrintArt print={w.print} className="w-20 shrink-0" />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            <Button variant="outline" className="mt-6 print:hidden" onClick={() => window.print()}>{t.printPage}</Button>
                        </>
                    )}
                </>
            )}
        </main>
    );
}
