'use client';

import { useEffect } from 'react';
import { setLang, useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Keeps <html lang> in step with the chosen language; rendered once by the root layout. */
export function DocumentLang() {
    const { lang } = useT();
    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);
    return null;
}

const LANGS = [['en', 'EN', 'English'], ['fr', 'FR', 'Français']] as const;

/** Sits on the vermilion sun, so it is always white. */
export function LangToggle({ className }: { className?: string }) {
    const { lang } = useT();
    return (
        <div className={cn('flex text-white', className)}>
            {LANGS.map(([code, label, name]) => (
                <button
                    key={code}
                    onClick={() => setLang(code)}
                    aria-pressed={lang === code}
                    aria-label={name}
                    className={cn('h-11 w-11 font-bold underline-offset-[5px]', lang === code && 'underline decoration-2')}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
