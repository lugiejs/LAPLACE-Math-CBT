import React, { useMemo, useState } from 'react';
import { Columns3, Rows3, Table as TableIcon, X, Plus, Minus } from 'lucide-react';
import { MathRenderer } from './MathRenderer';

interface TableBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onInsert: (markdownTable: string) => void;
}

function escapeCellPipesOutsideMath(value: string): string {
  const cleaned = value.replace(/\r?\n/g, ' ').trim();
  if (!cleaned) return ' ';
  let result = '';
  let inInlineMath = false;
  let inDisplayMath = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (ch === '$' && next === '$' && !inInlineMath) {
      inDisplayMath = !inDisplayMath;
      result += '$$';
      i += 1;
      continue;
    }

    if (ch === '$' && !inDisplayMath && (i === 0 || cleaned[i - 1] !== '\\')) {
      inInlineMath = !inInlineMath;
      result += ch;
      continue;
    }

    if (ch === '|' && !inInlineMath && !inDisplayMath) {
      result += '\\|';
      continue;
    }

    result += ch;
  }

  return result;
}

export const TableBuilderModal: React.FC<TableBuilderModalProps> = ({
  open,
  onClose,
  onInsert,
}) => {
  const [headers, setHeaders] = useState<string[]>(['Kolom 1', 'Kolom 2', 'Kolom 3']);
  const [rows, setRows] = useState<string[][]>([
    ['Data 1', 'Data 2', 'Data 3'],
    ['Data 4', 'Data 5', 'Data 6'],
  ]);

  const markdownPreview = useMemo(() => {
    const colCount = headers.length;
    const headerLine = `| ${headers.map((h) => escapeCellPipesOutsideMath(h || 'Kolom')).join(' | ')} |`;
    const sepLine = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
    const bodyLines = rows.map(
      (row) =>
        `| ${Array.from({ length: colCount }, (_, cIdx) => escapeCellPipesOutsideMath(row[cIdx] || '')).join(' | ')} |`
    );
    return [headerLine, sepLine, ...bodyLines].join('\n');
  }, [headers, rows]);

  if (!open) return null;

  const addColumn = () => {
    if (headers.length >= 8) return;
    const nextIdx = headers.length + 1;
    setHeaders((prev) => [...prev, `Kolom ${nextIdx}`]);
    setRows((prev) => prev.map((r) => [...r, '']));
  };

  const removeColumn = () => {
    if (headers.length <= 1) return;
    setHeaders((prev) => prev.slice(0, -1));
    setRows((prev) => prev.map((r) => r.slice(0, -1)));
  };

  const addRow = () => {
    if (rows.length >= 12) return;
    setRows((prev) => [...prev, Array.from({ length: headers.length }, () => '')]);
  };

  const removeRow = () => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.slice(0, -1));
  };

  const updateHeader = (colIdx: number, val: string) => {
    setHeaders((prev) => prev.map((h, i) => (i === colIdx ? val : h)));
  };

  const updateCell = (rowIdx: number, colIdx: number, val: string) => {
    setRows((prev) =>
      prev.map((row, r) => (r === rowIdx ? row.map((cell, c) => (c === colIdx ? val : cell)) : row))
    );
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 shadow-2xl my-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <TableIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">
                Buat Tabel Soal
              </h3>
              <p className="text-xs text-slate-500">
                Isi judul kolom dan data sel (mendukung teks maupun rumus KaTeX $...$).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800 p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Kontrol Ukuran Baris & Kolom */}
        <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Columns3 className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-semibold text-slate-700">Kolom ({headers.length}):</span>
            <button
              type="button"
              onClick={removeColumn}
              disabled={headers.length <= 1}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="Kurangi kolom"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={addColumn}
              disabled={headers.length >= 8}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="Tambah kolom"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Rows3 className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-semibold text-slate-700">Baris Data ({rows.length}):</span>
            <button
              type="button"
              onClick={removeRow}
              disabled={rows.length <= 1}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="Kurangi baris"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={addRow}
              disabled={rows.length >= 12}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              title="Tambah baris"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Grid Input Sel Tabel */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 border-b border-slate-200">
              <tr>
                {headers.map((header, colIdx) => (
                  <th key={colIdx} className="p-2 border-r last:border-r-0 border-slate-200 min-w-[120px]">
                    <input
                      type="text"
                      value={header}
                      onChange={(e) => updateHeader(colIdx, e.target.value)}
                      placeholder={`Judul Kolom ${colIdx + 1}`}
                      className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {headers.map((_, colIdx) => (
                    <td key={colIdx} className="p-2 border-r last:border-r-0 border-slate-200 min-w-[120px]">
                      <input
                        type="text"
                        value={row[colIdx] || ''}
                        onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                        placeholder={`Baris ${rowIdx + 1}, Kolom ${colIdx + 1}`}
                        className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pratinjau Hasil Tabel */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-500">Pratinjau Tampilan Tabel:</p>
          <div className="text-sm text-slate-900">
            <MathRenderer content={markdownPreview} />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onInsert(markdownPreview);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
          >
            Sisipkan Tabel ke Soal
          </button>
        </div>
      </div>
    </div>
  );
};
