/**
 * Self-check for how the yearbook cuts text into lines (run: npx tsx scripts/test-ink.ts).
 * Every character counts as one em wide, so the expected lines can be read off.
 */
import { fitText, isLatin, wrapText } from '../src/lib/ink';

function check(label: string, ok: boolean) {
    if (!ok) throw new Error(label);
    console.log(`✅ ${label}`);
}

const measure = (text: string, size: number) => [...text].length * size;
const wrap = (text: string, width: number) => wrapText(text, width, 1, measure).join('|');

check('Words move to the next line whole', wrap('one two three', 7) === 'one two|three');
check('Line breaks and empty lines are kept', wrap('a\n\nb', 5) === 'a||b');
check('A word wider than the page is cut', wrap('abcdefgh', 3) === 'abc|def|gh');
check('Japanese breaks anywhere, never before a full stop', wrap('今年もよろしく。', 7) === '今年もよろし|く。');
check('Korean breaks between words', wrap('새해 복 많이 받으세요', 6) === '새해 복|많이|받으세요');
check('A line may end after a hyphen', wrap('petit-déjeuner', 9) === 'petit-|déjeuner');
check('A family emoji stays in one piece', wrap('👨‍👩‍👧👨‍👩‍👧', 5) === '👨‍👩‍👧|👨‍👩‍👧');
check('The largest size that fits wins', fitText('one two', [9, 5, 1], 35, 10, 1, measure).size === 5);
check('A word is made smaller rather than cut', fitText('abcdef', [9, 5], 30, 99, 1, measure).size === 5);
check('French is written by the PDF fonts, Japanese, Polish and emoji are drawn',
    isLatin('Où ça ? « Cœur »') && !['由紀子', 'Łukasz', 'ok 🎍'].some(isLatin));
