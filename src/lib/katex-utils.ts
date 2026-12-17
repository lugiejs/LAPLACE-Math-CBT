import katex from 'katex';

export interface MathSegment {
  type: 'text' | 'inline-math' | 'display-math';
  content: string;
}

/**
 * Memecah string menjadi segmen teks biasa, rumus inline ($...$), dan rumus blok ($$...$$).
 */
export function parseMathSegments(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  const regex = /(\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n])+\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({
        type: 'display-math',
        content: token.slice(2, -2).trim(),
      });
    } else {
      segments.push({
        type: 'inline-math',
        content: token.slice(1, -1).trim(),
      });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

export function renderLatexToHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return latex;
  }
}

export const LATEX_SNIPPETS: Array<{ label: string; insert: string; title: string }> = [
  { label: 'Pecahan', insert: '$\\frac{a}{b}$', title: 'Sisipkan pecahan a/b' },
  { label: 'Akar', insert: '$\\sqrt{x}$', title: 'Sisipkan akar kuadrat' },
  { label: 'Pangkat', insert: '$x^{2}$', title: 'Sisipkan pangkat' },
  { label: 'Limit', insert: '$\\lim_{x \\to a} f(x)$', title: 'Sisipkan notasi limit x menuju a' },
  { label: 'Logaritma (ᵃlog b)', insert: '$^{a}\\log b$', title: 'Sisipkan logaritma basis depan' },
  { label: 'Logaritma (logₐ b)', insert: '$\\log_{a}(b)$', title: 'Sisipkan logaritma basis subskrip' },
  { label: 'Nilai Mutlak', insert: '$|ax + b|$', title: 'Sisipkan nilai mutlak' },
  { label: 'Sudut (∠)', insert: '$\\angle ABC$', title: 'Sisipkan simbol sudut ∠' },
  { label: 'Derajat (°)', insert: '$30^\\circ$', title: 'Sisipkan besar sudut derajat' },
  { label: 'Vektor', insert: '$\\vec{v} = \\begin{pmatrix} x \\\\ y \\end{pmatrix}$', title: 'Sisipkan notasi vektor kolom' },
  { label: 'Integral', insert: '$$\\int_{a}^{b} f(x)\\,dx$$', title: 'Sisipkan integral tentu' },
  { label: 'Sigma', insert: '$\\sum_{i=1}^{n} x_i$', title: 'Sisipkan notasi sigma' },
  { label: 'Matriks', insert: '$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$', title: 'Sisipkan matriks 2x2' },
  { label: 'Kimia', insert: '$\\text{H}_2\\text{SO}_4 \\rightarrow 2\\text{H}^+ + \\text{SO}_4^{2-}$', title: 'Sisipkan reaksi kimia' },
];

export type TableAlign = 'left' | 'center' | 'right';

export type RichContentBlock =
  | { type: 'text'; content: string }
  | { type: 'image'; src: string | null }
  | {
      type: 'table';
      headers: string[];
      alignments: TableAlign[];
      rows: string[][];
    };

export function hasInlinePrimaryImage(content: string): boolean {
  return /\[\[GAMBAR\]\]/i.test(content);
}

export function isSafeRenderImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function splitTableRowCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  let inInlineMath = false;
  let inDisplayMath = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    const next = trimmed[i + 1];

    if (ch === '\\' && next === '|') {
      current += '|';
      i += 1;
      continue;
    }

    if (ch === '$' && next === '$' && !inInlineMath) {
      inDisplayMath = !inDisplayMath;
      current += '$$';
      i += 1;
      continue;
    }

    if (ch === '$' && !inDisplayMath && (i === 0 || trimmed[i - 1] !== '\\')) {
      inInlineMath = !inInlineMath;
      current += ch;
      continue;
    }

    if (ch === '|' && !inInlineMath && !inDisplayMath) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed) ||
    /^\|\s*:?-{2,}:?\s*\|$/.test(trimmed);
}

function parseTableAlignments(line: string, colCount: number): TableAlign[] {
  const rawCells = splitTableRowCells(line);
  return Array.from({ length: colCount }, (_, idx) => {
    const cell = (rawCells[idx] || '').trim();
    const startsColon = cell.startsWith(':');
    const endsColon = cell.endsWith(':');
    if (startsColon && endsColon) return 'center';
    if (endsColon) return 'right';
    return 'left';
  });
}

function parseTextAndTableBlocks(textChunk: string): RichContentBlock[] {
  if (!textChunk) return [];
  const lines = textChunk.split('\n');
  const blocks: RichContentBlock[] = [];
  let textBuffer: string[] = [];

  const flushText = () => {
    if (textBuffer.length === 0) return;
    const joined = textBuffer.join('\n').replace(/^\n+|\n+$/g, '');
    if (joined.trim().length > 0) {
      blocks.push({ type: 'text', content: joined });
    }
    textBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';

    if (line.includes('|') && isMarkdownTableSeparator(nextLine)) {
      const headers = splitTableRowCells(line);
      if (headers.length >= 1) {
        flushText();
        const alignments = parseTableAlignments(nextLine, headers.length);
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length) {
          const rowLine = lines[j];
          if (!rowLine.trim() || !rowLine.includes('|')) break;
          const rowCells = splitTableRowCells(rowLine);
          rows.push(Array.from({ length: headers.length }, (_, colIdx) => rowCells[colIdx] ?? ''));
          j += 1;
        }
        blocks.push({ type: 'table', headers, alignments, rows });
        i = j;
        continue;
      }
    }

    textBuffer.push(line);
    i += 1;
  }

  flushText();
  return blocks;
}

export function parseRichContentBlocks(input: string): RichContentBlock[] {
  if (!input) return [];
  const blocks: RichContentBlock[] = [];
  const imageMarkerRegex = /\[\[GAMBAR(?::([^\]]+))?\]\]/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = imageMarkerRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      blocks.push(...parseTextAndTableBlocks(input.slice(lastIndex, match.index)));
    }
    const explicitUrl = match[1]?.trim() || null;
    blocks.push({ type: 'image', src: explicitUrl });
    lastIndex = imageMarkerRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    blocks.push(...parseTextAndTableBlocks(input.slice(lastIndex)));
  }

  return blocks;
}
