'use client';

import { useEffect } from 'react';
import { setLang, useT, type Lang } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Keeps <html lang> in step with the chosen language; rendered once by the root layout. */
export function DocumentLang() {
    const { lang } = useT();
    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);
    return null;
}

const LANGS: Record<Lang, string> = { en: 'English', fr: 'Français', ja: '日本語', ko: '한국어' };

/** Sits on the vermilion sun, so it is always white. */
export function LangToggle({ className }: { className?: string }) {
    const { lang } = useT();
    return (
        <div className={cn('flex text-white', className)}>
            <select aria-label="Language" value={lang} onChange={e => setLang(e.target.value as Lang)} className="h-11 cursor-pointer bg-transparent px-2 font-bold">
                {Object.entries(LANGS).map(([code, name]) => <option key={code} value={code} lang={code} className="bg-white text-sumi">{name}</option>)}
            </select>
        </div>
    );
}
