"use client";

import type { ReactNode } from 'react';
import { Circle, Document, Font, G, Image, Page, Path, Rect, Svg, Text, View } from '@react-pdf/renderer';
import { FLEECE } from '@/components/nengajo';
import { drawInk, drawStack, ink, inkLine, isLatin, isStacked, type Ink, type Photo } from '@/lib/ink';
import { dict, type Lang } from '@/lib/i18n';

const RED = '#C8281E', INK = '#1C1B1F', PAPER = '#FFFFFF', GROUND = '#E9ECEB', LAMP = '#F7C873';
const NIGHT = ['#2D2C34', '#3D3B46', '#4E4B58'], DAWN = [GROUND, '#F6F7F7', PAPER];

/** Tall fills a phone screen, wide is an open album and fills an A4 sheet. Each page holds a picture half and a text half. */
export type Shape = 'tall' | 'wide';
// A half is W wide in both shapes. `top` and `bottom` are the heights of the two halves of a card.
const W = 420, ART_H = 595;
const SHAPES = {
    tall: { width: W, height: 800, top: 390, bottom: 410, night: 460, margin: 32, name: 62, nameLength: 250, sizes: [28, 24, 21, 18, 16], reply: [14] },
    wide: { width: 2 * W, height: ART_H, top: ART_H, bottom: ART_H, night: ART_H, margin: 38, name: 78, nameLength: 310, sizes: [34, 29, 25, 22, 18, 15, 13, 12], reply: [16, 13, 11] },
};
/** A box exactly as tall as its page spills onto a second one */
const SPILL = 0.5;

const PDF_FONT = {
    letter: { fontFamily: 'Mincho', fontWeight: 500 }, title: { fontFamily: 'Mincho', fontWeight: 800 },
    small: { fontFamily: 'Kaku', fontWeight: 400 }, bold: { fontFamily: 'Kaku', fontWeight: 700 },
} as const;

Font.register({ family: 'Mincho', fonts: [
    { src: new URL('../fonts/yearbook-mincho-500.woff', import.meta.url).href, fontWeight: 500 },
    { src: new URL('../fonts/yearbook-mincho-800.woff', import.meta.url).href, fontWeight: 800 },
] });
Font.register({ family: 'Kaku', fonts: [
    { src: new URL('../fonts/yearbook-kaku-400.woff', import.meta.url).href, fontWeight: 400 },
    { src: new URL('../fonts/yearbook-kaku-700.woff', import.meta.url).href, fontWeight: 700 },
] });
Font.registerHyphenationCallback(word => [word]); // ink.ts cuts the lines

type Style = { position?: 'absolute'; right?: number; top?: number; marginLeft?: number };

/** Latin text stays text, so it can be searched and copied. Anything else is drawn by the browser. */
function Words({ of, color, centered }: { of: Ink; color: string; centered?: boolean }) {
    if (!of.lines.every(isLatin)) {
        const { src, width, height } = drawInk(of, color, centered);
        // eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt
        return <Image src={src} style={{ width, height }} />;
    }
    return (
        <View style={{ width: of.width, height: of.lines.length * of.size * of.leading }}>
            {of.lines.map((line, i) => (
                // Wider than the line, so a rounding difference never wraps it
                <Text key={i} style={{ ...PDF_FONT[of.font], position: 'absolute', top: i * of.size * of.leading, left: centered ? -10 : 0, width: of.width + 20, textAlign: centered ? 'center' : 'left', fontSize: of.size, lineHeight: of.leading, color }}>{line}</Text>
            ))}
        </View>
    );
}

/** A name down the page: Japanese is stacked, other scripts are turned. */
function VerticalWords({ name, size, length, room, color, style }: { name: string; size: number; length: number; room: number; color: string; style?: Style }) {
    if (isStacked(name)) {
        const { src, width, height } = drawStack(name, Math.min(size, room / 1.2), length, color);
        // eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt
        return <View style={{ width, height, ...style }}><Image src={src} style={{ width, height }} /></View>;
    }
    const sizes = Array.from({ length: 40 }, (_, i) => size * (1 - i * 0.022));
    const words = ink('title', name, sizes, length, room, 1.2);
    const width = words.lines.length * words.size * 1.2;
    return (
        <View style={{ width, height: length, ...style }}>
            <View style={{ position: 'absolute', left: (width - length) / 2, top: (length - width) / 2, width: length, height: width, transform: 'rotate(90deg)' }}>
                <Words of={words} color={color} />
            </View>
        </View>
    );
}

const Drawing = ({ width, height, viewBox, children }: { width: number; height: number; viewBox?: string; children: ReactNode }) => (
    <Svg style={{ position: 'absolute', left: 0, top: 0 }} width={width} height={height} viewBox={viewBox ?? `0 0 ${width} ${height}`}>{children}</Svg>
);

/** One page, its two halves side by side or one above the other */
const Spread = ({ shape, height, children }: { shape: Shape; height?: number; children: ReactNode }) => (
    <Page size={[SHAPES[shape].width, height ?? SHAPES[shape].height]} style={{ flexDirection: shape === 'tall' ? 'column' : 'row' }}>{children}</Page>
);

const Sheep = ({ horn = RED, legs = INK }) => (
    <G>
        <Path d="M80 118v34M96 120v32M130 120v32M146 116v36" stroke={legs} strokeWidth={7} strokeLinecap="round" />
        {FLEECE.map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#fff" stroke={INK} strokeWidth={5} />)}
        {FLEECE.map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r - 2.4} fill="#fff" />)}
        <Rect x={60} y={50} width={90} height={50} fill="#fff" />
        <Path d="M22 66c0-16 10-24 24-24s22 10 22 26-10 34-23 34S22 84 22 66z" fill={INK} />
        <Path d="M30 46c-10-14-2-26 10-24 10 2 12 12 5 16" fill="none" stroke={horn} strokeWidth={7} strokeLinecap="round" />
        <Circle cx={38} cy={66} r={3.4} fill="#fff" />
        <Path d="M66 58l16 6-14 8z" fill={INK} />
    </G>
);

const Flower = ({ x, y, r, petal, heart }: { x: number; y: number; r: number; petal: string; heart: string }) => (
    <G>
        {[0, 1, 2, 3, 4].map(k => <Circle key={k} cx={x + r * Math.cos(k * 1.2566 - 1.57)} cy={y + r * Math.sin(k * 1.2566 - 1.57)} r={r * 0.72} fill={petal} />)}
        <Circle cx={x} cy={y} r={r * 0.4} fill={heart} />
    </G>
);

// `base` counts up from the bottom of the page
const HILLS = [{ base: 265, amp: 16, k: 0.013, p: 0.4 }, { base: 175, amp: 15, k: 0.016, p: 2.6 }, { base: 80, amp: 12, k: 0.014, p: 5 }];
const hillY = (h: typeof HILLS[number], x: number, height: number) => height - h.base + h.amp * Math.sin(x * h.k + h.p);
const STARS = [[38, 52], [330, 178], [150, 28], [226, 262], [262, 60], [318, 196], [372, 40], [396, 250], [28, 284], [352, 120], [240, 272],
    [470, 200], [560, 190], [640, 44], [720, 150], [800, 90], [690, 250], [520, 262]]; // the last ones show on wide pages

/** One house per member: windows lit on the eve, then the first sunrise of the year. */
function Village({ names, shape, dawn }: { names: string[]; shape: Shape; dawn?: boolean }) {
    const { width, height: page } = SHAPES[shape];
    const height = page - SPILL;
    const houses = HILLS.flatMap((hill, r) => {
        const row = names.filter((_, n) => n % 3 === r);
        const room = (width - 40) / row.length;
        return row.map((name, i) => {
            const x = 20 + (i + 0.5) * room + [-0.2, 0.2, 0][r] * room;
            return { name, r, x, y: hillY(hill, x, height), scale: Math.min(1, room / 72), room: Math.min(110, room - 4) };
        });
    });
    const wall = dawn ? PAPER : INK, pane = dawn ? INK : LAMP;
    return (
        <>
            <Drawing width={width} height={height}>
                <Rect width={width} height={height} fill={dawn ? GROUND : INK} />
                {dawn
                    ? <Circle cx={width / 2} cy={height - 327} r={128} fill={RED} />
                    : STARS.map(([x, y], i) => <Circle key={x} cx={x} cy={y} r={i % 3 ? 1.1 : 1.9} fill="#fff" />)}
                {HILLS.map((hill, r) => {
                    const top = Array.from({ length: width / 10 + 1 }, (_, i) => `${i * 10} ${hillY(hill, i * 10, height).toFixed(1)}`).join('L');
                    return (
                        <G key={r}>
                            <Path d={`M0 ${height}L${top}L${width} ${height}Z`} fill={(dawn ? DAWN : NIGHT)[r]} />
                            {dawn && <Path d={`M${top}`} fill="none" stroke={INK} strokeWidth={2.4} />}
                            {houses.filter(h => h.r === r).map((h, i) => (
                                <G key={i} transform={`translate(${h.x} ${h.y + 5}) scale(${h.scale})`}>
                                    {/* Lamplight, as stacked circles: this renderer drops radial gradients here */}
                                    {!dawn && Array.from({ length: 16 }, (_, g) => <Circle key={g} cx={0} cy={-14} r={60 - g * 2.6} fill={LAMP} opacity={0.022} />)}
                                    <Rect x={9} y={-45} width={6} height={16} fill={wall} stroke={INK} strokeWidth={2.4} />
                                    <Rect x={-18} y={-26} width={36} height={28} fill={wall} stroke={INK} strokeWidth={2.4} />
                                    <Path d="M-25 -25L0 -46L25 -25Z" fill={dawn ? RED : INK} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
                                    <Rect x={-11} y={-19} width={9} height={11} fill={pane} />
                                    <Rect x={3} y={-19} width={9} height={11} fill={pane} />
                                </G>
                            ))}
                        </G>
                    );
                })}
            </Drawing>
            {houses.map((h, i) => (
                <View key={i} style={{ position: 'absolute', left: h.x - h.room / 2, top: h.y + 9 }}>
                    <Words of={inkLine('bold', h.name, h.scale < 1 ? 9 : 12, h.room)} color={dawn ? INK : PAPER} centered />
                </View>
            ))}
        </>
    );
}

const LOOKS = [
    { bg: RED, fg: PAPER, disc: PAPER, legs: INK }, { bg: PAPER, fg: INK, disc: RED, legs: INK },
    { bg: INK, fg: PAPER, disc: RED, legs: PAPER }, { bg: GROUND, fg: INK, disc: RED, legs: INK },
];
const FLOWERS = [[230, 270, 50], [82, 420, 36], [255, 508, 30], [92, 250, 24]];

/** The picture side: the print the sender chose. `again` draws its second version, so two in a row differ. */
function PictureHalf({ name, label, print, look, again, shape }: { name: string; label: string; print?: number; look: number; again: boolean; shape: Shape }) {
    const { top, margin, name: size, nameLength } = SHAPES[shape];
    // The art is drawn for a W x ART_H half. The tall half shows its lower part, smaller, so hills run on to 540.
    const viewBox = shape === 'tall' ? '0 95 538.5 500' : `0 0 ${W} ${ART_H}`;
    const { bg, fg, disc, legs } = LOOKS[look % LOOKS.length];
    const onLight = bg === PAPER || bg === GROUND;
    let art: ReactNode;
    if (print === 2) art = again ? (
        <>
            <Circle cx={W / 2} cy={ART_H + 95} r={330} fill={disc} />
            {[0, 1, 2].map(k => <Path key={k} d={`M${20 + k * 62} ${(shape === 'tall' ? 330 : 190) - k * 34}q13-15 26 0q13-15 26 0`} fill="none" stroke={fg} strokeWidth={4} strokeLinecap="round" />)}
            <Path d={`M0 ${ART_H}V540q35-26 70 0t70 0 70 0 70 0 70 0 70 0 70 0 70 0V${ART_H}z`} fill={bg === INK ? NIGHT[1] : INK} />
        </>
    ) : (
        <>
            <Circle cx={135} cy={362} r={150} fill={disc} />
            <Path d={`M-10 ${ART_H}V470q55-46 110 0t110 0 110 0 110 0 110 0 110 0V${ART_H}z`} fill={bg === INK ? NIGHT[1] : INK} />
            <Path d="M-10 520q55-40 110 0t110 0 110 0 110 0 110 0 110 0" fill="none" stroke="#fff" strokeWidth={3} />
        </>
    );
    else if (print === 3) art = (
        <G transform={again ? `translate(${W - 100} 96) scale(-.84 .84)` : 'translate(-14 96) scale(.84)'}>
            <Path d="M-10 610C120 540 90 380 230 270M100 455q90 0 150 50M165 340q-50-20-70-80" fill="none" stroke={fg} strokeWidth={11} strokeLinecap="round" />
            {FLOWERS.map(([x, y, r]) => <Flower key={x} x={x} y={y} r={r} petal={disc} heart={bg} />)}
        </G>
    );
    else art = again ? (
        <>
            <Circle cx={120} cy={266} r={84} fill={disc} />
            <Path d={`M0 ${ART_H}V430Q120 350 230 400T${shape === 'tall' ? 540 : W} 385V${ART_H}Z`} fill={onLight ? INK : PAPER} />
            {/* On an ink hill the legs would vanish */}
            <G transform="translate(18 292) scale(.78)"><Sheep legs={onLight ? RED : INK} /></G>
            <G transform="translate(168 330) scale(.55)"><Sheep legs={onLight ? RED : INK} /></G>
            <G transform="translate(120 425) scale(1.05)"><Sheep legs={onLight ? RED : INK} /></G>
        </>
    ) : (
        <>
            <Circle cx={150} cy={400} r={175} fill={disc} />
            <G transform="translate(-14 268) scale(1.72)"><Sheep horn={disc === RED ? PAPER : RED} legs={disc === RED ? INK : legs} /></G>
        </>
    );
    return (
        <View style={{ width: W, height: top - SPILL, overflow: 'hidden', backgroundColor: bg }}>
            <Drawing width={W} height={top - SPILL} viewBox={viewBox}>{art}</Drawing>
            <View style={{ position: 'absolute', left: margin, top: margin }}><Words of={ink('small', label, [15], 200)} color={fg} /></View>
            <VerticalWords name={name} size={size} length={nameLength} room={size * 1.23} color={fg} style={{ position: 'absolute', right: 24, top: 30 }} />
        </View>
    );
}

const Stamp = () => (
    <Svg width={34} height={41} viewBox="0 0 30 36"><Rect width={30} height={36} fill={RED} /><Circle cx={15} cy={18} r={7.5} fill="#fff" /></Svg>
);

const PostalBoxes = ({ color }: { color: string }) => (
    <Svg width={110} height={22} viewBox="0 0 60 12">
        {[0, 1, 2, 3, 4, 5, 6].map(i => <Rect key={i} x={1 + i * 8 + (i > 2 ? 2 : 0)} y={1} width={6.5} height={9} fill="none" stroke={color} strokeWidth={1.1} />)}
    </Svg>
);

interface Letter { content: string; from: string; reply?: { label: string; content: string }; dark?: boolean }

/** Cuts the texts of a card. A tall page grows when both messages are long, rather than shrinking them. */
function layLetter({ content, from, reply }: Letter, shape: Shape) {
    const { bottom, margin, sizes, reply: replySizes } = SHAPES[shape];
    const width = W - 2 * margin;
    const label = reply && ink('bold', reply.label, replySizes, width, 45);
    const answer = reply && ink('small', reply.content.replace(/\s+/g, ' '), replySizes, width, 150);
    const signature = ink('title', from, [20, 16], width, 60, 1.3);
    const height = (i?: Ink) => i ? i.lines.length * i.size * i.leading : 0;
    // The half minus margins, stamp, gaps and the parts below the message
    const left = bottom - 2 * margin - 41 - 18 - 30 - height(signature) - height(label) - height(answer);
    const room = shape === 'tall' ? Math.max(left, 240) : left;
    const plain = content.split('\n').length > 12 ? content.replace(/\s+/g, ' ') : content.replace(/\n{3,}/g, '\n\n');
    const message = ink('letter', plain, sizes, width, room);
    return { message, signature, label, answer, extra: Math.max(0, height(message) - left) };
}

function LetterHalf({ laid, dark, shape }: { laid: ReturnType<typeof layLetter>; dark?: boolean; shape: Shape }) {
    const { message, signature, label, answer, extra } = laid;
    const { bottom, margin } = SHAPES[shape];
    const color = dark ? PAPER : INK;
    return (
        <View style={{ width: W, height: bottom + extra - SPILL, backgroundColor: dark ? INK : PAPER, padding: margin }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Stamp /><PostalBoxes color={dark ? PAPER : RED} /></View>
            <View style={{ flex: 1, justifyContent: 'center' }}>
                <Words of={message} color={color} />
                <View style={{ marginTop: 14 }}><Words of={signature} color={dark ? PAPER : RED} /></View>
            </View>
            {label && answer && (
                <View style={{ borderTop: `1pt solid ${color}`, paddingTop: 10 }}><Words of={label} color={color} /><Words of={answer} color={color} /></View>
            )}
        </View>
    );
}

function CardSpread({ shape, letter, ...picture }: { shape: Shape; letter: Letter } & Omit<React.ComponentProps<typeof PictureHalf>, 'shape'>) {
    const laid = layLetter(letter, shape);
    return (
        <Spread shape={shape} height={SHAPES[shape].height + laid.extra}>
            <PictureHalf {...picture} shape={shape} />
            <LetterHalf laid={laid} dark={letter.dark} shape={shape} />
        </Spread>
    );
}

export interface YearbookCard {
    from: string;
    content: string;
    print?: number;
    /** What the owner of the book wrote to this person */
    reply?: string;
}

export interface Night { photo: Photo; line: string }

export interface YearbookProps {
    title: string;
    year: number | string;
    owner: string;
    /** Every member, one house each */
    names: string[];
    cards: YearbookCard[];
    selfCard?: YearbookCard;
    night: Night;
    shape: Shape;
    lang: Lang;
}

function NightHalf({ photo, line, shape }: Night & { shape: Shape }) {
    const { night, margin } = SHAPES[shape];
    const scale = Math.min(300 / photo.width, (shape === 'tall' ? 270 : 350) / photo.height);
    const width = photo.width * scale, height = photo.height * scale;
    return (
        <View style={{ width: W, height: night - SPILL, backgroundColor: GROUND, padding: margin, justifyContent: 'center', alignItems: 'center' }}>
            <View style={{ padding: 13, paddingBottom: 42, backgroundColor: PAPER, transform: 'rotate(-3deg)' }}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt */}
                <Image src={photo.src} style={{ width, height }} />
            </View>
            {line && <View style={{ marginTop: 26 }}><Words of={ink('title', line, [25, 20, 16], W - 2 * margin, 60, 1.25)} color={INK} centered /></View>}
        </View>
    );
}

function NamesHalf({ title, names, shape }: { title: string; names: string[]; shape: Shape }) {
    const { height, night, margin } = SHAPES[shape];
    const tall = shape === 'tall';
    const width = W - 2 * margin;
    return (
        <View style={{ width: W, height: (tall ? height - night : height) - SPILL, backgroundColor: RED, padding: margin, justifyContent: 'space-between' }}>
            <Words of={ink('title', title, tall ? [28, 24, 20] : [37, 32], width, tall ? 72 : 140, 1.2)} color={PAPER} />
            <View style={{ flexDirection: 'row-reverse', justifyContent: names.length > 3 ? 'space-between' : 'flex-start' }}>
                {names.map((name, i) => <VerticalWords key={i} name={name} size={tall ? 40 : 50} length={tall ? 190 : 320} room={Math.min(60, width / names.length)} color={PAPER} style={names.length > 3 ? undefined : { marginLeft: 24 }} />)}
            </View>
        </View>
    );
}

// Rendered outside React's tree (pdf()), so the dictionary is picked here, not read from the hook
export function YearbookPdf({ title, year, owner, names, cards, selfCard, night, shape, lang }: YearbookProps) {
    const t = dict[lang];
    const { width, height, margin } = SHAPES[shape];
    const tall = shape === 'tall';
    const inner = width - 2 * margin;
    const again = (i: number) => cards.slice(0, i).filter(c => (c.print ?? 1) === (cards[i].print ?? 1)).length % 2 === 1;
    return (
        <Document title={`${title} ${year}, ${t.pdfFor(owner)}`} language={lang}>
            <Page size={[width, height]}>
                <Village names={names} shape={shape} />
                <View style={{ position: 'absolute', left: 34, top: 34 }}><Words of={ink('title', String(year), [tall ? 138 : 128], W - 30, Infinity, 1.15)} color={PAPER} /></View>
                <View style={{ position: 'absolute', left: tall ? 38 : W, top: tall ? 200 : 60 }}>
                    <Words of={ink('title', title, [32, 26, 20, 16], W - 76, 80, 1.2)} color={PAPER} />
                    <View style={{ marginTop: 5 }}><Words of={inkLine('small', t.pdfFor(owner), 17, W - 76)} color={PAPER} /></View>
                </View>
            </Page>

            <Spread shape={shape}>
                <NightHalf {...night} shape={shape} />
                <NamesHalf title={cards.length ? t.pdfWrote(cards.length, year) : t.pdfHappy(year)} names={cards.map(c => c.from)} shape={shape} />
            </Spread>

            {cards.map((c, i) => (
                <CardSpread
                    key={i} shape={shape} name={c.from} label={t.pdfCardFrom} print={c.print} look={i} again={again(i)}
                    letter={{ content: c.content, from: c.from, reply: c.reply ? { label: t.pdfYouWrote(c.from), content: c.reply } : undefined }}
                />
            ))}

            {selfCard && (
                <CardSpread
                    shape={shape} name={owner} label={t.pdfCardFromYourself} print={selfCard.print} look={0} again={false}
                    letter={{ dark: true, content: selfCard.content, from: t.pdfToYourself(owner) }}
                />
            )}

            <Page size={[width, height]}>
                <Village dawn names={names} shape={shape} />
                <View style={{ position: 'absolute', left: margin, top: tall ? 120 : 44 }}><Words of={ink('title', t.pdfHappy(year), tall ? [44, 33] : [38], inner, 120, 1.2)} color={INK} centered /></View>
                <View style={{ position: 'absolute', left: margin, bottom: 14 }}><Words of={ink('small', t.pdfMadeWith, [11], inner)} color={INK} centered /></View>
            </Page>
        </Document>
    );
}
