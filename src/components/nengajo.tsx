// The drawn parts of a nengajo (Japanese New Year postcard), shared by every screen.
import { cn } from '@/lib/utils';

const RED = '#C8281E';
const INK = '#1C1B1F';

type ArtProps = { className?: string };

export const FLEECE = [[60, 62, 30], [92, 50, 30], [126, 50, 30], [156, 64, 28], [150, 92, 28], [118, 100, 30], [84, 98, 30], [58, 88, 26]];

/** 2027 is a sheep year. shortcut: the default print is always the sheep, draw the next animal for 2028. */
export function Sheep({ className, onSun }: ArtProps & { onSun?: boolean }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 200 160" className={className}>
            <path d="M80 118v34M96 120v32M130 120v32M146 116v36" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            <g fill="#fff" stroke={INK} strokeWidth="5">{FLEECE.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>
            {/* Same circles without a stroke: they erase the outlines inside the fleece */}
            <g fill="#fff">{FLEECE.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r - 2.4} />)}<rect x="60" y="50" width="90" height="50" /></g>
            <path d="M22 66c0-16 10-24 24-24s22 10 22 26-10 34-23 34S22 84 22 66z" fill={INK} />
            <path d="M30 46c-10-14-2-26 10-24 10 2 12 12 5 16" fill="none" stroke={onSun ? '#fff' : RED} strokeWidth="7" strokeLinecap="round" />
            <circle cx="38" cy="66" r="3.4" fill="#fff" />
            <path d="M66 58l16 6-14 8z" fill={INK} />
        </svg>
    );
}

export function Sunrise({ className }: ArtProps) {
    return (
        <svg aria-hidden="true" viewBox="0 0 200 160" className={className}>
            <circle cx="100" cy="82" r="56" fill={RED} />
            <path d="M0 160V122q25-20 50 0t50 0 50 0 50 0v38z" fill={INK} />
        </svg>
    );
}

// Rounded so the server and the browser render the same digits
const at = (n: number) => Number(n.toFixed(1));

export function Plum({ className }: ArtProps) {
    return (
        <svg aria-hidden="true" viewBox="0 0 200 160" className={className}>
            <path d="M10 158C60 130 70 90 118 58M84 100q40 0 66 16" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            {[[118, 58, 22], [62, 102, 16], [150, 116, 12]].map(([cx, cy, r]) => (
                <g key={cx}>
                    {[0, 1, 2, 3, 4].map(k => (
                        <circle key={k} cx={at(cx + r * Math.cos(k * 1.2566 - 1.57))} cy={at(cy + r * Math.sin(k * 1.2566 - 1.57))} r={at(r * 0.72)} fill={RED} />
                    ))}
                    <circle cx={cx} cy={cy} r={at(r * 0.4)} fill="#fff" />
                </g>
            ))}
        </svg>
    );
}

/** The print on a card, stored as wishes.background_id (1-10, default 1). Never renumber these. */
export const PRINTS = [
    { id: 1, key: 'printSheep', Art: Sheep },
    { id: 2, key: 'printSunrise', Art: Sunrise },
    { id: 3, key: 'printPlum', Art: Plum },
] as const;

/** Falls back to the sheep: backups from before prints have none. */
export function PrintArt({ print, className }: ArtProps & { print?: number }) {
    const { Art } = PRINTS.find(p => p.id === print) ?? PRINTS[0];
    return <Art className={className} />;
}

/** The seven red postal-code boxes printed on every Japanese postcard. */
export function PostalBoxes({ className }: ArtProps) {
    return (
        <svg aria-hidden="true" viewBox="0 0 60 12" className={cn('h-auto', className)}>
            {[0, 1, 2, 3, 4, 5, 6].map(i => (
                <rect key={i} x={1 + i * 8 + (i > 2 ? 2 : 0)} y="1" width="6.5" height="9" fill="none" stroke={RED} strokeWidth="1.1" />
            ))}
        </svg>
    );
}

export function Stamp({ className }: ArtProps) {
    return (
        <svg aria-hidden="true" viewBox="0 0 30 36" className={cn('h-auto', className)}>
            <rect width="30" height="36" fill={RED} />
            <circle cx="15" cy="18" r="7.5" fill="#fff" />
        </svg>
    );
}

export function EmptyStamp({ className }: ArtProps) {
    return <span aria-hidden="true" className={cn('block aspect-[5/6] border border-dashed border-dash', className)} />;
}

export function Chevron({ className, back }: ArtProps & { back?: boolean }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className={cn('h-[22px] w-[22px] shrink-0', className)}>
            <path d={back ? 'M14 4l-7 7 7 7' : 'M8 4l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

/** A name down the card, as on a real nengajo. Long names wrap into further columns. */
export function VerticalName({ name, className }: ArtProps & { name: string }) {
    return (
        <span className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            <span className={cn(
                'max-h-full max-w-full overflow-hidden text-center font-mincho font-extrabold leading-tight [overflow-wrap:anywhere] [writing-mode:vertical-rl]',
                className
            )}>
                {name}
            </span>
        </span>
    );
}

export function LoadingScreen({ label }: { label: string }) {
    return (
        <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
            <Stamp className="w-14 animate-pulse" />
            <p className="text-[17px]">{label}</p>
        </div>
    );
}

/** A dead end: the card comes back to its sender. `children` is the way out. */
export function ReturnedCard({ title, text, stampLabel, children }: { title: string; text: string; stampLabel: string; children: React.ReactNode }) {
    return (
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-[22px] pt-10 pb-10">
            <div aria-hidden="true" className="relative mx-10 h-[340px] -rotate-3 bg-white p-5 shadow-md">
                <div className="flex items-start justify-between"><Stamp className="w-[54px]" /><PostalBoxes className="w-32" /></div>
                <p className="absolute inset-x-3.5 top-[150px] -rotate-9 border-4 border-vermilion px-6 py-3 text-center text-balance text-2xl font-bold leading-tight text-vermilion uppercase">{stampLabel}</p>
            </div>
            <h1 className="mt-11 font-mincho text-[34px] font-extrabold leading-tight">{title}</h1>
            <p className="mt-3 mb-8 text-[17px] leading-normal">{text}</p>
            <div className="mt-auto flex flex-col gap-2">{children}</div>
        </main>
    );
}
