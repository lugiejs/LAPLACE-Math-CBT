import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AdminResultRow, ExamResultSummary, InstitutionInfo } from '../types/cbt';

export function downloadParticipantTemplate(): void {
  const sampleRows = [
    { 'Nomor Peserta': '2026-101', 'Nama Lengkap': 'Nadia Kusuma Wardani', Kelas: 'XII IPA 1' },
    { 'Nomor Peserta': '2026-102', 'Nama Lengkap': 'Farhan Maulana Hakim', Kelas: 'XII IPA 2' },
    { 'Nomor Peserta': '2026-103', 'Nama Lengkap': 'Salsaabila Azzahra', Kelas: 'XII IPS 1' },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 18 }, { wch: 32 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Peserta');
  XLSX.writeFile(wb, 'Template_Import_Peserta_CBT.xlsx');
}

export async function parseParticipantExcel(
  file: File
): Promise<Array<{ examNumber: string; fullName: string; className: string }>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas Excel tidak memiliki sheet yang valid.');
  }
  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const normalizeHeader = (header: string) =>
    header
      .trim()
      .toLowerCase()
      .replace(/[\s_.-]+/g, ' ');

  const findColumnKey = (
    keys: string[],
    exactCandidates: string[],
    partialCandidates: string[],
    excludedKeys: Set<string>
  ): string | undefined => {
    const available = keys.filter((k) => !excludedKeys.has(k));

    for (const candidate of exactCandidates) {
      const matched = available.find((k) => normalizeHeader(k) === candidate);
      if (matched) return matched;
    }

    for (const candidate of partialCandidates) {
      const matched = available.find((k) => normalizeHeader(k).includes(candidate));
      if (matched) return matched;
    }

    return undefined;
  };

  const normalized: Array<{ examNumber: string; fullName: string; className: string }> = [];
  for (const row of rawRows) {
    const keys = Object.keys(row);
    const usedKeys = new Set<string>();

    const examNumberKey = findColumnKey(
      keys,
      ['nomor peserta', 'no peserta', 'exam number', 'nomor ujian', 'no ujian', 'nisn', 'nis', 'id'],
      ['nomor peserta', 'no peserta', 'exam number', 'nomor ujian', 'no ujian', 'nomor', 'nis'],
      usedKeys
    );
    if (examNumberKey) usedKeys.add(examNumberKey);

    const fullNameKey = findColumnKey(
      keys,
      ['nama lengkap', 'nama peserta', 'nama siswa', 'full name', 'nama', 'peserta', 'siswa'],
      ['nama lengkap', 'nama peserta', 'nama siswa', 'full name', 'nama'],
      usedKeys
    );
    if (fullNameKey) usedKeys.add(fullNameKey);

    const classNameKey = findColumnKey(
      keys,
      ['kelas', 'rombel', 'class', 'tingkat'],
      ['kelas', 'rombel', 'class'],
      usedKeys
    );

    const examNumber = examNumberKey ? String(row[examNumberKey] ?? '').trim() : '';
    const fullName = fullNameKey ? String(row[fullNameKey] ?? '').trim() : '';
    const className = (classNameKey ? String(row[classNameKey] ?? '').trim() : '') || '-';

    if (examNumber && fullName) {
      normalized.push({ examNumber, fullName, className });
    }
  }

  if (normalized.length === 0) {
    throw new Error(
      'Tidak ada baris peserta valid. Pastikan kolom bernama "Nomor Peserta", "Nama Lengkap", dan "Kelas".'
    );
  }
  return normalized;
}

export function exportResultsToExcel(
  rows: AdminResultRow[],
  institution: InstitutionInfo,
  filterLabel: string
): void {
  const data = rows.map((r, index) => ({
    No: index + 1,
    'Nomor Peserta': r.examNumber,
    'Nama Peserta': r.fullName,
    Kelas: r.className,
    'Mata Pelajaran': r.subjectName,
    'Judul Ujian': r.examTitle,
    Benar: r.totalCorrect,
    Salah: r.totalWrong,
    Kosong: r.totalEmpty,
    'Nilai Akhir': r.finalScore,
    KKM: r.passingGrade,
    Kelulusan: r.passingStatus,
    'Status Pengerjaan': r.completionStatus,
    Pelanggaran: r.violationsCount,
    'Waktu Selesai': new Date(r.completedAt).toLocaleString('id-ID'),
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 16 },
    { wch: 28 },
    { wch: 12 },
    { wch: 18 },
    { wch: 30 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 12 },
    { wch: 8 },
    { wch: 14 },
    { wch: 26 },
    { wch: 12 },
    { wch: 22 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai CBT');
  const safeName = `${institution.schoolName}_${filterLabel}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Rekap_Nilai_${safeName}.xlsx`);
}

export function exportResultsToPdf(
  rows: AdminResultRow[],
  institution: InstitutionInfo,
  filterLabel: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(institution.schoolName.toUpperCase(), 14, 15);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${institution.examEventName} — Tahun Pelajaran ${institution.academicYear}`, 14, 21);

  doc.setFontSize(10);
  doc.text(`Rekapitulasi Nilai: ${filterLabel}  |  Total Peserta Selesai: ${rows.length}`, 14, 27);

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'No',
        'No. Peserta',
        'Nama Lengkap',
        'Kelas',
        'Mata Pelajaran',
        'B',
        'S',
        'K',
        'Skor',
        'KKM',
        'Kelulusan',
        'Status',
      ],
    ],
    body: rows.map((r, idx) => [
      String(idx + 1),
      r.examNumber,
      r.fullName,
      r.className,
      r.subjectName,
      String(r.totalCorrect),
      String(r.totalWrong),
      String(r.totalEmpty),
      r.finalScore.toFixed(1),
      String(r.passingGrade),
      r.passingStatus,
      r.completionStatus,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [4, 120, 87], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const safeName = filterLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Rekap_Nilai_CBT_${safeName}.pdf`);
}

export function downloadStudentProofPdf(result: ExamResultSummary): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.8);
  doc.rect(12, 12, 186, 273);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(result.institution.schoolName.toUpperCase(), 105, 28, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(result.institution.examEventName, 105, 35, { align: 'center' });
  doc.text(`Tahun Pelajaran ${result.institution.academicYear}`, 105, 41, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(22, 47, 188, 47);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('BUKTI PENYELESAIAN UJIAN BERBASIS KOMPUTER', 105, 58, { align: 'center' });

  const infoRows = [
    ['Nomor Peserta', result.participant.examNumber],
    ['Nama Peserta', result.participant.fullName],
    ['Kelas / Rombel', result.participant.className],
    ['Nama Ujian', result.examTitle],
    ['Mata Pelajaran', result.subjectName],
    ['Waktu Selesai', new Date(result.completedAt).toLocaleString('id-ID')],
    ['Status Sesi', result.completionStatus],
  ];

  autoTable(doc, {
    startY: 66,
    margin: { left: 22, right: 22 },
    body: infoRows,
    theme: 'plain',
    styles: { fontSize: 10.5, cellPadding: 3 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 50, textColor: [71, 85, 105] },
      1: { textColor: [15, 23, 42] },
    },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 145;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(22, afterTableY + 8, 166, 48, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text('NILAI AKHIR', 55, afterTableY + 20, { align: 'center' });

  doc.setFontSize(30);
  doc.setTextColor(4, 120, 87);
  doc.text(result.finalScore.toFixed(1), 55, afterTableY + 36, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`KKM: ${result.passingGrade}  ·  ${result.passingStatus}`, 55, afterTableY + 46, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Jumlah Soal: ${result.totalQuestions}`, 115, afterTableY + 22);
  doc.text(`Jawaban Benar: ${result.totalCorrect}`, 115, afterTableY + 30);
  doc.text(`Jawaban Salah: ${result.totalWrong}`, 115, afterTableY + 38);
  doc.text(`Tidak Dijawab: ${result.totalEmpty}`, 115, afterTableY + 46);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Dokumen ini diterbitkan secara otomatis oleh sistem CBT Madrasah/Sekolah sebagai bukti resmi penyelesaian ujian.',
    105,
    afterTableY + 72,
    { align: 'center' }
  );

  doc.save(`Bukti_Ujian_${result.participant.examNumber}.pdf`);
}
