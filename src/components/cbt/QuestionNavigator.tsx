import React, { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, Circle } from 'lucide-react';
import type { StudentAnswerItem, StudentQuestion } from '../../types/cbt';

type FilterType = 'all' | 'answered' | 'unanswered' | 'doubtful';

interface QuestionNavigatorProps {
  questions: StudentQuestion[];
  answersMap: Record<string, StudentAnswerItem>;
  currentIndex: number;
  onSelectIndex: (index: number) => void;
}

export const QuestionNavigator: React.FC<QuestionNavigatorProps> = ({
  questions,
  answersMap,
  currentIndex,
  onSelectIndex,
}) => {
  const [filter, setFilter] = useState<FilterType>('all');

  const counts = useMemo(() => {
    let answered = 0;
    let doubtful = 0;
    let unanswered = 0;
    for (const q of questions) {
      const ans = answersMap[q.id];
      if (ans?.isDoubtful) {
        doubtful += 1;
      } else if (ans?.selectedOption) {
        answered += 1;
      } else {
        unanswered += 1;
      }
    }
    return { answered, doubtful, unanswered };
  }, [questions, answersMap]);

  const filteredIndices = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const ans = answersMap[q.id];
        if (filter === 'answered') return Boolean(ans?.selectedOption && !ans?.isDoubtful);
        if (filter === 'doubtful') return Boolean(ans?.isDoubtful);
        if (filter === 'unanswered') return !ans?.selectedOption && !ans?.isDoubtful;
        return true;
      });
  }, [questions, answersMap, filter]);

  return (
    <aside className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="text-sm font-semibold text-slate-900 font-display">Navigasi Soal</h2>
        <span className="text-xs text-slate-500 tabular-nums">
          {counts.answered + counts.doubtful}/{questions.length} terisi
        </span>
      </div>

      {/* Filter Segmented Control */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg">
        {(
          [
            { key: 'all', label: `Semua (${questions.length})` },
            { key: 'answered', label: `Dijawab (${counts.answered})` },
            { key: 'unanswered', label: `Kosong (${counts.unanswered})` },
            { key: 'doubtful', label: `Ragu (${counts.doubtful})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
              filter === tab.key
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Grid Nomor Soal */}
      <div className="grid grid-cols-5 gap-2 overflow-y-auto pr-0.5 max-h-[340px] lg:max-h-none">
        {filteredIndices.length === 0 ? (
          <div className="col-span-5 py-6 text-center text-xs text-slate-500">
            Tidak ada soal pada kategori ini.
          </div>
        ) : (
          filteredIndices.map(({ q, idx }) => {
            const ans = answersMap[q.id];
            const isActive = idx === currentIndex;
            const isDoubtful = Boolean(ans?.isDoubtful);
            const isAnswered = Boolean(ans?.selectedOption);

            let styleClass =
              'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200';
            if (isActive) {
              styleClass = 'bg-blue-600 border-blue-700 text-white ring-2 ring-blue-200';
            } else if (isDoubtful) {
              styleClass =
                'bg-amber-100 border-amber-400 text-amber-950 hover:bg-amber-200';
            } else if (isAnswered) {
              styleClass =
                'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`relative h-10 rounded-lg border font-mono text-sm font-semibold tabular-nums transition-colors flex flex-col items-center justify-center ${styleClass}`}
                aria-label={`Soal nomor ${q.displayNumber}${isDoubtful ? ' (Ragu-ragu)' : isAnswered ? ' (Sudah dijawab)' : ' (Belum dijawab)'}`}
              >
                <span>{q.displayNumber}</span>
                {ans?.selectedOption && (
                  <span className="text-[10px] leading-none font-sans opacity-90">
                    {ans.selectedOption}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Legenda Status */}
      <div className="mt-auto pt-3 border-t border-slate-100 grid grid-cols-2 gap-y-2 gap-x-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-blue-600 inline-block shrink-0" />
          <span>Aktif</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Dijawab</span>
        </div>
        <div className="flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Ragu-ragu</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>Belum</span>
        </div>
      </div>
    </aside>
  );
};
