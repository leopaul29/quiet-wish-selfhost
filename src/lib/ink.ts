// Text and photo for the yearbook. The PDF embeds small Latin fonts only; the browser
// draws every other text (Japanese, emoji, any script) with the fonts it already has.

export type Font = 'letter' | 'title' | 'small' | 'bold';
/** Text already cut into lines, at the size that fits */
export type Ink = { font: Font; size: number; leading: number; lines: string[]; width: number };
export type Photo = { src: string; width: number; height: number };
type Measure = (text: string, size: number) => number;

const FACE: Record<Font, { weight: number; family: string; fallback: string }> = {
    letter: { weight: 500, family: '--font-shippori', fallback: 'serif' },
    title: { weight: 800, family: '--font-shippori', fallback: 'serif' },
    small: { weight: 400, family: '--font-kaku', fallback: 'sans-serif' },
    bold: { weight: 700, family: '--font-kaku', fallback: 'sans-serif' },
};

/** Exactly what src/fonts/yearbook-*.woff can write */
export const isLatin = (text: string) => /^[\n\x20-\x7e\xa0-\xff\u0152\u0153\u2013\u2014\u2018-\u201a\u201c-\u201e\u2026\u20ac]*$/.test(text);

// Japanese and Chinese, written without spaces
const EAST = '[\\u3000-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef]';
/** Scripts that are stacked, not turned, when written down the page */
export const isStacked = (text: string) => new RegExp(`${EAST}|[\\uac00-\\ud7af]`).test(text);

/** Whole characters: a family emoji or an accented letter is never split. */
export const characters = (text: string) => [...new Intl.Segmenter().segment(text)].map(s => s.segment);

// A line never starts with these
const CLOSING = /^[、。，．！？」』）ー〜…・ゃゅょっャュョッ]/;

/** Words, and single characters for the scripts written without spaces */
const pieces = (line: string) => {
    const out: string[] = [];
    for (const part of line.split(new RegExp(`(${EAST}|\\s+)`)).filter(Boolean)) {
        if (out.length && (CLOSING.test(part) || /^\s/.test(part))) out[out.length - 1] += part;
        else out.push(...part.match(/[^-/]*[-/]+|[^-/]+/g) ?? []); // a line may end after a hyphen or a slash
    }
    return out;
};

export function wrapText(text: string, width: number, size: number, measure: Measure): string[] {
    return text.split('\n').flatMap(paragraph => {
        const lines = [''];
        const add = (piece: string) => {
            const last = lines.length - 1;
            if (measure((lines[last] + piece).trimEnd(), size) <= width) lines[last] += piece;
            else if (lines[last]) { lines.push(''); add(piece); }
            else if (characters(piece).length > 1) characters(piece).forEach(add); // one word wider than the page
            else lines[last] = piece;
        };
        pieces(paragraph).forEach(add);
        return lines.map(l => l.trimEnd());
    });
}

// Longer than this is a link or a joke, and is cut rather than shown tiny
const LONG_WORD = 24;

/** The largest size at which the text fits the box without cutting a word; the smallest one otherwise. */
export function fitText(text: string, sizes: number[], width: number, height: number, leading: number, measure: Measure) {
    const words = text.split('\n').flatMap(pieces);
    const size = sizes.find(s =>
        words.every(w => w.length > LONG_WORD || measure(w.trimEnd(), s) <= width) && wrapText(text, width, s, measure).length * s * leading <= height
    ) ?? sizes[sizes.length - 1];
    return { size, lines: wrapText(text, width, size, measure) };
}

let pen: CanvasRenderingContext2D | null = null;
const family = (font: Font) => getComputedStyle(document.body).getPropertyValue(FACE[font].family);
const cssFont = (font: Font, size: number) => `${FACE[font].weight} ${size}px ${family(font)}, ${FACE[font].fallback}`;

const measureWith = (font: Font): Measure => {
    pen ??= document.createElement('canvas').getContext('2d')!;
    pen.font = cssFont(font, 100);
    const unit = pen;
    return (text, size) => unit.measureText(text).width * size / 100;
};

/**
 * Fetches the font ranges these texts need. Fails without the Latin ones, which measure the
 * PDF's own text; for the others the device's fonts will do.
 */
export const loadInk = (texts: string[]) => Promise.all((Object.keys(FACE) as Font[]).map(async f => {
    // Only the first family: load() also fails when a later fallback is not on this device
    const face = `${FACE[f].weight} 20px ${family(f).split(',')[0]}`;
    await document.fonts.load(face, 'aé€');
    await document.fonts.load(face, texts.join('')).catch(() => []);
}));

export const ink = (font: Font, text: string, sizes: number[], width: number, height = Infinity, leading = 1.5): Ink =>
    ({ font, leading, width, ...fitText(text.normalize('NFC'), sizes, width, height, leading, measureWith(font)) });

/** One line, shortened with an ellipsis when it is too long */
export function inkLine(font: Font, text: string, size: number, width: number): Ink {
    const measure = measureWith(font);
    const chars = characters(text.normalize('NFC'));
    let line = chars.join('');
    while (chars.length > 1 && measure(line, size) > width) { chars.pop(); line = chars.join('').trimEnd() + '…'; }
    return { font, size, leading: 1.5, width, lines: [line] };
}

/** Four pixels per point: sharp in print */
const SCALE = 4;

export function drawInk({ font, size, leading, lines, width }: Ink, color: string, centered = false) {
    const canvas = document.createElement('canvas');
    const height = lines.length * size * leading;
    canvas.width = Math.ceil(width * SCALE);
    canvas.height = Math.ceil(height * SCALE);
    const c = canvas.getContext('2d')!;
    c.scale(SCALE, SCALE);
    c.font = cssFont(font, size);
    c.fillStyle = color;
    c.textAlign = centered ? 'center' : 'left';
    lines.forEach((line, i) => c.fillText(line, centered ? width / 2 : 0, (i + 0.5) * size * leading + size * 0.35));
    return { src: canvas.toDataURL(), width, height };
}

/** Characters one under the other, as on a real nengajo */
export function drawStack(text: string, max: number, length: number, color: string) {
    const chars = characters(text.normalize('NFC'));
    const size = Math.min(max, length / chars.length / 1.08);
    const canvas = document.createElement('canvas');
    const width = size * 1.2, height = chars.length * size * 1.08;
    canvas.width = Math.ceil(width * SCALE);
    canvas.height = Math.ceil(height * SCALE);
    const c = canvas.getContext('2d')!;
    c.scale(SCALE, SCALE);
    c.font = cssFont('title', size);
    c.fillStyle = color;
    c.textAlign = 'center';
    chars.forEach((char, i) => {
        c.save();
        c.translate(width / 2, (i + 0.5) * size * 1.08);
        if (/[ー〜（）()-]/.test(char)) c.rotate(Math.PI / 2); // these turn in vertical writing
        c.fillText(char, 0, size * 0.36);
        c.restore();
    });
    return { src: canvas.toDataURL(), width, height };
}

/** Redraws the photo at a size a PDF can carry. This also leaves its location data out. */
export async function readPhoto(file: Blob): Promise<Photo> {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        const c = canvas.getContext('2d')!;
        c.fillStyle = '#fff'; // behind a transparent picture
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.drawImage(image, 0, 0, canvas.width, canvas.height);
        return { src: canvas.toDataURL('image/jpeg', 0.85), width: canvas.width, height: canvas.height };
    } finally {
        URL.revokeObjectURL(url);
    }
}
