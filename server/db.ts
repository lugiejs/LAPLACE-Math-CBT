import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

export interface SqliteStatementLike {
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
}

export interface SqliteDbLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
}

const noopStmt: SqliteStatementLike = {
  get: () => undefined,
  all: () => [],
  run: () => ({ changes: 0, lastInsertRowid: 0 }),
};

const noopDb: SqliteDbLike = {
  exec: () => undefined,
  prepare: () => noopStmt,
};

function createSafeSqliteDb(): { instance: SqliteDbLike; available: boolean } {
  try {
    const require = createRequire(import.meta.url);
    const sqliteModule = require('node:sqlite') as {
      DatabaseSync: new (location: string) => SqliteDbLike;
    };

    const isServerless = Boolean(
      process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
    );
    const DATA_DIR = isServerless
      ? path.join(os.tmpdir(), 'madrasahcbt-data')
      : path.resolve(process.cwd(), 'data');

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const DB_PATH = path.join(DATA_DIR, 'cbt.sqlite');
    const instance = new sqliteModule.DatabaseSync(DB_PATH);

    // Optimasi performa konkuren untuk 100+ peserta bersamaan
    instance.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
    `);

    return { instance, available: true };
  } catch (err) {
    console.warn(
      '[MadrasahCBT] Fallback SQLite lokal dinonaktifkan pada runtime ini; pastikan Supabase PostgreSQL aktif:',
      err instanceof Error ? err.message : err
    );
    return { instance: noopDb, available: false };
  }
}

const { instance: sqliteInstance, available: sqliteAvailable } = createSafeSqliteDb();
export const db: SqliteDbLike = sqliteInstance;
export const isLocalSqliteAvailable = sqliteAvailable;

export function initSchema(): void {
  if (!sqliteAvailable) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS institution_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL,
      logo_url TEXT,
      academic_year TEXT NOT NULL,
      exam_event_name TEXT NOT NULL,
      admin_pin_hash TEXT
    );

    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      passing_grade REAL NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      randomize_questions INTEGER NOT NULL DEFAULT 0,
      option_count INTEGER NOT NULL DEFAULT 5,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      exam_number TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      question_number INTEGER NOT NULL,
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
      correct_answer TEXT NOT NULL CHECK (correct_answer IN ('A','B','C','D','E')),
      score_weight REAL NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS exam_sessions (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      session_token TEXT NOT NULL,
      question_order_json TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'locked_cheating')),
      violations_count INTEGER NOT NULL DEFAULT 0,
      violation_logs_json TEXT NOT NULL DEFAULT '[]',
      ip_address TEXT,
      UNIQUE(exam_id, participant_id)
    );

    CREATE TABLE IF NOT EXISTS student_answers (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      selected_option TEXT CHECK (selected_option IN ('A','B','C','D','E') OR selected_option IS NULL),
      is_doubtful INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(session_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      total_correct INTEGER NOT NULL,
      total_wrong INTEGER NOT NULL,
      total_empty INTEGER NOT NULL,
      final_score REAL NOT NULL,
      passing_status TEXT NOT NULL CHECK (passing_status IN ('Lulus', 'Belum Tuntas')),
      completion_status TEXT NOT NULL DEFAULT 'Selesai',
      completed_at TEXT NOT NULL,
      UNIQUE(exam_id, participant_id)
    );

    CREATE TABLE IF NOT EXISTS supabase_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      project_url TEXT NOT NULL DEFAULT '',
      storage_bucket TEXT NOT NULL DEFAULT 'cbt-assets',
      sync_enabled INTEGER NOT NULL DEFAULT 0,
      last_sync_at TEXT,
      last_sync_status TEXT
    );

    CREATE TABLE IF NOT EXISTS developer_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      institution TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      website_url TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      photo_url TEXT
    );

    INSERT OR IGNORE INTO supabase_settings (id, project_url, storage_bucket, sync_enabled)
    VALUES (1, '', 'cbt-assets', 0);

    CREATE INDEX IF NOT EXISTS idx_questions_exam_id ON questions(exam_id, question_number);
    CREATE INDEX IF NOT EXISTS idx_sessions_exam_participant ON exam_sessions(exam_id, participant_id);
    CREATE INDEX IF NOT EXISTS idx_answers_session_id ON student_answers(session_id);
    CREATE INDEX IF NOT EXISTS idx_results_exam_id ON exam_results(exam_id);
    CREATE INDEX IF NOT EXISTS idx_participants_exam_number ON participants(exam_number);
  `);

  const examColumns = db.prepare('PRAGMA table_info(exams)').all() as Array<{ name: string }>;
  if (!examColumns.some((col) => col.name === 'option_count')) {
    db.exec('ALTER TABLE exams ADD COLUMN option_count INTEGER NOT NULL DEFAULT 5;');
  }
}

export function seedInitialData(): void {
  if (!sqliteAvailable) return;

  const instRow = db.prepare('SELECT id FROM institution_settings WHERE id = 1').get();
  if (!instRow) {
    db.prepare(`
      INSERT INTO institution_settings (id, school_name, logo_url, academic_year, exam_event_name, admin_pin_hash)
      VALUES (1, ?, ?, ?, ?, NULL)
    `).run(
      'MAN 1 Kota Bandung',
      '/src/assets/images/school_crest_logo_1797471608425.jpg',
      '2025/2026',
      'Asesmen Madrasah Berbasis Komputer 2026'
    );
  }

  const devRow = db.prepare('SELECT id FROM developer_profile WHERE id = 1').get();
  if (!devRow) {
    db.prepare(`
      INSERT INTO developer_profile (
        id, full_name, role_title, institution, email, phone, website_url, bio, photo_url
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Pengembang Sistem CBT',
      'Web Developer & Administrator Sistem Ujian',
      'Tim Pengembang Aplikasi Pendidikan',
      '',
      '',
      '',
      'Merancang dan mengembangkan sistem ujian berbasis komputer (CBT) yang ringan, aman dari kecurangan, serta mendukung rumus matematika KaTeX, tabel, dan gambar ilustrasi.',
      '/favicon.jpg'
    );
  }

  const examCount = db.prepare('SELECT COUNT(*) as total FROM exams').get() as { total: number };
  if (examCount.total > 0) {
    return;
  }

  const now = new Date().toISOString();
  const examMathId = crypto.randomUUID();
  const examScienceId = crypto.randomUUID();
  const examChemId = crypto.randomUUID();

  const insertExam = db.prepare(`
    INSERT INTO exams (id, title, subject_name, duration_minutes, passing_grade, is_active, randomize_questions, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertExam.run(examMathId, 'Asesmen Madrasah — Matematika Wajib', 'Matematika', 90, 75, 1, 0, now);
  insertExam.run(examScienceId, 'Uji Kompetensi IPA — Fisika & Biologi', 'Fisika & Biologi', 60, 75, 1, 1, now);
  insertExam.run(examChemId, 'Try Out Ujian Sekolah — Kimia Dasar', 'Kimia', 75, 72, 0, 0, now);

  const insertQuestion = db.prepare(`
    INSERT INTO questions (
      id, exam_id, question_number, question_text, image_url,
      option_a, option_b, option_c, option_d, option_e,
      correct_answer, score_weight
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertQuestion.run(
    crypto.randomUUID(),
    examMathId,
    1,
    'Diketahui fungsi kuadrat $f(x) = 2x^2 - 8x + 11$. Nilai minimum dari fungsi tersebut adalah $\\dots$',
    null,
    '$2$',
    '$3$',
    '$4$',
    '$5$',
    '$11$',
    'B',
    20
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examMathId,
    2,
    'Hasil dari integral tentu $$\\int_{1}^{3} (3x^2 - 4x + 2)\\,dx$$ adalah $\\dots$',
    null,
    '$10$',
    '$12$',
    '$14$',
    '$16$',
    '$18$',
    'C',
    20
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examMathId,
    3,
    'Jika $\\sin \\alpha = \\frac{3}{5}$ dengan $\\alpha$ berada pada kuadran II ($90^\\circ < \\alpha < 180^\\circ$), maka nilai dari $\\cos \\alpha + \\tan \\alpha$ adalah $\\dots$',
    null,
    '$-\\frac{31}{20}$',
    '$-\\frac{7}{20}$',
    '$\\frac{7}{20}$',
    '$\\frac{17}{20}$',
    '$\\frac{31}{20}$',
    'A',
    20
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examMathId,
    4,
    'Diketahui matriks $A = \\begin{pmatrix} 3 & 2 \\\\ 5 & 4 \\end{pmatrix}$ dan $B = \\begin{pmatrix} 1 & -1 \\\\ 2 & 3 \\end{pmatrix}$. Determinan dari matriks hasil perkalian $A \\cdot B$ adalah $\\dots$',
    null,
    '$6$',
    '$8$',
    '$10$',
    '$12$',
    '$14$',
    'C',
    20
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examMathId,
    5,
    'Sebuah kotak berisi $5$ bola hijau dan $3$ bola putih. Jika diambil $2$ bola sekaligus secara acak, peluang terambilnya $1$ bola hijau dan $1$ bola putih adalah $\\dots$',
    null,
    '$\\frac{15}{56}$',
    '$\\frac{5}{14}$',
    '$\\frac{15}{28}$',
    '$\\frac{9}{14}$',
    '$\\frac{25}{56}$',
    'C',
    20
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examScienceId,
    1,
    'Perhatikan diagram benda pada bidang miring dengan sudut kemiringan $\\theta = 30^\\circ$ di bawah ini. Jika massa balok $m = 4\\text{ kg}$ dan percepatan gravitasi $g = 10\\text{ m/s}^2$, besar komponen gaya berat sejajar bidang miring ($F_{g\\parallel}$) adalah $\\dots$',
    '/src/assets/images/physics_inclined_plane_1797471607852.jpg',
    '$10\\text{ N}$',
    '$20\\text{ N}$',
    '$20\\sqrt{3}\\text{ N}$',
    '$34,6\\text{ N}$',
    '$40\\text{ N}$',
    'B',
    25
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examScienceId,
    2,
    'Berdasarkan hukum Newton pada bidang miring licin tanpa gesekan ($f_s = 0$), percepatan balok menuruni bidang dengan $\\theta = 30^\\circ$ ($g = 10\\text{ m/s}^2$) sebesar $\\dots$',
    null,
    '$2{,}5\\text{ m/s}^2$',
    '$5{,}0\\text{ m/s}^2$',
    '$5\\sqrt{3}\\text{ m/s}^2$',
    '$8{,}6\\text{ m/s}^2$',
    '$10{,}0\\text{ m/s}^2$',
    'B',
    25
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examScienceId,
    3,
    'Perhatikan penampang sel tumbuhan pada gambar berikut. Organel yang berperan utama dalam proses fotosintesis dengan menangkap energi cahaya matahari untuk mengubah $\\text{CO}_2$ dan $\\text{H}_2\\text{O}$ menjadi glukosa adalah $\\dots$',
    '/src/assets/images/biology_plant_cell_1797471608394.jpg',
    'Vakuola Sentral (Central Vacuole)',
    'Mitokondria (Mitochondrion)',
    'Kloroplas (Chloroplast)',
    'Retikulum Endoplasma Kasar (Rough ER)',
    'Badan Golgi (Golgi Apparatus)',
    'C',
    25
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examScienceId,
    4,
    'Persamaan reaksi umum fotosintesis yang terjadi di dalam kloroplas tumbuhan hijau dituliskan sebagai berikut: $$6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\xrightarrow{\\text{cahaya}} \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$$ Gas oksigen ($\\text{O}_2$) yang dilepaskan ke atmosfer berasal dari proses $\\dots$',
    null,
    'Reduksi karbon dioksida pada siklus Calvin',
    'Fotolisis molekul air pada reaksi terang',
    'Pembentukan ATP di dalam matriks mitokondria',
    'Pengikatan gugus fosfat oleh RuBP di stroma',
    'Glikolisis glukosa di dalam sitoplasma',
    'B',
    25
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examChemId,
    1,
    'Berapakah nilai $\\text{pH}$ dari larutan asam sulfat $\\text{H}_2\\text{SO}_4$ dengan konsentrasi $0{,}005\\text{ M}$ yang terionisasi sempurna?',
    null,
    '$1{,}0$',
    '$2{,}0$',
    '$2{,}3$',
    '$3{,}0$',
    '$4{,}0$',
    'B',
    50
  );

  insertQuestion.run(
    crypto.randomUUID(),
    examChemId,
    2,
    'Pada reaksi kesetimbangan $$\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g) \\quad \\Delta H = -92\\text{ kJ}$$ Jika suhu sistem dinaikkan, maka kesetimbangan akan bergeser ke arah $\\dots$',
    null,
    'Kanan, menghasilkan lebih banyak $\\text{NH}_3$',
    'Kiri, reaksi bergeser ke arah endoterm',
    'Tidak bergeser karena jumlah mol sama',
    'Kanan apabila tekanan diturunkan',
    'Kiri disertai peningkatan nilai tetapan $K_c$',
    'B',
    50
  );

  const insertParticipant = db.prepare(`
    INSERT INTO participants (id, exam_number, full_name, class_name, is_active, created_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `);

  const p1 = crypto.randomUUID();
  const p2 = crypto.randomUUID();
  const p3 = crypto.randomUUID();
  const p4 = crypto.randomUUID();
  const p5 = crypto.randomUUID();
  const p6 = crypto.randomUUID();

  insertParticipant.run(p1, '2026-001', 'Ahmad Fauzan Al-Ghifari', 'XII IPA 1', now);
  insertParticipant.run(p2, '2026-002', 'Siti Nurhaliza Putri', 'XII IPA 1', now);
  insertParticipant.run(p3, '2026-003', 'Muhammad Rizky Pratama', 'XII IPA 2', now);
  insertParticipant.run(p4, '2026-004', 'Aisyah Rahmawati', 'XII IPA 2', now);
  insertParticipant.run(p5, '2026-005', 'Bima Sakti Wibowo', 'XII IPS 1', now);
  insertParticipant.run(p6, '2026-006', 'Zahra Khairunnisa', 'XII IPS 1', now);

  const s5 = crypto.randomUUID();
  const s6 = crypto.randomUUID();
  const qIds = (
    db.prepare('SELECT id FROM questions WHERE exam_id = ? ORDER BY question_number ASC').all(examMathId) as Array<{
      id: string;
    }>
  ).map((q) => q.id);

  db.prepare(`
    INSERT INTO exam_sessions (id, exam_id, participant_id, session_token, question_order_json, start_time, end_time, expires_at, status, violations_count, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', 0, '10.14.2.15')
  `).run(s5, examMathId, p5, crypto.randomBytes(24).toString('hex'), JSON.stringify(qIds), now, now, now);

  db.prepare(`
    INSERT INTO exam_results (id, exam_id, participant_id, session_id, total_correct, total_wrong, total_empty, final_score, passing_status, completion_status, completed_at)
    VALUES (?, ?, ?, ?, 4, 1, 0, 80, 'Lulus', 'Selesai', ?)
  `).run(crypto.randomUUID(), examMathId, p5, s5, now);

  db.prepare(`
    INSERT INTO exam_sessions (id, exam_id, participant_id, session_token, question_order_json, start_time, end_time, expires_at, status, violations_count, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', 1, '10.14.2.28')
  `).run(s6, examMathId, p6, crypto.randomBytes(24).toString('hex'), JSON.stringify(qIds), now, now, now);

  db.prepare(`
    INSERT INTO exam_results (id, exam_id, participant_id, session_id, total_correct, total_wrong, total_empty, final_score, passing_status, completion_status, completed_at)
    VALUES (?, ?, ?, ?, 3, 2, 0, 60, 'Belum Tuntas', 'Selesai', ?)
  `).run(crypto.randomUUID(), examMathId, p6, s6, now);
}

initSchema();
seedInitialData();
