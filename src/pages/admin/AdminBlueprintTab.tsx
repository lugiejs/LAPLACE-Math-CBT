import React, { useState } from 'react';
import { FileCode2, FileText, Copy, Check, Download, ShieldCheck, Database } from 'lucide-react';
import type { InstitutionInfo } from '../../types/cbt';

interface AdminBlueprintTabProps {
  institution: InstitutionInfo;
}

const SUPABASE_SQL_SCHEMA = `-- ============================================================================
-- CETAK BIRU SKEMA DATABASE CBT ONLINE SEKOLAH / MADRASAH
-- Target Engine : Supabase (PostgreSQL 16+) + Row Level Security (RLS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pengaturan Profil Satuan Pendidikan & Kredensial Admin
CREATE TABLE IF NOT EXISTS public.institution_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name TEXT NOT NULL,
  logo_url TEXT,
  academic_year TEXT NOT NULL,
  exam_event_name TEXT NOT NULL,
  admin_pin_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1b. Profil Pengembang Aplikasi Web Ujian
CREATE TABLE IF NOT EXISTS public.developer_profile (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  full_name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  institution TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  website_url TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Jadwal & Konfigurasi Ujian
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 5 AND 300),
  passing_grade NUMERIC(5,2) NOT NULL DEFAULT 75.00 CHECK (passing_grade BETWEEN 0 AND 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
  option_count INTEGER NOT NULL DEFAULT 5 CHECK (option_count IN (4, 5)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Master Data Peserta Ujian
CREATE TABLE IF NOT EXISTS public.participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_number TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Bank Soal (Mendukung KaTeX & Gambar URL / Storage)
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_number INTEGER NOT NULL CHECK (question_number >= 1),
  question_text TEXT NOT NULL,
  image_url TEXT,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  option_e TEXT NOT NULL,
  option_a_image TEXT,
  option_b_image TEXT,
  option_c_image TEXT,
  option_d_image TEXT,
  option_e_image TEXT,
  correct_answer CHAR(1) NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D', 'E')),
  score_weight NUMERIC(6,2) NOT NULL DEFAULT 1.00 CHECK (score_weight > 0)
);

-- 5. Sesi Ujian Peserta & Pelacakan Anti-Kecurangan
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL,
  question_order_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  end_time TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed', 'locked_cheating')),
  violations_count INTEGER NOT NULL DEFAULT 0,
  violation_logs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ip_address INET,
  UNIQUE (exam_id, participant_id)
);

-- 6. Jawaban Peserta (Auto-Save per Butir)
CREATE TABLE IF NOT EXISTS public.student_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_option CHAR(1) CHECK (selected_option IN ('A', 'B', 'C', 'D', 'E') OR selected_option IS NULL),
  is_doubtful BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, question_id)
);

-- 7. Rekapitulasi Nilai Akhir (Dihitung Server-Side)
CREATE TABLE IF NOT EXISTS public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  total_correct INTEGER NOT NULL DEFAULT 0,
  total_wrong INTEGER NOT NULL DEFAULT 0,
  total_empty INTEGER NOT NULL DEFAULT 0,
  final_score NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  passing_status TEXT NOT NULL CHECK (passing_status IN ('Lulus', 'Belum Tuntas')),
  completion_status TEXT NOT NULL DEFAULT 'Selesai',
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, participant_id)
);

-- ============================================================================
-- INDEX PERFORMA UNTUK 100+ PESERTA KONKUREN
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_questions_exam_num ON public.questions (exam_id, question_number);
CREATE INDEX IF NOT EXISTS idx_sessions_exam_participant ON public.exam_sessions (exam_id, participant_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON public.exam_sessions (status);
CREATE INDEX IF NOT EXISTS idx_answers_session_id ON public.student_answers (session_id);
CREATE INDEX IF NOT EXISTS idx_results_exam_score ON public.exam_results (exam_id, final_score DESC);
CREATE INDEX IF NOT EXISTS idx_participants_exam_number ON public.participants (LOWER(exam_number));

-- ============================================================================
-- VIEW AMAN UNTUK SISI PESERTA (TANPA KOLOM correct_answer)
-- ============================================================================
CREATE OR REPLACE VIEW public.student_questions_view AS
SELECT
  id,
  exam_id,
  question_number,
  question_text,
  image_url,
  option_a,
  option_b,
  option_c,
  option_d,
  option_e,
  option_a_image,
  option_b_image,
  option_c_image,
  option_d_image,
  option_e_image,
  score_weight
FROM public.questions;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.institution_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.developer_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

-- Kebijakan Publik Terbatas (Hanya info sekolah, profil pengembang & ujian aktif)
DROP POLICY IF EXISTS "Public read institution" ON public.institution_settings;
CREATE POLICY "Public read institution"
  ON public.institution_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read developer" ON public.developer_profile;
CREATE POLICY "Public read developer"
  ON public.developer_profile FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read active exams" ON public.exams;
CREATE POLICY "Public read active exams"
  ON public.exams FOR SELECT
  USING (is_active = TRUE);

-- Akses penuh Proktor/Admin (terautentikasi Supabase Auth role admin/service_role)
DROP POLICY IF EXISTS "Admin full access exams" ON public.exams;
CREATE POLICY "Admin full access exams"
  ON public.exams FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') = 'proctor_admin')
  WITH CHECK ((auth.jwt() ->> 'role') = 'proctor_admin');

DROP POLICY IF EXISTS "Admin full access participants" ON public.participants;
CREATE POLICY "Admin full access participants"
  ON public.participants FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') = 'proctor_admin')
  WITH CHECK ((auth.jwt() ->> 'role') = 'proctor_admin');

DROP POLICY IF EXISTS "Admin full access questions" ON public.questions;
CREATE POLICY "Admin full access questions"
  ON public.questions FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') = 'proctor_admin')
  WITH CHECK ((auth.jwt() ->> 'role') = 'proctor_admin');

DROP POLICY IF EXISTS "Admin full access sessions" ON public.exam_sessions;
CREATE POLICY "Admin full access sessions"
  ON public.exam_sessions FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') = 'proctor_admin')
  WITH CHECK ((auth.jwt() ->> 'role') = 'proctor_admin');

DROP POLICY IF EXISTS "Admin full access results" ON public.exam_results;
CREATE POLICY "Admin full access results"
  ON public.exam_results FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') = 'proctor_admin')
  WITH CHECK ((auth.jwt() ->> 'role') = 'proctor_admin');

-- Kebijakan Storage Bucket untuk Gambar Soal
INSERT INTO storage.buckets (id, name, public)
VALUES ('cbt-assets', 'cbt-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public view cbt-assets" ON storage.objects;
CREATE POLICY "Public view cbt-assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'cbt-assets');

DROP POLICY IF EXISTS "Admin upload cbt-assets" ON storage.objects;
CREATE POLICY "Admin upload cbt-assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'cbt-assets');

-- ============================================================================
-- HAK AKSES SCHEMA & TABEL (WAJIB UNTUK SINKRONISASI SERVER / SERVICE ROLE)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

GRANT SELECT ON public.institution_settings, public.developer_profile, public.exams, public.student_questions_view TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.exams, public.participants, public.questions, public.exam_sessions, public.student_answers, public.exam_results TO authenticated;
`;

function buildPrdMarkdown(institution: InstitutionInfo): string {
  return `# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## Aplikasi Web Computer Based Test (CBT) Online Sekolah & Madrasah

**Institusi Default:** ${institution.schoolName}
**Acara Ujian:** ${institution.examEventName}
**Tahun Pelajaran:** ${institution.academicYear}

---

### 1. Tujuan & Sasaran Sistem
1. Menyelenggarakan ujian daring yang stabil, cepat, dan responsif untuk akses konkuren minimal 100+ peserta bersamaan.
2. Menerapkan protokol integritas ujian anti-kecurangan (Fullscreen Lock, deteksi perpindahan tab/jendela, dan blokir pintasan salin-tempel).
3. Mendukung penulisan soal eksakta (Matematika, Fisika, Kimia) dengan render instan LaTeX/KaTeX serta lampiran gambar melalui unggah berkas maupun tautan URL gambar.
4. Menyediakan isolasi akses ketat antara Peserta Ujian dan Proktor/Admin.
5. Memudahkan operasional sekolah melalui import peserta massal (.xlsx/.csv) dan export rekap nilai otomatis (.xlsx & .pdf).

### 2. Protokol Keamanan & Anti-Kecurangan
- **Fullscreen Enforcement:** Ujian dijalankan pada mode layar penuh. Keluar dari fullscreen menutup lembar soal dengan overlay pengunci sampai peserta kembali ke layar penuh.
- **Tab/Window Switch Detection:** Memantau event \`visibilitychange\`, \`blur\`, dan \`mouseleave\`. Meninggalkan halaman ujian >= 5 detik mencatat durasi dan memunculkan modal peringatan.
- **Violation Counter & Auto-Disqualification:** Batas toleransi 2 kali peringatan. Pelanggaran ke-3 memicu force submit otomatis ke server dengan status \`Terkunci - Indikasi Kecurangan\`.
- **Browser Lockout:** Menonaktifkan klik kanan, seleksi teks soal, \`Ctrl+C/V/U/S/P\`, \`F12\`, \`PrintScreen\`, dan \`Ctrl+Shift+I\`.
- **Ketahanan Jaringan (Offline-First):** Jawaban disimpan seketika ke \`localStorage\` & \`IndexedDB\`, lalu dikirim asinkron ke server. Kunci jawaban (\`correct_answer\`) tidak pernah dikirim ke sisi klien peserta.

### 3. Kebutuhan Fungsional Utama
- **Role Peserta:** Login tervalidasi nomor peserta & status selesai, Ruang Ujian (Countdown Timer sinkron server, Navigasi Soal berwarna Hijau/Biru/Kuning/Abu-abu, Zoom Gambar, Ragu-ragu), serta Halaman Selesai dengan cetak bukti PDF.
- **Role Admin/Proktor:** Pengaturan Profil Madrasah & PIN, CRUD & Import Excel Peserta, Manajemen Jadwal Ujian (Durasi, KKM, Acak Soal), Bank Soal (Editor KaTeX Live Preview + Gambar URL/Upload + Question Preview), Rekap Nilai Export Excel/PDF, dan Reset Sesi Peserta.
`;
}

export const AdminBlueprintTab: React.FC<AdminBlueprintTabProps> = ({ institution }) => {
  const [subTab, setSubTab] = useState<'prd' | 'sql'>('prd');
  const [copied, setCopied] = useState(false);

  const prdMarkdown = buildPrdMarkdown(institution);

  const handleCopy = async () => {
    const content = subTab === 'prd' ? prdMarkdown : SUPABASE_SQL_SCHEMA;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback jika clipboard diblokir
    }
  };

  const handleDownload = () => {
    const isPrd = subTab === 'prd';
    const content = isPrd ? prdMarkdown : SUPABASE_SQL_SCHEMA;
    const filename = isPrd ? 'PRD_CBT_Madrasah_Sekolah.md' : 'schema_cbt_supabase_rls.sql';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Cetak Biru PRD &amp; Skema SQL Supabase
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Dokumentasi arsitektur produk (PRD) serta skrip SQL PostgreSQL 16 + Row Level Security (RLS) siap pakai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Tersalin!' : subTab === 'prd' ? 'Salin PRD' : 'Salin SQL'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{subTab === 'prd' ? 'Unduh PRD (.md)' : 'Unduh SQL (.sql)'}</span>
          </button>
        </div>
      </div>

      {/* Segmented Control */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setSubTab('prd');
            setCopied(false);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'prd'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Cetak Biru PRD</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('sql');
            setCopied(false);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'sql'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCode2 className="w-4 h-4" />
          <span>SQL Supabase (PostgreSQL + RLS)</span>
        </button>
      </div>

      {subTab === 'prd' ? (
        <div className="space-y-5">
          {/* Ringkasan PRD */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <p className="text-xs font-medium text-emerald-800">
                Product Requirements Document · {institution.schoolName}
              </p>
              <h2 className="text-lg font-bold text-slate-900 font-display mt-0.5">
                1. Tujuan Utama &amp; Arsitektur Sistem
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-700">
              <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
                <p className="font-semibold text-slate-900">Kapasitas &amp; Ketahanan Koneksi</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Dirancang untuk akses konkuren 100+ peserta bersamaan menggunakan auto-save lokal instan (localStorage &amp; IndexedDB) serta sinkronisasi latar belakang ke server agar jawaban tetap aman saat jaringan terputus sementara.
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
                <p className="font-semibold text-slate-900">Keamanan &amp; Penilaian Server-Side</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kunci jawaban tidak pernah dikirim ke peramban siswa saat ujian berlangsung. Skor akhir, status kelulusan KKM, dan penguncian pelanggaran diproses langsung di server secara atomik.
                </p>
              </div>
            </div>
          </div>

          {/* Protokol Anti-Kecurangan */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2 border-b border-slate-100 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <span>2. Protokol Integritas &amp; Anti-Kecurangan</span>
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Mekanisme</th>
                    <th className="px-4 py-2.5">Pemicu / Aturan</th>
                    <th className="px-4 py-2.5">Tindakan Sistem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">Fullscreen Lock</td>
                    <td className="px-4 py-3 text-slate-700">Peserta keluar dari mode layar penuh</td>
                    <td className="px-4 py-3 text-slate-700">Overlay menutupi seluruh soal hingga kembali fullscreen</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">Tab / Window Detection</td>
                    <td className="px-4 py-3 text-slate-700">Event visibilitychange, blur, mouseleave &ge; 5 detik</td>
                    <td className="px-4 py-3 text-slate-700">Mencatat durasi keluar &amp; memunculkan modal peringatan</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">Toleransi Pelanggaran</td>
                    <td className="px-4 py-3 text-slate-700">Maksimal 2 peringatan; pelanggaran ke-3</td>
                    <td className="px-4 py-3 text-slate-700">Force submit otomatis (Status: Terkunci - Indikasi Kecurangan)</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">Browser Lockout</td>
                    <td className="px-4 py-3 text-slate-700">Klik kanan, seleksi teks, Ctrl+C/V/U, F12, PrintScreen</td>
                    <td className="px-4 py-3 text-slate-700">Diblokir penuh selama sesi ujian berlangsung</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Matriks Fitur */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 font-display border-b border-slate-100 pb-3">
              3. Matriks Fitur Peserta &amp; Proktor/Admin
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-900">A. Modul Peserta Ujian</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700">
                  <li>Login tervalidasi database peserta &amp; pemeriksaan status selesai ujian.</li>
                  <li>Ruang Ujian dengan timer server, peringatan merah sisa &lt; 5 menit.</li>
                  <li>Navigasi soal interaktif berkode warna (Biru, Hijau, Kuning, Abu-abu) + filter status.</li>
                  <li>Render rumus matematika/kimia/fisika KaTeX instan serta zoom gambar stimulus.</li>
                  <li>Rekap skor akhir, status kelulusan KKM, dan unduh Bukti Selesai Ujian (PDF).</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-900">B. Modul Proktor / Administrator</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700">
                  <li>Konfigurasi profil sekolah/madrasah, logo, tahun pelajaran, dan PIN admin.</li>
                  <li>Manajemen peserta satuan serta Import Massal Excel (.xlsx/.csv) &amp; template.</li>
                  <li>Manajemen jadwal ujian (durasi, KKM, aktivasi, pengacakan urutan soal).</li>
                  <li>Bank Soal dengan toolbar LaTeX cepat, pratinjau langsung KaTeX, serta gambar via URL atau unggah berkas.</li>
                  <li>Monitoring sesi, Reset Akses Peserta, serta Export Rekap Nilai Excel (.xlsx) &amp; PDF.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Database className="w-4 h-4 text-emerald-700" />
              <span>schema_cbt_supabase_rls.sql · 7 Tabel + Index Performa + View Aman + RLS + Storage Bucket</span>
            </div>
            <span className="text-xs text-slate-500">Siap dijalankan di Supabase SQL Editor</span>
          </div>
          <pre className="p-5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-100 bg-slate-950 max-h-[640px]">
            <code>{SUPABASE_SQL_SCHEMA}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
