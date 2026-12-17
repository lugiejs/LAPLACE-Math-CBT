import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  Upload,
  X,
  Sigma,
  Image as ImageIcon,
  ImagePlus,
  Table as TableIcon,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import type { AdminExam, AdminQuestion, OptionCount, OptionKey } from '../../types/cbt';
import { MathRenderer } from '../../components/cbt/MathRenderer';
import { TableBuilderModal } from '../../components/cbt/TableBuilderModal';
import { LATEX_SNIPPETS, hasInlinePrimaryImage } from '../../lib/katex-utils';
import {
  QUESTION_FONT_OPTIONS,
  getQuestionFontConfig,
  type QuestionFontSize,
} from '../../lib/theme';

interface AdminQuestionsTabProps {
  adminToken: string;
  initialExamId?: string;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

function getQuestionOptionCount(q: AdminQuestion): OptionCount {
  if (q.optionCount === 4 || q.optionCount === 5) return q.optionCount;
  const hasE = Boolean(q.optionE?.trim() || q.optionEImage);
  return hasE ? 5 : 4;
}

export const AdminQuestionsTab: React.FC<AdminQuestionsTabProps> = ({
  adminToken,
  initialExamId,
}) => {
  const [exams, setExams] = useState<AdminExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || '');
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewFontSize, setPreviewFontSize] = useState<QuestionFontSize>('base');

  // Modal Editor Soal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [questionText, setQuestionText] = useState('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [optionE, setOptionE] = useState('');
  const [optionAImage, setOptionAImage] = useState('');
  const [optionBImage, setOptionBImage] = useState('');
  const [optionCImage, setOptionCImage] = useState('');
  const [optionDImage, setOptionDImage] = useState('');
  const [optionEImage, setOptionEImage] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState<OptionKey>('A');
  const [optionCount, setOptionCount] = useState<OptionCount>(5);
  const [scoreWeight, setScoreWeight] = useState(10);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [stimulusMode, setStimulusMode] = useState<'url' | 'upload'>('url');
  const [openOptionUrl, setOpenOptionUrl] = useState<Record<OptionKey, boolean>>({
    A: false,
    B: false,
    C: false,
    D: false,
    E: false,
  });
  const [brokenPreviewUrls, setBrokenPreviewUrls] = useState<Record<string, boolean>>({});
  const [activeMathTarget, setActiveMathTarget] = useState<'question' | OptionKey>('question');
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const questionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const optionInputRefs = useRef<Partial<Record<OptionKey, HTMLInputElement | null>>>({});

  // Preview Modal
  const [previewQuestion, setPreviewQuestion] = useState<AdminQuestion | null>(null);

  useEffect(() => {
    fetch('/api/admin/exams', { headers: { Authorization: `Bearer ${adminToken}` } })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: AdminExam[]) => {
        const safeList = Array.isArray(list) ? list : [];
        setExams(safeList);
        if (initialExamId && safeList.some((e) => e.id === initialExamId)) {
          setSelectedExamId(initialExamId);
        } else if (!selectedExamId && safeList.length > 0) {
          setSelectedExamId(safeList[0].id);
        }
      })
      .catch(() => {});
  }, [adminToken, initialExamId]);

  const loadQuestions = async (examId: string) => {
    if (!examId) {
      setQuestions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/questions?examId=${encodeURIComponent(examId)}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) setQuestions(await res.json());
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedExamId) loadQuestions(selectedExamId);
  }, [selectedExamId]);

  const openCreate = () => {
    const selectedExam = exams.find((ex) => ex.id === selectedExamId);
    setEditingId(null);
    setQuestionNumber(questions.length + 1);
    setQuestionText('');
    setImageUrl('');
    setOptionA('');
    setOptionB('');
    setOptionC('');
    setOptionD('');
    setOptionE('');
    setOptionAImage('');
    setOptionBImage('');
    setOptionCImage('');
    setOptionDImage('');
    setOptionEImage('');
    setOptionCount(selectedExam?.optionCount ?? 5);
    setCorrectAnswer('A');
    setScoreWeight(10);
    setStimulusMode('url');
    setOpenOptionUrl({ A: false, B: false, C: false, D: false, E: false });
    setBrokenPreviewUrls({});
    setActiveMathTarget('question');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (q: AdminQuestion) => {
    const detectedCount = getQuestionOptionCount(q);
    setEditingId(q.id);
    setQuestionNumber(q.questionNumber);
    setQuestionText(q.questionText);
    setImageUrl(q.imageUrl || '');
    setOptionA(q.optionA);
    setOptionB(q.optionB);
    setOptionC(q.optionC);
    setOptionD(q.optionD);
    setOptionE(q.optionE);
    setOptionAImage(q.optionAImage || '');
    setOptionBImage(q.optionBImage || '');
    setOptionCImage(q.optionCImage || '');
    setOptionDImage(q.optionDImage || '');
    setOptionEImage(q.optionEImage || '');
    setOptionCount(detectedCount);
    setCorrectAnswer(q.correctAnswer);
    setScoreWeight(q.scoreWeight);
    setStimulusMode(q.imageUrl?.startsWith('/uploads/') ? 'upload' : 'url');
    setOpenOptionUrl({
      A: Boolean(q.optionAImage),
      B: Boolean(q.optionBImage),
      C: Boolean(q.optionCImage),
      D: Boolean(q.optionDImage),
      E: Boolean(q.optionEImage),
    });
    setBrokenPreviewUrls({});
    setActiveMathTarget('question');
    setFormError(null);
    setEditorOpen(true);
  };

  const handleOptionCountChange = (nextCount: OptionCount) => {
    setOptionCount(nextCount);
    const allowed = OPTION_KEYS.slice(0, nextCount);
    if (!allowed.includes(correctAnswer)) {
      setCorrectAnswer(allowed[allowed.length - 1]);
    }
    if (activeMathTarget !== 'question' && !allowed.includes(activeMathTarget)) {
      setActiveMathTarget('question');
    }
  };

  const uploadImage = async (field: string, file: File, onDone: (url: string) => void) => {
    setUploadingField(field);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        onDone(data.url);
      } else {
        setFormError(data.error || 'Gagal mengunggah gambar.');
      }
    } catch {
      setFormError('Gagal terhubung ke server saat mengunggah gambar.');
    } finally {
      setUploadingField(null);
    }
  };

  const isValidImageUrlInput = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return true;
    return trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const imgFields = [
      { label: 'Gambar stimulus soal', value: imageUrl },
      { label: 'Gambar opsi A', value: optionAImage },
      { label: 'Gambar opsi B', value: optionBImage },
      { label: 'Gambar opsi C', value: optionCImage },
      ...(optionCount >= 4 ? [{ label: 'Gambar opsi D', value: optionDImage }] : []),
      ...(optionCount === 5 ? [{ label: 'Gambar opsi E', value: optionEImage }] : []),
    ];
    for (const f of imgFields) {
      if (!isValidImageUrlInput(f.value)) {
        setFormError(`${f.label} harus diawali dengan https://, http://, atau /`);
        return;
      }
    }

    const payload = {
      examId: selectedExamId,
      questionNumber: Number(questionNumber),
      questionText,
      imageUrl: imageUrl.trim() || null,
      optionA,
      optionB,
      optionC,
      optionD: optionCount >= 4 ? optionD : '',
      optionE: optionCount === 5 ? optionE : '',
      optionAImage: optionAImage.trim() || null,
      optionBImage: optionBImage.trim() || null,
      optionCImage: optionCImage.trim() || null,
      optionDImage: optionCount >= 4 ? optionDImage.trim() || null : null,
      optionEImage: optionCount === 5 ? optionEImage.trim() || null : null,
      optionCount,
      correctAnswer,
      scoreWeight: Number(scoreWeight),
    };

    const url = editingId ? `/api/admin/questions/${editingId}` : '/api/admin/questions';
    const method = editingId ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan soal.');
        return;
      }

      setEditorOpen(false);
      loadQuestions(selectedExamId);
    } catch {
      setFormError('Gagal terhubung ke server saat menyimpan soal.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/questions/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) loadQuestions(selectedExamId);
    } catch {
      // Ignore transient network errors
    }
  };

  const optionBindings: Record<
    OptionKey,
    {
      text: string;
      setText: (v: string) => void;
      img: string;
      setImg: (v: string) => void;
    }
  > = {
    A: { text: optionA, setText: setOptionA, img: optionAImage, setImg: setOptionAImage },
    B: { text: optionB, setText: setOptionB, img: optionBImage, setImg: setOptionBImage },
    C: { text: optionC, setText: setOptionC, img: optionCImage, setImg: setOptionCImage },
    D: { text: optionD, setText: setOptionD, img: optionDImage, setImg: setOptionDImage },
    E: { text: optionE, setText: setOptionE, img: optionEImage, setImg: setOptionEImage },
  };

  const insertLatexSnippet = (snippet: string) => {
    const targetEl =
      activeMathTarget === 'question'
        ? questionInputRef.current
        : optionInputRefs.current[activeMathTarget] || null;
    const currentVal =
      activeMathTarget === 'question' ? questionText : optionBindings[activeMathTarget].text;
    const setter =
      activeMathTarget === 'question' ? setQuestionText : optionBindings[activeMathTarget].setText;

    if (targetEl && typeof targetEl.selectionStart === 'number' && typeof targetEl.selectionEnd === 'number') {
      const start = targetEl.selectionStart;
      const end = targetEl.selectionEnd;
      const prefix = currentVal.slice(0, start);
      const suffix = currentVal.slice(end);
      const needsSpaceBefore = prefix.length > 0 && !/\s$/.test(prefix);
      const needsSpaceAfter = suffix.length > 0 && !/^\s/.test(suffix);
      const inserted = `${needsSpaceBefore ? ' ' : ''}${snippet}${needsSpaceAfter ? ' ' : ''}`;
      const nextVal = `${prefix}${inserted}${suffix}`;
      setter(nextVal);
      const nextCaret = prefix.length + inserted.length;
      window.requestAnimationFrame(() => {
        targetEl.focus();
        targetEl.setSelectionRange(nextCaret, nextCaret);
      });
      return;
    }

    setter(`${currentVal}${currentVal ? ' ' : ''}${snippet}`);
  };

  const insertBlockIntoQuestion = (blockText: string) => {
    setActiveMathTarget('question');
    const el = questionInputRef.current;
    if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const prefix = questionText.slice(0, start);
      const suffix = questionText.slice(end);
      const lead = prefix.length === 0 ? '' : prefix.endsWith('\n\n') ? '' : prefix.endsWith('\n') ? '\n' : '\n\n';
      const trail = suffix.length === 0 ? '' : suffix.startsWith('\n\n') ? '' : suffix.startsWith('\n') ? '\n' : '\n\n';
      const inserted = `${lead}${blockText}${trail}`;
      const nextVal = `${prefix}${inserted}${suffix}`;
      setQuestionText(nextVal);
      const nextCaret = prefix.length + inserted.length;
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      });
      return;
    }

    setQuestionText((prev) => `${prev.trimEnd() ? `${prev.trimEnd()}\n\n` : ''}${blockText}`);
  };

  const insertInlineImageMarker = () => {
    if (hasInlinePrimaryImage(questionText)) {
      questionInputRef.current?.focus();
      return;
    }
    insertBlockIntoQuestion('[[GAMBAR]]');
  };

  const removeInlineImageMarker = () => {
    setQuestionText((prev) =>
      prev
        .replace(/\n{0,2}\[\[GAMBAR\]\]\n{0,2}/gi, (match, offset, full) => {
          const atStart = offset === 0;
          const atEnd = offset + match.length === full.length;
          if (atStart || atEnd) return '';
          return '\n\n';
        })
        .trim()
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">Bank Soal &amp; Editor KaTeX</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tulis soal eksakta dengan rumus LaTeX ($...$ atau $$...$$) serta unggah gambar stimulus soal maupun opsi.
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedExamId}
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Soal Baru</span>
        </button>
      </div>

      {/* Filter Ujian */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label htmlFor="filterExam" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Pilih Ujian:
          </label>
          <select
            id="filterExam"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="flex-1 max-w-md h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.subjectName})
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          Total: {questions.length} butir soal
        </span>
      </div>

      {/* Daftar Soal */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Memuat bank soal...
          </div>
        ) : questions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Belum ada soal untuk ujian ini. Klik &ldquo;Tambah Soal Baru&rdquo; untuk mulai menyusun soal.
          </div>
        ) : (
          questions.map((q) => {
            const qOptionCount = getQuestionOptionCount(q);
            const lastOptionKey = OPTION_KEYS[qOptionCount - 1];
            return (
            <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                  <span className="font-mono font-bold text-slate-900 text-sm">No. {q.questionNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">Kunci: {q.correctAnswer}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{qOptionCount} Pilihan (A–{lastOptionKey})</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Bobot: {q.scoreWeight}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewQuestion(q)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pratinjau</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                    title="Edit soal"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(q.id)}
                    className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                    title="Hapus soal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-sm text-slate-900">
                <MathRenderer
                  content={q.questionText}
                  primaryImageUrl={q.imageUrl}
                  compactImages
                />
              </div>

              {q.imageUrl && !hasInlinePrimaryImage(q.questionText) && (
                <img
                  src={q.imageUrl}
                  alt={`Stimulus soal ${q.questionNumber}`}
                  referrerPolicy="no-referrer"
                  className="max-h-36 rounded-lg border border-slate-200 object-contain"
                />
              )}
            </div>
            );
          })
        )}
      </div>

      {/* Modal Editor Soal dengan Live Preview KaTeX */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-4 flex justify-center items-start">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-5">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {editingId ? 'Edit Butir Soal' : 'Tambah Butir Soal Baru'}
              </h3>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Urut Soal</label>
                  <input
                    type="number"
                    min={1}
                    value={questionNumber}
                    onChange={(e) => setQuestionNumber(Number(e.target.value))}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jumlah Pilihan</label>
                  <select
                    value={optionCount}
                    onChange={(e) => handleOptionCountChange(Number(e.target.value) as OptionCount)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-medium bg-white"
                  >
                    <option value={5}>5 Pilihan (A–E) · SMA</option>
                    <option value={4}>4 Pilihan (A–D) · SD / SMP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kunci Jawaban</label>
                  <select
                    value={correctAnswer}
                    onChange={(e) => setCorrectAnswer(e.target.value as OptionKey)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-semibold bg-white"
                  >
                    {OPTION_KEYS.slice(0, optionCount).map((k) => (
                      <option key={k} value={k}>
                        Opsi {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bobot Nilai</label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={scoreWeight}
                    onChange={(e) => setScoreWeight(Number(e.target.value))}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Toolbar Sisip Cepat LaTeX */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Sigma className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Teks Pertanyaan / Wacana (mendukung $...$ dan $$...$$)</span>
                  </label>
                  <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5">
                    Target sisip rumus: {activeMathTarget === 'question' ? 'Teks Soal' : `Opsi ${activeMathTarget}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {LATEX_SNIPPETS.map((snip) => (
                    <button
                      key={snip.label}
                      type="button"
                      title={snip.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertLatexSnippet(snip.insert)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                    >
                      + {snip.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Buat dan sisipkan tabel ke dalam teks soal"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setActiveMathTarget('question');
                      setTableModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 transition-colors cursor-pointer"
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                    <span>+ Tabel</span>
                  </button>
                  <button
                    type="button"
                    title="Sisipkan penanda [[GAMBAR]] di posisi kursor agar gambar tampil di tengah kalimat soal"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={insertInlineImageMarker}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>+ Posisi Gambar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <textarea
                    ref={questionInputRef}
                    rows={6}
                    value={questionText}
                    onFocus={() => setActiveMathTarget('question')}
                    onChange={(e) => setQuestionText(e.target.value)}
                    required
                    placeholder={'Contoh kalimat pembuka...\n\n[[GAMBAR]]\n\nBerdasarkan ilustrasi di atas, tentukan...'}
                    className="w-full p-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <div className="border border-slate-200 bg-slate-50 rounded-lg p-3.5 overflow-auto max-h-56">
                    <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                      Pratinjau Langsung (Rumus, Tabel &amp; Posisi Gambar):
                    </p>
                    <div className="text-sm text-slate-900">
                      {questionText ? (
                        <MathRenderer
                          content={questionText}
                          primaryImageUrl={imageUrl.trim() || null}
                          compactImages
                        />
                      ) : (
                        <span className="text-slate-400 italic">Pratinjau rumus, tabel, dan posisi gambar akan tampil di sini...</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Sisipkan Gambar Stimulus (Pilihan URL Gambar atau Unggah File) */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <ImageIcon className="w-4 h-4 text-slate-500" />
                    <span>Gambar Stimulus Soal (Opsional)</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setStimulusMode('url')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          stimulusMode === 'url'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>URL Gambar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStimulusMode('upload')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          stimulusMode === 'upload'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Unggah Berkas</span>
                      </button>
                    </div>

                    {imageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl('');
                          removeInlineImageMarker();
                        }}
                        className="text-xs text-red-700 hover:text-red-800 font-semibold px-2 py-1 cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {stimulusMode === 'url' ? (
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setBrokenPreviewUrls((prev) => ({ ...prev, stimulus: false }));
                      }}
                      placeholder="Masukkan tautan URL gambar (contoh: https://domain.com/gambar.png)"
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingField === 'question' ? 'Mengunggah...' : 'Pilih Berkas Gambar dari Perangkat'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setBrokenPreviewUrls((prev) => ({ ...prev, stimulus: false }));
                            uploadImage('question', file, setImageUrl);
                          }
                        }}
                      />
                    </label>
                    <span className="text-xs text-slate-500">Format PNG, JPG, WEBP, atau GIF (maks 3MB)</span>
                  </div>
                )}

                {imageUrl.trim() && (
                  <div className="space-y-3">
                    {brokenPreviewUrls.stimulus ? (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Pratinjau gambar tidak dapat dimuat. Pastikan URL diawali https:// dan mengarah langsung ke berkas gambar publik.
                      </p>
                    ) : (
                      <img
                        src={imageUrl.trim()}
                        alt="Preview stimulus"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenPreviewUrls((prev) => ({ ...prev, stimulus: true }))
                        }
                        className="max-h-40 rounded-lg border border-slate-200 bg-white object-contain"
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                      <span className="text-xs text-slate-600 font-medium">
                        Posisi tampilan gambar di lembar soal:
                      </span>
                      <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg">
                        <button
                          type="button"
                          onClick={removeInlineImageMarker}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            !hasInlinePrimaryImage(questionText)
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Di Atas Teks
                        </button>
                        <button
                          type="button"
                          onClick={insertInlineImageMarker}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            hasInlinePrimaryImage(questionText)
                              ? 'bg-white text-emerald-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Di Tengah Teks ([[GAMBAR]])
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Input Opsi Pilihan Ganda Dinamis (A-C / A-D / A-E) */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Opsi Pilihan Ganda A–{OPTION_KEYS[optionCount - 1]} (mendukung teks, rumus KaTeX, serta gambar via URL atau unggah)
                </p>
                {OPTION_KEYS.slice(0, optionCount).map((key) => {
                  const b = optionBindings[key];
                  const showUrlField = openOptionUrl[key] || Boolean(b.img);
                  const brokenKey = `opt_${key}`;
                  return (
                    <div key={key} className="border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                        <span
                          className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                            correctAnswer === key
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-700 border border-slate-300'
                          }`}
                        >
                          {key}
                        </span>
                        <input
                          ref={(el) => {
                            optionInputRefs.current[key] = el;
                          }}
                          type="text"
                          value={b.text}
                          onFocus={() => setActiveMathTarget(key)}
                          onChange={(e) => b.setText(e.target.value)}
                          required
                          placeholder={`Isi teks atau rumus opsi ${key}`}
                          className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-300 text-sm"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenOptionUrl((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              showUrlField
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                            title={`Sisipkan gambar opsi ${key} melalui URL`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>URL</span>
                          </button>
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingField === key ? '...' : 'Unggah'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setBrokenPreviewUrls((prev) => ({ ...prev, [brokenKey]: false }));
                                  uploadImage(key, file, b.setImg);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {b.text.includes('$') && (
                        <div className="pl-9 text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                          <span className="text-[11px] font-medium text-slate-500 mr-2">Pratinjau:</span>
                          <MathRenderer content={b.text} className="inline" />
                        </div>
                      )}

                      {showUrlField && (
                        <div className="pl-9 flex items-center gap-2">
                          <div className="relative flex-1">
                            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                            <input
                              type="text"
                              value={b.img}
                              onChange={(e) => {
                                b.setImg(e.target.value);
                                setBrokenPreviewUrls((prev) => ({ ...prev, [brokenKey]: false }));
                              }}
                              placeholder={`Tempel URL gambar untuk opsi ${key} (https://...)`}
                              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                          </div>
                          {b.img && (
                            <button
                              type="button"
                              onClick={() => {
                                b.setImg('');
                                setOpenOptionUrl((prev) => ({ ...prev, [key]: false }));
                              }}
                              className="text-xs text-red-700 font-medium px-2 py-1 shrink-0"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      )}

                      {b.img.trim() && (
                        <div className="pl-9">
                          {brokenPreviewUrls[brokenKey] ? (
                            <span className="text-xs text-amber-800">
                              URL gambar opsi {key} tidak dapat dimuat.
                            </span>
                          ) : (
                            <img
                              src={b.img.trim()}
                              alt={`Opsi ${key}`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenPreviewUrls((prev) => ({ ...prev, [brokenKey]: true }))
                              }
                              className="max-h-24 rounded border border-slate-200 object-contain bg-white"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {formError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
                >
                  Simpan Butir Soal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Question Preview */}
      {previewQuestion && (() => {
        const previewFontConfig = getQuestionFontConfig(previewFontSize);
        return (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-display font-bold text-slate-900">
                Pratinjau Tampilan Soal No. {previewQuestion.questionNumber}
              </h3>
              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Ukuran teks pratinjau soal"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
                >
                  {QUESTION_FONT_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPreviewFontSize(opt.key)}
                      title={`Ukuran teks: ${opt.label}`}
                      className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        previewFontSize === opt.key
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setPreviewQuestion(null)} className="text-slate-500 p-1 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {previewQuestion.imageUrl && !hasInlinePrimaryImage(previewQuestion.questionText) && (
              <img
                src={previewQuestion.imageUrl}
                alt="Gambar soal"
                referrerPolicy="no-referrer"
                className="max-h-64 rounded-xl border border-slate-200 mb-4 object-contain"
              />
            )}

            <div className={`${previewFontConfig.proseClass} text-slate-900 mb-5`}>
              <MathRenderer
                content={previewQuestion.questionText}
                primaryImageUrl={previewQuestion.imageUrl}
              />
            </div>

            <div className="space-y-2.5">
              {OPTION_KEYS.slice(0, getQuestionOptionCount(previewQuestion)).map((k) => {
                const text =
                  k === 'A'
                    ? previewQuestion.optionA
                    : k === 'B'
                    ? previewQuestion.optionB
                    : k === 'C'
                    ? previewQuestion.optionC
                    : k === 'D'
                    ? previewQuestion.optionD
                    : previewQuestion.optionE;
                const img =
                  k === 'A'
                    ? previewQuestion.optionAImage
                    : k === 'B'
                    ? previewQuestion.optionBImage
                    : k === 'C'
                    ? previewQuestion.optionCImage
                    : k === 'D'
                    ? previewQuestion.optionDImage
                    : previewQuestion.optionEImage;
                const isCorrect = previewQuestion.correctAnswer === k;
                return (
                  <div
                    key={k}
                    className={`p-3 rounded-xl border flex items-start gap-3 ${
                      isCorrect ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="font-mono font-bold text-sm text-slate-800">{k}.</span>
                    <div className={`flex-1 ${previewFontConfig.optionClass} text-slate-900`}>
                      <MathRenderer content={text} />
                      {img && (
                        <img
                          src={img}
                          alt={`Opsi ${k}`}
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-28 rounded border border-slate-200"
                        />
                      )}
                    </div>
                    {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        );
      })()}

      <TableBuilderModal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        onInsert={(markdownTable) => insertBlockIntoQuestion(markdownTable)}
      />
    </div>
  );
};
