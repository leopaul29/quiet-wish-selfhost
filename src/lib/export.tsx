"use client";

import { Wish, Group, User } from "./store";
import type { Night, Shape } from "@/components/YearbookPdf";
import { loadInk } from "./ink";
import { createNameMap, findWishTo, getReceivedWishes, resolveWishNames } from "./wishHelpers";
import { dict, type Lang } from "./i18n";

export interface ExportedWish {
    from: string;
    to: string;
    content: string;
    isSelfWish: boolean;
    print?: number;  // missing in backups made before prints existed
}

const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-');

function downloadBlob(filename: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

export function exportWishesToJson(group: Group, wishes: Wish[], currentUser: Pick<User, 'id' | 'name'>) {
    const nameMap = createNameMap(group.members);
    const exportData = {
        version: "1.0",
        exportDate: new Date().toISOString(),
        group: {
            id: group.id,
            name: group.name,
            year: group.year,
        },
        user: {
            id: currentUser.id,
            name: currentUser.name,
        },
        wishes: wishes.map(w => ({
            ...resolveWishNames(w, nameMap, currentUser.id),
            content: w.content,
            isSelfWish: w.isSelfWish,
            print: w.print
        }))
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    downloadBlob(`quiet-wish-${slug(group.name)}.json`, blob);
}

// The yearbook: what this member received, next to what they wrote back. Throws on failure.
export async function exportWishesToPdf(group: Group, wishes: Wish[], me: Pick<User, 'id' | 'name'>, night: Night, shape: Shape, lang: Lang) {
    const { pdf } = await import('@react-pdf/renderer');
    const { YearbookPdf } = await import('@/components/YearbookPdf');

    const nameMap = createNameMap(group.members);
    const cards = getReceivedWishes(wishes, me.id).map(w => ({
        id: w.fromId,
        from: nameMap.get(w.fromId) || '?',
        content: w.content,
        print: w.print,
        reply: findWishTo(wishes, me.id, w.fromId)?.content,
    }));
    const names = group.members.map(m => m.displayName);
    const t = dict[lang], year = group.year ?? '';
    const printed = [t.pdfFor(''), t.pdfWrote(cards.length, year), t.pdfCardFrom, t.pdfCardFromYourself, t.pdfYouWrote(''), t.pdfToYourself(''), t.pdfHappy(year), t.pdfMadeWith];
    await loadInk([...printed, ...names, group.name, night.line, ...wishes.map(w => w.content)]);

    const blob = await pdf(
        <YearbookPdf
            title={group.name}
            year={year}
            owner={me.name}
            names={names}
            cards={cards.filter(c => c.id !== me.id)}
            selfCard={cards.find(c => c.id === me.id)}
            night={night}
            shape={shape}
            lang={lang}
        />
    ).toBlob();

    downloadBlob(`quiet-wish-${slug(group.name)}-for-${slug(me.name)}.pdf`, blob);
}
