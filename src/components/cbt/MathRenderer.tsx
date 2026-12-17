import React, { useMemo } from 'react';
import { ImageOff, ZoomIn } from 'lucide-react';
import {
  isSafeRenderImageUrl,
  parseMathSegments,
  parseRichContentBlocks,
  renderLatexToHtml,
} from '../../lib/katex-utils';

interface MathRendererProps {
  content: string;
  className?: string;
  primaryImageUrl?: string | null;
  onImageClick?: (url: string) => void;
  brokenImages?: Record<string, boolean>;
  onImageError?: (url: string) => void;
  compactImages?: boolean;
}

const InlineMathText: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const segments = useMemo(() => parseMathSegments(content), [content]);

  return (
    <span className={`leading-relaxed break-words ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          const lines = seg.content.split('\n');
          return (
            <React.Fragment key={idx}>
              {lines.map((line, lIdx) => (
                <React.Fragment key={lIdx}>
                  {line}
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        }

        const html = renderLatexToHtml(seg.content, seg.type === 'display-math');
        if (seg.type === 'display-math') {
          return (
            <span
              key={idx}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        return (
          <span
            key={idx}
            className="inline-block align-middle mx-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
};

export const MathRenderer: React.FC<MathRendererProps> = ({
  content,
  className = '',
  primaryImageUrl,
  onImageClick,
  brokenImages,
  onImageError,
  compactImages = false,
}) => {
  const blocks = useMemo(() => parseRichContentBlocks(content), [content]);
  const hasBlockElements = blocks.some((b) => b.type === 'table' || b.type === 'image');

  if (!hasBlockElements) {
    return <InlineMathText content={content} className={className} />;
  }

  return (
    <div className={`space-y-3 leading-relaxed break-words ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'text') {
          return (
            <div key={idx}>
              <InlineMathText content={block.content} />
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="my-2 overflow-x-auto rounded-xl border border-slate-300 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
                  <tr>
                    {block.headers.map((header, hIdx) => {
                      const align = block.alignments[hIdx] || 'left';
                      const alignClass =
                        align === 'center'
                          ? 'text-center'
                          : align === 'right'
                            ? 'text-right'
                            : 'text-left';
                      return (
                        <th
                          key={hIdx}
                          className={`px-3.5 py-2.5 font-semibold border-r last:border-r-0 border-slate-300 ${alignClass}`}
                        >
                          <InlineMathText content={header} />
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="even:bg-slate-50/60">
                      {row.map((cell, cIdx) => {
                        const align = block.alignments[cIdx] || 'left';
                        const alignClass =
                          align === 'center'
                            ? 'text-center'
                            : align === 'right'
                              ? 'text-right'
                              : 'text-left';
                        return (
                          <td
                            key={cIdx}
                            className={`px-3.5 py-2 border-r last:border-r-0 border-slate-200 ${alignClass}`}
                          >
                            <InlineMathText content={cell} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const resolvedSrc = (block.src || primaryImageUrl || '').trim();
        if (!resolvedSrc) {
          return (
            <div
              key={idx}
              className="border border-dashed border-amber-400 bg-amber-50/70 rounded-xl px-3.5 py-2.5 text-xs text-amber-900 max-w-md"
            >
              Posisi Gambar Stimulus ([[GAMBAR]]) — silakan unggah atau isi URL gambar pada bagian Gambar Stimulus di bawah.
            </div>
          );
        }

        if (!isSafeRenderImageUrl(resolvedSrc)) {
          return (
            <div
              key={idx}
              className="border border-red-200 bg-red-50 rounded-xl px-3.5 py-2.5 text-xs text-red-800 max-w-md"
            >
              URL gambar tidak valid (harus diawali https://, http://, atau /).
            </div>
          );
        }

        if (brokenImages?.[resolvedSrc]) {
          return (
            <div
              key={idx}
              className="border border-slate-200 bg-slate-50 rounded-xl p-4 flex items-center gap-3 text-slate-500 text-sm max-w-md"
            >
              <ImageOff className="w-5 h-5 shrink-0" />
              <span>Gambar ilustrasi soal tidak dapat dimuat.</span>
            </div>
          );
        }

        return (
          <div key={idx} className="my-2">
            <div className="relative inline-block border border-slate-200 rounded-xl overflow-hidden bg-white max-w-xl">
              <img
                src={resolvedSrc}
                alt="Gambar ilustrasi soal"
                referrerPolicy="no-referrer"
                onError={() => onImageError?.(resolvedSrc)}
                onClick={onImageClick ? () => onImageClick(resolvedSrc) : undefined}
                className={`${compactImages ? 'max-h-36' : 'max-h-80'} w-auto object-contain ${
                  onImageClick ? 'cursor-zoom-in' : ''
                }`}
              />
              {onImageClick && (
                <button
                  type="button"
                  onClick={() => onImageClick(resolvedSrc)}
                  className="absolute bottom-2 right-2 bg-slate-900/80 hover:bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-opacity"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Perbesar</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
