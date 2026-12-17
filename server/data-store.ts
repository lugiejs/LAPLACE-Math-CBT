import crypto from 'node:crypto';
import net from 'node:net';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { db } from './db.ts';

export type OptionCount = 4 | 5;
export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E';
export const ALL_OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D', 'E'] as const;

export function normalizeOptionCount(value: unknown): OptionCount {
  const num = Number(value);
  if (num === 4 || num === 3) return 4;
  return 5;
}

export function inferQuestionOptionCount(q: {
  option_d?: unknown;
  option_d_image?: unknown;
  option_e?: unknown;
  option_e_image?: unknown;
}): OptionCount {
  const hasE = Boolean(String(q.option_e || '').trim() || q.option_e_image);
  return hasE ? 5 : 4;
}

export function getAllowedOptionKeys(count: OptionCount): OptionKey[] {
  return [...ALL_OPTION_KEYS.slice(0, count)];
}

export interface QuestionRow {
  id: string;
  exam_id: string;
  question_number: number;
  question_text: string;
  image_url: string | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  option_a_image: string | null;
  option_b_image: string | null;
  option_c_image: string | null;
  option_d_image: string | null;
  option_e_image: string | null;
  correct_answer: OptionKey;
  score_weight: number;
}

export interface InstitutionData {
  schoolName: string;
  logoUrl: string | null;
  academicYear: string;
  examEventName: string;
}

export interface DeveloperData {
  fullName: string;
  roleTitle: string;
  institution: string;
  email: string;
  phone: string;
  websiteUrl: string;
  bio: string;
  photoUrl: string | null;
}

const DEFAULT_INSTITUTION_ROW = {
  id: 1,
  school_name: 'MAN 1 Kota Bandung',
  logo_url: '/src/assets/images/school_crest_logo_1797471608425.jpg',
  academic_year: '2025/2026',
  exam_event_name: 'Asesmen Madrasah Berbasis Komputer 2026',
  admin_pin_hash: null as string | null,
};

const DEFAULT_DEVELOPER_ROW = {
  id: 1,
  full_name: 'Pengembang Sistem CBT',
  role_title: 'Web Developer & Administrator Sistem Ujian',
  institution: 'Tim Pengembang Aplikasi Pendidikan',
  email: '',
  phone: '',
  website_url: '',
  bio: 'Merancang dan mengembangkan sistem ujian berbasis komputer (CBT) yang ringan, aman dari kecurangan, serta mendukung rumus matematika KaTeX, tabel, dan gambar ilustrasi.',
  photo_url: '/favicon.jpg',
};

export function normalizeSecretValue(raw?: string): string {
  let val = (raw || '').trim();
  val = val.replace(/^(SUPABASE_URL|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*/i, '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2) ||
    (val.startsWith('`') && val.endsWith('`') && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  val = val.replace(/^Bearer\s+/i, '').trim();
  return val;
}

function isLegacyJwtKey(key: string): boolean {
  return key.startsWith('eyJ') && key.split('.').length === 3;
}

function parseJwtPayloadUnsafe(key: string): { ref?: string; role?: string } | null {
  if (!isLegacyJwtKey(key)) return null;
  try {
    const payloadPart = key.split('.')[1];
    return JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
      ref?: string;
      role?: string;
    };
  } catch {
    return null;
  }
}

export function describeKeySafe(
  key: string,
  expectedRole: 'anon' | 'service_role',
  safeOrigin?: string | null
): {
  status: 'ok' | 'warn' | 'missing';
  label: string;
  warning: string | null;
} {
  if (!key) {
    return { status: 'missing', label: 'Belum diatur', warning: null };
  }
  const len = key.length;
  if (key.startsWith('sb_secret_')) {
    if (expectedRole === 'anon') {
      return {
        status: 'warn',
        label: `Secret key (sb_secret_..., ${len} kar)`,
        warning: 'SUPABASE_ANON_KEY berisi Secret key; seharusnya Publishable/anon key.',
      };
    }
    return { status: 'ok', label: `Secret key (sb_secret_..., ${len} kar)`, warning: null };
  }
  if (key.startsWith('sb_publishable_')) {
    if (expectedRole === 'service_role') {
      return {
        status: 'warn',
        label: `Publishable key (sb_publishable_..., ${len} kar)`,
        warning: 'SUPABASE_SERVICE_ROLE_KEY berisi Publishable key, bukan Secret key (sb_secret_...).',
      };
    }
    return { status: 'ok', label: `Publishable key (sb_publishable_..., ${len} kar)`, warning: null };
  }
  const payload = parseJwtPayloadUnsafe(key);
  if (payload) {
    const roleText = payload.role ? `role: ${payload.role}` : 'JWT';
    const refText = payload.ref ? `, ref: ${payload.ref}` : '';
    let warning: string | null = null;
    if (expectedRole === 'service_role' && payload.role === 'anon') {
      warning = 'SUPABASE_SERVICE_ROLE_KEY berisi kunci "anon", bukan "service_role".';
    } else if (expectedRole === 'anon' && payload.role === 'service_role') {
      warning = 'SUPABASE_ANON_KEY berisi kunci "service_role"; sebaiknya gunakan kunci "anon".';
    } else if (safeOrigin && payload.ref) {
      try {
        const hostRef = new URL(safeOrigin).hostname.split('.')[0];
        if (hostRef && payload.ref !== hostRef) {
          warning = `Kunci berasal dari proyek "${payload.ref}", berbeda dengan Project URL "${hostRef}".`;
        }
      } catch {
        // Ignore URL parse error
      }
    }
    return {
      status: warning ? 'warn' : 'ok',
      label: `Legacy JWT (${roleText}${refText}, ${len} kar)`,
      warning,
    };
  }
  return {
    status: 'warn',
    label: `Format tidak dikenali (${len} kar)`,
    warning: 'Nilai kunci bukan format Supabase (sb_secret_..., sb_publishable_..., atau JWT eyJ...).',
  };
}

export function inspectSupabaseKeyCompatibility(key: string, safeOrigin: string): string | null {
  if (!key) return null;
  if (key.startsWith('sb_secret_') || key.startsWith('sb_publishable_')) {
    return null;
  }
  const payload = parseJwtPayloadUnsafe(key);
  if (payload) {
    try {
      const hostRef = new URL(safeOrigin).hostname.split('.')[0];
      if (payload.ref && hostRef && payload.ref !== hostRef) {
        return `Kunci API berasal dari proyek "${payload.ref}", sedangkan Project URL mengarah ke "${hostRef}". Pastikan URL dan kunci API berasal dari proyek Supabase yang sama.`;
      }
    } catch {
      // Ignore
    }
    return null;
  }
  return 'Format kunci API di Secrets tidak valid. Gunakan Secret key (sb_secret_...) atau legacy service_role/anon JWT (eyJ...) tanpa tanda kutip.';
}

export function checkServiceKeyRole(serviceKey: string): string | null {
  if (!serviceKey) return null;
  if (serviceKey.startsWith('sb_publishable_')) {
    return 'Variabel SUPABASE_SERVICE_ROLE_KEY berisi Publishable Key (sb_publishable_...), bukan Secret Key (sb_secret_...).';
  }
  const payload = parseJwtPayloadUnsafe(serviceKey);
  if (payload?.role === 'anon') {
    return 'Variabel SUPABASE_SERVICE_ROLE_KEY berisi kunci "anon", bukan "service_role".';
  }
  return null;
}

export function validateSupabaseProjectUrl(rawUrl: string): string | null {
  const trimmed = normalizeSecretValue(rawUrl);
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Supabase tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Supabase wajib menggunakan protokol HTTPS.');
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new Error('URL Supabase tidak boleh mengandung kredensial atau port khusus.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.includes(':')
  ) {
    throw new Error('Host jaringan privat atau lokal tidak diizinkan.');
  }
  if (!/^[a-z0-9-]+\.supabase\.(co|in)$/i.test(host)) {
    throw new Error('Host harus berupa domain resmi proyek Supabase (*.supabase.co atau *.supabase.in).');
  }
  return parsed.origin;
}

export function createServerSupabaseClient(safeOrigin: string, apiKey: string): SupabaseClient {
  return createClient(safeOrigin, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function getLocalSupabaseSettings() {
  return db
    .prepare(
      'SELECT project_url, storage_bucket, sync_enabled, last_sync_at, last_sync_status FROM supabase_settings WHERE id = 1'
    )
    .get() as
    | {
        project_url: string;
        storage_bucket: string;
        sync_enabled: number;
        last_sync_at: string | null;
        last_sync_status: string | null;
      }
    | undefined;
}

export function getDirectSupabaseContext(): {
  active: boolean;
  client: SupabaseClient | null;
  safeOrigin: string | null;
  storageBucket: string;
} {
  const localRow = getLocalSupabaseSettings();
  const envUrl = normalizeSecretValue(process.env.SUPABASE_URL);
  const rawUrl = envUrl || localRow?.project_url || '';
  const serviceKey = normalizeSecretValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const storageBucket = localRow?.storage_bucket || 'cbt-assets';

  let safeOrigin: string | null = null;
  try {
    safeOrigin = validateSupabaseProjectUrl(rawUrl);
  } catch {
    safeOrigin = null;
  }

  if (!safeOrigin || !serviceKey || checkServiceKeyRole(serviceKey) || inspectSupabaseKeyCompatibility(serviceKey, safeOrigin)) {
    return { active: false, client: null, safeOrigin, storageBucket };
  }

  return {
    active: true,
    client: createServerSupabaseClient(safeOrigin, serviceKey),
    safeOrigin,
    storageBucket,
  };
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = `${err.code || ''} ${err.message || ''}`;
  return /42P01|PGRST205|Could not find the table|relation .* does not exist/i.test(msg);
}

function isMissingOptionCountColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = `${err.code || ''} ${err.message || ''}`;
  return /option_count|PGRST204|column/i.test(msg);
}

function normalizeClientIpForInet(rawIp: string | undefined): string | null {
  if (!rawIp) return null;
  const candidate = rawIp.split(',')[0]?.trim().replace(/^::ffff:/, '') || '';
  return net.isIP(candidate) !== 0 ? candidate : null;
}

function parseJsonArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function fetchAllRows<T = Record<string, unknown>>(
  client: SupabaseClient,
  table: string,
  configure?: (q: any) => any
): Promise<T[]> {
  const pageSize = 1000;
  let from = 0;
  const out: T[] = [];

  while (true) {
    let query = client.from(table).select('*');
    if (configure) {
      query = configure(query);
    }
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) {
      throw new Error(`Supabase (${table}): ${error.message}`);
    }
    const batch = Array.isArray(data) ? (data as T[]) : [];
    out.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return out;
}

export class StoreHttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function sanitizeQuestionForStudent(q: QuestionRow, displayIndex: number) {
  const optCount = inferQuestionOptionCount(q);
  return {
    id: q.id,
    displayNumber: displayIndex + 1,
    questionNumber: q.question_number,
    questionText: q.question_text,
    imageUrl: q.image_url,
    optionCount: optCount,
    optionA: q.option_a,
    optionB: q.option_b,
    optionC: q.option_c,
    optionD: optCount >= 4 ? q.option_d : '',
    optionE: optCount === 5 ? q.option_e : '',
    optionAImage: q.option_a_image,
    optionBImage: q.option_b_image,
    optionCImage: q.option_c_image,
    optionDImage: optCount >= 4 ? q.option_d_image : null,
    optionEImage: optCount === 5 ? q.option_e_image : null,
    scoreWeight: q.score_weight,
  };
}

function mapSupabaseQuestion(r: Record<string, unknown>): QuestionRow {
  return {
    id: String(r.id),
    exam_id: String(r.exam_id),
    question_number: Number(r.question_number || 1),
    question_text: String(r.question_text || ''),
    image_url: r.image_url ? String(r.image_url) : null,
    option_a: String(r.option_a || ''),
    option_b: String(r.option_b || ''),
    option_c: String(r.option_c || ''),
    option_d: String(r.option_d || ''),
    option_e: String(r.option_e || ''),
    option_a_image: r.option_a_image ? String(r.option_a_image) : null,
    option_b_image: r.option_b_image ? String(r.option_b_image) : null,
    option_c_image: r.option_c_image ? String(r.option_c_image) : null,
    option_d_image: r.option_d_image ? String(r.option_d_image) : null,
    option_e_image: r.option_e_image ? String(r.option_e_image) : null,
    correct_answer: (String(r.correct_answer || 'A').toUpperCase() as OptionKey),
    score_weight: Number(r.score_weight || 1),
  };
}

// ================================
// INSTITUTION & ADMIN PIN
// ================================
async function ensureSupabaseInstitutionRow(client: SupabaseClient) {
  const { data, error } = await client
    .from('institution_settings')
    .select('id, school_name, logo_url, academic_year, exam_event_name, admin_pin_hash')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal membaca profil sekolah dari Supabase: ${error.message}`);
  }
  if (data) return data;

  const { data: inserted, error: insertErr } = await client
    .from('institution_settings')
    .upsert(DEFAULT_INSTITUTION_ROW, { onConflict: 'id' })
    .select('id, school_name, logo_url, academic_year, exam_event_name, admin_pin_hash')
    .single();

  if (insertErr) {
    throw new Error(`Gagal inisialisasi profil sekolah di Supabase: ${insertErr.message}`);
  }
  return inserted;
}

export async function getInstitution(): Promise<InstitutionData> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    try {
      const row = await ensureSupabaseInstitutionRow(ctx.client);
      return {
        schoolName: String(row.school_name),
        logoUrl: row.logo_url ? String(row.logo_url) : null,
        academicYear: String(row.academic_year),
        examEventName: String(row.exam_event_name),
      };
    } catch {
      // Fallback safely if Supabase tables aren't created yet
    }
  }

  const inst = db
    .prepare('SELECT school_name, logo_url, academic_year, exam_event_name FROM institution_settings WHERE id = 1')
    .get() as
    | { school_name: string; logo_url: string | null; academic_year: string; exam_event_name: string }
    | undefined;
  return {
    schoolName: inst?.school_name || DEFAULT_INSTITUTION_ROW.school_name,
    logoUrl: inst ? inst.logo_url : DEFAULT_INSTITUTION_ROW.logo_url,
    academicYear: inst?.academic_year || DEFAULT_INSTITUTION_ROW.academic_year,
    examEventName: inst?.exam_event_name || DEFAULT_INSTITUTION_ROW.exam_event_name,
  };
}

export async function updateInstitution(data: InstitutionData): Promise<InstitutionData> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    await ensureSupabaseInstitutionRow(ctx.client);
    const { error } = await ctx.client
      .from('institution_settings')
      .update({
        school_name: data.schoolName,
        logo_url: data.logoUrl,
        academic_year: data.academicYear,
        exam_event_name: data.examEventName,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    if (error) {
      throw new StoreHttpError(502, `Gagal menyimpan profil sekolah ke Supabase: ${error.message}`);
    }
    return data;
  }

  db.prepare(`
    UPDATE institution_settings
    SET school_name = ?, logo_url = ?, academic_year = ?, exam_event_name = ?
    WHERE id = 1
  `).run(data.schoolName, data.logoUrl, data.academicYear, data.examEventName);
  return data;
}

export async function getAdminPinHash(): Promise<string | null> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    try {
      const row = await ensureSupabaseInstitutionRow(ctx.client);
      if (row.admin_pin_hash) return String(row.admin_pin_hash);
    } catch {
      // Fallback to SQLite if table not ready yet
    }
  }

  const inst = db
    .prepare('SELECT admin_pin_hash FROM institution_settings WHERE id = 1')
    .get() as { admin_pin_hash: string | null } | undefined;
  return inst?.admin_pin_hash || null;
}

export async function setAdminPinHash(nextHash: string): Promise<void> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    try {
      await ensureSupabaseInstitutionRow(ctx.client);
      const { error } = await ctx.client
        .from('institution_settings')
        .update({ admin_pin_hash: nextHash, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (!error) {
        // Also mirror to local sqlite for offline resilience within same container
        db.prepare('UPDATE institution_settings SET admin_pin_hash = ? WHERE id = 1').run(nextHash);
        return;
      }
    } catch {
      // Fallback if table doesn't exist yet
    }
  }

  db.prepare('UPDATE institution_settings SET admin_pin_hash = ? WHERE id = 1').run(nextHash);
}

// ================================
// DEVELOPER PROFILE
// ================================
export async function getDeveloperProfile(): Promise<DeveloperData> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    try {
      const { data, error } = await ctx.client
        .from('developer_profile')
        .select('full_name, role_title, institution, email, phone, website_url, bio, photo_url')
        .eq('id', 1)
        .maybeSingle();

      if (!error) {
        if (data) {
          return {
            fullName: String(data.full_name || DEFAULT_DEVELOPER_ROW.full_name),
            roleTitle: String(data.role_title || DEFAULT_DEVELOPER_ROW.role_title),
            institution: String(data.institution || ''),
            email: String(data.email || ''),
            phone: String(data.phone || ''),
            websiteUrl: String(data.website_url || ''),
            bio: String(data.bio || ''),
            photoUrl: data.photo_url ? String(data.photo_url) : '/favicon.jpg',
          };
        }

        const { data: inserted } = await ctx.client
          .from('developer_profile')
          .upsert(DEFAULT_DEVELOPER_ROW, { onConflict: 'id' })
          .select('full_name, role_title, institution, email, phone, website_url, bio, photo_url')
          .maybeSingle();

        if (inserted) {
          return {
            fullName: String(inserted.full_name),
            roleTitle: String(inserted.role_title),
            institution: String(inserted.institution || ''),
            email: String(inserted.email || ''),
            phone: String(inserted.phone || ''),
            websiteUrl: String(inserted.website_url || ''),
            bio: String(inserted.bio || ''),
            photoUrl: inserted.photo_url ? String(inserted.photo_url) : '/favicon.jpg',
          };
        }
      }
    } catch {
      // Fallback to SQLite
    }
  }

  const dev = db
    .prepare(
      'SELECT full_name, role_title, institution, email, phone, website_url, bio, photo_url FROM developer_profile WHERE id = 1'
    )
    .get() as
    | {
        full_name: string;
        role_title: string;
        institution: string;
        email: string;
        phone: string;
        website_url: string;
        bio: string;
        photo_url: string | null;
      }
    | undefined;

  return {
    fullName: dev?.full_name || DEFAULT_DEVELOPER_ROW.full_name,
    roleTitle: dev?.role_title || DEFAULT_DEVELOPER_ROW.role_title,
    institution: dev?.institution || '',
    email: dev?.email || '',
    phone: dev?.phone || '',
    websiteUrl: dev?.website_url || '',
    bio: dev?.bio || '',
    photoUrl: dev?.photo_url || '/favicon.jpg',
  };
}

export async function updateDeveloperProfile(data: DeveloperData): Promise<DeveloperData> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { error } = await ctx.client.from('developer_profile').upsert(
      {
        id: 1,
        full_name: data.fullName,
        role_title: data.roleTitle,
        institution: data.institution,
        email: data.email,
        phone: data.phone,
        website_url: data.websiteUrl,
        bio: data.bio,
        photo_url: data.photoUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (isMissingTableError(error)) {
        throw new StoreHttpError(
          400,
          'Tabel developer_profile belum ada di Supabase. Jalankan ulang skrip SQL terbaru dari menu Cetak Biru PRD & SQL.'
        );
      }
      throw new StoreHttpError(502, `Gagal menyimpan profil pengembang ke Supabase: ${error.message}`);
    }
    return data;
  }

  db.prepare(`
    INSERT INTO developer_profile (
      id, full_name, role_title, institution, email, phone, website_url, bio, photo_url
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      full_name = excluded.full_name,
      role_title = excluded.role_title,
      institution = excluded.institution,
      email = excluded.email,
      phone = excluded.phone,
      website_url = excluded.website_url,
      bio = excluded.bio,
      photo_url = excluded.photo_url
  `).run(
    data.fullName,
    data.roleTitle,
    data.institution,
    data.email,
    data.phone,
    data.websiteUrl,
    data.bio,
    data.photoUrl
  );

  return data;
}

// ================================
// PUBLIC EXAMS & STUDENT PORTAL
// ================================
export async function getPublicExams() {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    try {
      const [exams, questions] = await Promise.all([
        fetchAllRows(ctx.client, 'exams', (q) => q.eq('is_active', true).order('created_at', { ascending: false })),
        fetchAllRows<{ exam_id: string }>(ctx.client, 'questions'),
      ]);

      const countMap = new Map<string, number>();
      for (const q of questions) {
        const eid = String(q.exam_id);
        countMap.set(eid, (countMap.get(eid) || 0) + 1);
      }

      return exams.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        subjectName: String(r.subject_name),
        durationMinutes: Number(r.duration_minutes),
        passingGrade: Number(r.passing_grade),
        randomizeQuestions: Boolean(r.randomize_questions),
        optionCount: normalizeOptionCount(r.option_count),
        questionCount: countMap.get(String(r.id)) || 0,
      }));
    } catch {
      // Fallback to SQLite if tables don't exist yet
    }
  }

  const rows = db
    .prepare(`
      SELECT e.id, e.title, e.subject_name, e.duration_minutes, e.passing_grade, e.randomize_questions, e.option_count,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) as question_count
      FROM exams e
      WHERE e.is_active = 1
      ORDER BY e.created_at DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    subjectName: String(r.subject_name),
    durationMinutes: Number(r.duration_minutes),
    passingGrade: Number(r.passing_grade),
    randomizeQuestions: Boolean(r.randomize_questions),
    optionCount: normalizeOptionCount(r.option_count),
    questionCount: Number(r.question_count),
  }));
}

async function findActiveParticipantByExamNumber(
  examNumber: string
): Promise<{ id: string; exam_number: string; full_name: string; class_name: string } | null> {
  const clean = examNumber.trim();
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const escaped = clean.replace(/[%_\\]/g, '\\$&');
    const { data, error } = await ctx.client
      .from('participants')
      .select('id, exam_number, full_name, class_name, is_active')
      .eq('is_active', true)
      .ilike('exam_number', `%${escaped}%`)
      .limit(20);

    if (error) {
      throw new StoreHttpError(502, `Gagal memeriksa peserta di Supabase: ${error.message}`);
    }
    const matched = (data || []).find(
      (p) => String(p.exam_number || '').trim().toLowerCase() === clean.toLowerCase()
    );
    if (!matched) return null;
    return {
      id: String(matched.id),
      exam_number: String(matched.exam_number),
      full_name: String(matched.full_name),
      class_name: String(matched.class_name),
    };
  }

  const row = db
    .prepare('SELECT id, exam_number, full_name, class_name FROM participants WHERE LOWER(TRIM(exam_number)) = LOWER(?) AND is_active = 1')
    .get(clean) as { id: string; exam_number: string; full_name: string; class_name: string } | undefined;
  return row || null;
}

export async function lookupParticipantForLogin(examNumber: string) {
  const participant = await findActiveParticipantByExamNumber(examNumber);
  if (!participant) {
    return { found: false as const, message: 'Peserta belum terdaftar!' };
  }
  return {
    found: true as const,
    fullName: participant.full_name,
    className: participant.class_name,
  };
}

export async function verifyStudentSessionToken(sessionId: string, token: string): Promise<boolean> {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { data, error } = await ctx.client
      .from('exam_sessions')
      .select('id, session_token')
      .eq('id', sessionId)
      .maybeSingle();

    if (error || !data) return false;
    return String(data.session_token) === token;
  }

  const sessionRow = db
    .prepare('SELECT id, session_token FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { id: string; session_token: string } | undefined;
  return Boolean(sessionRow && sessionRow.session_token === token);
}

export async function buildResultPayloadForExistingSession(examId: string, participantId: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const [{ data: resultRow }, { data: examRow }, { data: partRow }, inst] = await Promise.all([
      ctx.client
        .from('exam_results')
        .select('*')
        .eq('exam_id', examId)
        .eq('participant_id', participantId)
        .maybeSingle(),
      ctx.client
        .from('exams')
        .select('title, subject_name, passing_grade')
        .eq('id', examId)
        .maybeSingle(),
      ctx.client
        .from('participants')
        .select('exam_number, full_name, class_name')
        .eq('id', participantId)
        .maybeSingle(),
      getInstitution(),
    ]);

    if (!resultRow || !examRow || !partRow) return null;

    return {
      totalQuestions:
        Number(resultRow.total_correct) + Number(resultRow.total_wrong) + Number(resultRow.total_empty),
      totalCorrect: Number(resultRow.total_correct),
      totalWrong: Number(resultRow.total_wrong),
      totalEmpty: Number(resultRow.total_empty),
      finalScore: Number(resultRow.final_score),
      passingGrade: Number(examRow.passing_grade),
      passingStatus: String(resultRow.passing_status),
      completionStatus: String(resultRow.completion_status),
      completedAt: String(resultRow.completed_at),
      examTitle: String(examRow.title),
      subjectName: String(examRow.subject_name),
      participant: {
        examNumber: String(partRow.exam_number),
        fullName: String(partRow.full_name),
        className: String(partRow.class_name),
      },
      institution: inst,
    };
  }

  const row = db
    .prepare(`
      SELECT r.*, e.title as exam_title, e.subject_name, e.passing_grade,
             p.exam_number, p.full_name, p.class_name
      FROM exam_results r
      JOIN exams e ON e.id = r.exam_id
      JOIN participants p ON p.id = r.participant_id
      WHERE r.exam_id = ? AND r.participant_id = ?
    `)
    .get(examId, participantId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const inst = await getInstitution();
  return {
    totalQuestions: Number(row.total_correct) + Number(row.total_wrong) + Number(row.total_empty),
    totalCorrect: Number(row.total_correct),
    totalWrong: Number(row.total_wrong),
    totalEmpty: Number(row.total_empty),
    finalScore: Number(row.final_score),
    passingGrade: Number(row.passing_grade),
    passingStatus: String(row.passing_status),
    completionStatus: String(row.completion_status),
    completedAt: String(row.completed_at),
    examTitle: String(row.exam_title),
    subjectName: String(row.subject_name),
    participant: {
      examNumber: String(row.exam_number),
      fullName: String(row.full_name),
      className: String(row.class_name),
    },
    institution: inst,
  };
}

export async function finalizeExamSession(
  sessionId: string,
  finalStatus: 'completed' | 'locked_cheating',
  completionLabel: string
) {
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const { data: session, error: sessErr } = await ctx.client
      .from('exam_sessions')
      .select('id, exam_id, participant_id, status')
      .eq('id', sessionId)
      .maybeSingle();

    if (sessErr || !session) return null;

    if (session.status !== 'in_progress') {
      const existing = await buildResultPayloadForExistingSession(
        String(session.exam_id),
        String(session.participant_id)
      );
      if (existing) return existing;
    }

    const [{ data: exam }, { data: participant }, questionRowsRaw, answerRowsRaw] = await Promise.all([
      ctx.client
        .from('exams')
        .select('id, title, subject_name, passing_grade')
        .eq('id', session.exam_id)
        .single(),
      ctx.client
        .from('participants')
        .select('id, exam_number, full_name, class_name')
        .eq('id', session.participant_id)
        .single(),
      fetchAllRows(ctx.client, 'questions', (q) => q.eq('exam_id', session.exam_id)),
      fetchAllRows(ctx.client, 'student_answers', (q) => q.eq('session_id', sessionId)),
    ]);

    if (!exam || !participant) {
      throw new StoreHttpError(404, 'Data ujian atau peserta untuk sesi ini tidak ditemukan.');
    }

    const questionRows = questionRowsRaw.map(mapSupabaseQuestion);
    const answerMap = new Map<string, string | null>();
    for (const a of answerRowsRaw) {
      answerMap.set(String(a.question_id), a.selected_option ? String(a.selected_option) : null);
    }

    let totalCorrect = 0;
    let totalWrong = 0;
    let totalEmpty = 0;
    let earnedWeight = 0;
    let totalWeight = 0;

    for (const q of questionRows) {
      const weight = Number(q.score_weight) > 0 ? Number(q.score_weight) : 1;
      totalWeight += weight;
      const chosen = answerMap.get(q.id) ?? null;
      if (!chosen) {
        totalEmpty += 1;
      } else if (chosen === q.correct_answer) {
        totalCorrect += 1;
        earnedWeight += weight;
      } else {
        totalWrong += 1;
      }
    }

    const finalScore =
      totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 1000) / 10 : 0;
    const passingStatus = finalScore >= Number(exam.passing_grade) ? 'Lulus' : 'Belum Tuntas';
    const completedAt = new Date().toISOString();

    await ctx.client
      .from('exam_sessions')
      .update({ status: finalStatus, end_time: completedAt })
      .eq('id', sessionId);

    const { error: resErr } = await ctx.client.from('exam_results').upsert(
      {
        id: crypto.randomUUID(),
        exam_id: session.exam_id,
        participant_id: session.participant_id,
        session_id: sessionId,
        total_correct: totalCorrect,
        total_wrong: totalWrong,
        total_empty: totalEmpty,
        final_score: finalScore,
        passing_status: passingStatus,
        completion_status: completionLabel,
        completed_at: completedAt,
      },
      { onConflict: 'exam_id,participant_id' }
    );
    if (resErr) {
      throw new StoreHttpError(502, `Gagal menyimpan hasil ujian ke Supabase: ${resErr.message}`);
    }

    const inst = await getInstitution();
    return {
      totalQuestions: questionRows.length,
      totalCorrect,
      totalWrong,
      totalEmpty,
      finalScore,
      passingGrade: Number(exam.passing_grade),
      passingStatus,
      completionStatus: completionLabel,
      completedAt,
      examTitle: String(exam.title),
      subjectName: String(exam.subject_name),
      participant: {
        examNumber: String(participant.exam_number),
        fullName: String(participant.full_name),
        className: String(participant.class_name),
      },
      institution: inst,
    };
  }

  // SQLite fallback
  const session = db
    .prepare('SELECT id, exam_id, participant_id, status FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { id: string; exam_id: string; participant_id: string; status: string } | undefined;
  if (!session) return null;

  if (session.status !== 'in_progress') {
    const existing = await buildResultPayloadForExistingSession(session.exam_id, session.participant_id);
    if (existing) return existing;
  }

  const exam = db
    .prepare('SELECT id, title, subject_name, passing_grade FROM exams WHERE id = ?')
    .get(session.exam_id) as { id: string; title: string; subject_name: string; passing_grade: number };
  const participant = db
    .prepare('SELECT id, exam_number, full_name, class_name FROM participants WHERE id = ?')
    .get(session.participant_id) as { id: string; exam_number: string; full_name: string; class_name: string };

  const questionRows = db
    .prepare('SELECT id, correct_answer, score_weight FROM questions WHERE exam_id = ?')
    .all(session.exam_id) as Array<{ id: string; correct_answer: string; score_weight: number }>;
  const answerRows = db
    .prepare('SELECT question_id, selected_option FROM student_answers WHERE session_id = ?')
    .all(sessionId) as Array<{ question_id: string; selected_option: string | null }>;

  const answerMap = new Map<string, string | null>();
  for (const a of answerRows) answerMap.set(a.question_id, a.selected_option);

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalEmpty = 0;
  let earnedWeight = 0;
  let totalWeight = 0;

  for (const q of questionRows) {
    const weight = Number(q.score_weight) > 0 ? Number(q.score_weight) : 1;
    totalWeight += weight;
    const chosen = answerMap.get(q.id) ?? null;
    if (!chosen) totalEmpty += 1;
    else if (chosen === q.correct_answer) {
      totalCorrect += 1;
      earnedWeight += weight;
    } else {
      totalWrong += 1;
    }
  }

  const finalScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 1000) / 10 : 0;
  const passingStatus = finalScore >= exam.passing_grade ? 'Lulus' : 'Belum Tuntas';
  const completedAt = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE exam_sessions SET status = ?, end_time = ? WHERE id = ?').run(
      finalStatus,
      completedAt,
      sessionId
    );

    db.prepare(`
      INSERT INTO exam_results (
        id, exam_id, participant_id, session_id, total_correct, total_wrong, total_empty,
        final_score, passing_status, completion_status, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(exam_id, participant_id) DO UPDATE SET
        session_id = excluded.session_id,
        total_correct = excluded.total_correct,
        total_wrong = excluded.total_wrong,
        total_empty = excluded.total_empty,
        final_score = excluded.final_score,
        passing_status = excluded.passing_status,
        completion_status = excluded.completion_status,
        completed_at = excluded.completed_at
    `).run(
      crypto.randomUUID(),
      session.exam_id,
      session.participant_id,
      sessionId,
      totalCorrect,
      totalWrong,
      totalEmpty,
      finalScore,
      passingStatus,
      completionLabel,
      completedAt
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const inst = await getInstitution();
  return {
    totalQuestions: questionRows.length,
    totalCorrect,
    totalWrong,
    totalEmpty,
    finalScore,
    passingGrade: exam.passing_grade,
    passingStatus,
    completionStatus: completionLabel,
    completedAt,
    examTitle: exam.title,
    subjectName: exam.subject_name,
    participant: {
      examNumber: participant.exam_number,
      fullName: participant.full_name,
      className: participant.class_name,
    },
    institution: inst,
  };
}

export async function loginStudentAndStartOrResumeSession(params: {
  examNumber: string;
  fullName: string;
  examId: string;
  clientIp: string;
  signStudentToken: (sessionId: string, ttlSeconds: number) => string;
}) {
  const participant = await findActiveParticipantByExamNumber(params.examNumber);
  if (!participant) {
    throw new StoreHttpError(404, 'Peserta belum terdaftar!', 'PARTICIPANT_NOT_FOUND');
  }

  if (participant.full_name.trim().toLowerCase() !== params.fullName.trim().toLowerCase()) {
    throw new StoreHttpError(
      403,
      'Nama peserta tidak sesuai dengan Nomor Peserta yang terdaftar. Periksa kembali ejaan nama Anda.',
      'NAME_MISMATCH'
    );
  }

  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const { data: exam, error: examErr } = await ctx.client
      .from('exams')
      .select('*')
      .eq('id', params.examId)
      .eq('is_active', true)
      .maybeSingle();

    if (examErr) {
      throw new StoreHttpError(502, `Gagal memuat ujian dari Supabase: ${examErr.message}`);
    }
    if (!exam) {
      throw new StoreHttpError(404, 'Ujian tidak ditemukan atau sedang tidak aktif.', 'EXAM_INACTIVE');
    }

    const qRowsRaw = await fetchAllRows(ctx.client, 'questions', (q) =>
      q.eq('exam_id', exam.id).order('question_number', { ascending: true })
    );
    const allQuestions = qRowsRaw.map(mapSupabaseQuestion);

    if (allQuestions.length === 0) {
      throw new StoreHttpError(400, 'Ujian ini belum memiliki soal. Hubungi Proktor/Admin.', 'NO_QUESTIONS');
    }

    const { data: existingSession, error: sessErr } = await ctx.client
      .from('exam_sessions')
      .select('*')
      .eq('exam_id', exam.id)
      .eq('participant_id', participant.id)
      .maybeSingle();

    if (sessErr) {
      throw new StoreHttpError(502, `Gagal memeriksa sesi ujian di Supabase: ${sessErr.message}`);
    }

    if (existingSession) {
      if (existingSession.status === 'completed') {
        throw new StoreHttpError(
          409,
          'Anda sudah menyelesaikan ujian ini. Hubungi Proktor/Admin untuk reset akses',
          'ALREADY_COMPLETED'
        );
      }
      if (existingSession.status === 'locked_cheating') {
        throw new StoreHttpError(
          403,
          'Sesi ujian Anda terkunci karena pelanggaran batas toleransi. Hubungi Proktor/Admin untuk reset akses',
          'SESSION_LOCKED'
        );
      }

      const expiresMs = Date.parse(String(existingSession.expires_at));
      if (Date.now() >= expiresMs) {
        await finalizeExamSession(String(existingSession.id), 'completed', 'Selesai (Waktu Habis)');
        throw new StoreHttpError(
          409,
          'Anda sudah menyelesaikan ujian ini. Hubungi Proktor/Admin untuk reset akses',
          'ALREADY_COMPLETED'
        );
      }

      const ttl = Math.max(300, Math.ceil((expiresMs - Date.now()) / 1000) + 600);
      const token = params.signStudentToken(String(existingSession.id), ttl);
      await ctx.client
        .from('exam_sessions')
        .update({
          session_token: token,
          ip_address: normalizeClientIpForInet(params.clientIp),
        })
        .eq('id', existingSession.id);

      const orderIds = parseJsonArray<string>(existingSession.question_order_json);
      const qMap = new Map(allQuestions.map((q) => [q.id, q]));
      const orderedQuestions = orderIds
        .map((id) => qMap.get(id))
        .filter((q): q is QuestionRow => Boolean(q))
        .map((q, idx) => sanitizeQuestionForStudent(q, idx));

      const savedAnswers = await fetchAllRows(ctx.client, 'student_answers', (q) =>
        q.eq('session_id', existingSession.id)
      );

      return {
        sessionToken: token,
        session: {
          id: String(existingSession.id),
          examId: String(exam.id),
          examTitle: String(exam.title),
          subjectName: String(exam.subject_name),
          durationMinutes: Number(exam.duration_minutes),
          passingGrade: Number(exam.passing_grade),
          startTime: String(existingSession.start_time),
          expiresAt: String(existingSession.expires_at),
          violationsCount: Number(existingSession.violations_count || 0),
          resumed: true,
        },
        participant: {
          id: participant.id,
          examNumber: participant.exam_number,
          fullName: participant.full_name,
          className: participant.class_name,
        },
        questions: orderedQuestions,
        answers: savedAnswers.map((a) => ({
          questionId: String(a.question_id),
          selectedOption: a.selected_option ? String(a.selected_option) : null,
          isDoubtful: Boolean(a.is_doubtful),
        })),
        serverTimeMs: Date.now(),
      };
    }

    // Create new session in Supabase
    const sessionId = crypto.randomUUID();
    const startMs = Date.now();
    const startIso = new Date(startMs).toISOString();
    const expiresMs = startMs + Number(exam.duration_minutes) * 60 * 1000;
    const expiresIso = new Date(expiresMs).toISOString();

    const orderedRows = exam.randomize_questions ? shuffleArray(allQuestions) : allQuestions;
    const orderIds = orderedRows.map((q) => q.id);
    const token = params.signStudentToken(sessionId, Number(exam.duration_minutes) * 60 + 900);

    const { error: insertErr } = await ctx.client.from('exam_sessions').insert({
      id: sessionId,
      exam_id: exam.id,
      participant_id: participant.id,
      session_token: token,
      question_order_json: orderIds,
      start_time: startIso,
      expires_at: expiresIso,
      status: 'in_progress',
      violations_count: 0,
      violation_logs_json: [],
      ip_address: normalizeClientIpForInet(params.clientIp),
    });

    if (insertErr) {
      throw new StoreHttpError(502, `Gagal memulai sesi ujian di Supabase: ${insertErr.message}`);
    }

    return {
      sessionToken: token,
      session: {
        id: sessionId,
        examId: String(exam.id),
        examTitle: String(exam.title),
        subjectName: String(exam.subject_name),
        durationMinutes: Number(exam.duration_minutes),
        passingGrade: Number(exam.passing_grade),
        startTime: startIso,
        expiresAt: expiresIso,
        violationsCount: 0,
        resumed: false,
      },
      participant: {
        id: participant.id,
        examNumber: participant.exam_number,
        fullName: participant.full_name,
        className: participant.class_name,
      },
      questions: orderedRows.map((q, idx) => sanitizeQuestionForStudent(q, idx)),
      answers: [],
      serverTimeMs: Date.now(),
    };
  }

  // SQLite fallback
  const exam = db
    .prepare('SELECT * FROM exams WHERE id = ? AND is_active = 1')
    .get(params.examId) as
    | {
        id: string;
        title: string;
        subject_name: string;
        duration_minutes: number;
        passing_grade: number;
        randomize_questions: number;
      }
    | undefined;

  if (!exam) {
    throw new StoreHttpError(404, 'Ujian tidak ditemukan atau sedang tidak aktif.', 'EXAM_INACTIVE');
  }

  const allQuestions = db
    .prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY question_number ASC')
    .all(exam.id) as unknown as QuestionRow[];

  if (allQuestions.length === 0) {
    throw new StoreHttpError(400, 'Ujian ini belum memiliki soal. Hubungi Proktor/Admin.', 'NO_QUESTIONS');
  }

  const existingSession = db
    .prepare('SELECT * FROM exam_sessions WHERE exam_id = ? AND participant_id = ?')
    .get(exam.id, participant.id) as
    | {
        id: string;
        question_order_json: string;
        start_time: string;
        expires_at: string;
        status: 'in_progress' | 'completed' | 'locked_cheating';
        violations_count: number;
      }
    | undefined;

  if (existingSession) {
    if (existingSession.status === 'completed') {
      throw new StoreHttpError(
        409,
        'Anda sudah menyelesaikan ujian ini. Hubungi Proktor/Admin untuk reset akses',
        'ALREADY_COMPLETED'
      );
    }
    if (existingSession.status === 'locked_cheating') {
      throw new StoreHttpError(
        403,
        'Sesi ujian Anda terkunci karena pelanggaran batas toleransi. Hubungi Proktor/Admin untuk reset akses',
        'SESSION_LOCKED'
      );
    }

    const expiresMs = Date.parse(existingSession.expires_at);
    if (Date.now() >= expiresMs) {
      await finalizeExamSession(existingSession.id, 'completed', 'Selesai (Waktu Habis)');
      throw new StoreHttpError(
        409,
        'Anda sudah menyelesaikan ujian ini. Hubungi Proktor/Admin untuk reset akses',
        'ALREADY_COMPLETED'
      );
    }

    const ttl = Math.max(300, Math.ceil((expiresMs - Date.now()) / 1000) + 600);
    const token = params.signStudentToken(existingSession.id, ttl);
    db.prepare('UPDATE exam_sessions SET session_token = ?, ip_address = ? WHERE id = ?').run(
      token,
      params.clientIp,
      existingSession.id
    );

    const orderIds = JSON.parse(existingSession.question_order_json) as string[];
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const orderedQuestions = orderIds
      .map((id) => qMap.get(id))
      .filter((q): q is QuestionRow => Boolean(q))
      .map((q, idx) => sanitizeQuestionForStudent(q, idx));

    const savedAnswers = db
      .prepare('SELECT question_id, selected_option, is_doubtful FROM student_answers WHERE session_id = ?')
      .all(existingSession.id) as Array<{
      question_id: string;
      selected_option: string | null;
      is_doubtful: number;
    }>;

    return {
      sessionToken: token,
      session: {
        id: existingSession.id,
        examId: exam.id,
        examTitle: exam.title,
        subjectName: exam.subject_name,
        durationMinutes: exam.duration_minutes,
        passingGrade: exam.passing_grade,
        startTime: existingSession.start_time,
        expiresAt: existingSession.expires_at,
        violationsCount: existingSession.violations_count,
        resumed: true,
      },
      participant: {
        id: participant.id,
        examNumber: participant.exam_number,
        fullName: participant.full_name,
        className: participant.class_name,
      },
      questions: orderedQuestions,
      answers: savedAnswers.map((a) => ({
        questionId: a.question_id,
        selectedOption: a.selected_option,
        isDoubtful: Boolean(a.is_doubtful),
      })),
      serverTimeMs: Date.now(),
    };
  }

  const sessionId = crypto.randomUUID();
  const startMs = Date.now();
  const startIso = new Date(startMs).toISOString();
  const expiresMs = startMs + exam.duration_minutes * 60 * 1000;
  const expiresIso = new Date(expiresMs).toISOString();

  const orderedRows = exam.randomize_questions ? shuffleArray(allQuestions) : allQuestions;
  const orderIds = orderedRows.map((q) => q.id);
  const token = params.signStudentToken(sessionId, exam.duration_minutes * 60 + 900);

  db.prepare(`
    INSERT INTO exam_sessions (
      id, exam_id, participant_id, session_token, question_order_json,
      start_time, expires_at, status, violations_count, violation_logs_json, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress', 0, '[]', ?)
  `).run(
    sessionId,
    exam.id,
    participant.id,
    token,
    JSON.stringify(orderIds),
    startIso,
    expiresIso,
    params.clientIp
  );

  return {
    sessionToken: token,
    session: {
      id: sessionId,
      examId: exam.id,
      examTitle: exam.title,
      subjectName: exam.subject_name,
      durationMinutes: exam.duration_minutes,
      passingGrade: exam.passing_grade,
      startTime: startIso,
      expiresAt: expiresIso,
      violationsCount: 0,
      resumed: false,
    },
    participant: {
      id: participant.id,
      examNumber: participant.exam_number,
      fullName: participant.full_name,
      className: participant.class_name,
    },
    questions: orderedRows.map((q, idx) => sanitizeQuestionForStudent(q, idx)),
    answers: [],
    serverTimeMs: Date.now(),
  };
}

export async function syncStudentAnswers(
  sessionId: string,
  answers: Array<{ questionId: string; selectedOption: OptionKey | null; isDoubtful: boolean }>
) {
  const ctx = getDirectSupabaseContext();
  const nowIso = new Date().toISOString();

  if (ctx.active && ctx.client) {
    const { data: session, error: sessErr } = await ctx.client
      .from('exam_sessions')
      .select('id, exam_id, status, expires_at')
      .eq('id', sessionId)
      .maybeSingle();

    if (sessErr || !session) {
      throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
    }
    if (session.status !== 'in_progress') {
      throw new StoreHttpError(
        409,
        'Sesi ujian sudah ditutup.',
        session.status === 'locked_cheating' ? 'SESSION_LOCKED' : 'ALREADY_COMPLETED'
      );
    }

    const qRows = await fetchAllRows(ctx.client, 'questions', (q) => q.eq('exam_id', session.exam_id));
    const questionAllowedMap = new Map<string, Set<string>>(
      qRows.map((q) => [String(q.id), new Set(getAllowedOptionKeys(inferQuestionOptionCount(q)))])
    );

    const upsertRows = answers
      .filter((item) => questionAllowedMap.has(item.questionId))
      .map((item) => {
        const allowedOptions = questionAllowedMap.get(item.questionId)!;
        const safeOption =
          item.selectedOption && allowedOptions.has(item.selectedOption) ? item.selectedOption : null;
        return {
          id: crypto.randomUUID(),
          session_id: sessionId,
          question_id: item.questionId,
          selected_option: safeOption,
          is_doubtful: Boolean(item.isDoubtful),
          updated_at: nowIso,
        };
      });

    if (upsertRows.length > 0) {
      const { error: upErr } = await ctx.client
        .from('student_answers')
        .upsert(upsertRows, { onConflict: 'session_id,question_id' });
      if (upErr) {
        throw new StoreHttpError(502, `Gagal menyimpan jawaban ke Supabase: ${upErr.message}`);
      }
    }

    return {
      syncedAt: Date.now(),
      serverTimeMs: Date.now(),
      remainingSeconds: Math.max(0, Math.floor((Date.parse(String(session.expires_at)) - Date.now()) / 1000)),
    };
  }

  const session = db
    .prepare('SELECT id, exam_id, status, expires_at FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { id: string; exam_id: string; status: string; expires_at: string } | undefined;

  if (!session) {
    throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
  }
  if (session.status !== 'in_progress') {
    throw new StoreHttpError(
      409,
      'Sesi ujian sudah ditutup.',
      session.status === 'locked_cheating' ? 'SESSION_LOCKED' : 'ALREADY_COMPLETED'
    );
  }

  const examQuestionRows = db
    .prepare('SELECT id, option_d, option_d_image, option_e, option_e_image FROM questions WHERE exam_id = ?')
    .all(session.exam_id) as Array<{
    id: string;
    option_d: string;
    option_d_image: string | null;
    option_e: string;
    option_e_image: string | null;
  }>;
  const questionAllowedMap = new Map<string, Set<string>>(
    examQuestionRows.map((q) => [q.id, new Set(getAllowedOptionKeys(inferQuestionOptionCount(q)))])
  );

  const upsertStmt = db.prepare(`
    INSERT INTO student_answers (id, session_id, question_id, selected_option, is_doubtful, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id, question_id) DO UPDATE SET
      selected_option = excluded.selected_option,
      is_doubtful = excluded.is_doubtful,
      updated_at = excluded.updated_at
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const item of answers) {
      const allowedOptions = questionAllowedMap.get(item.questionId);
      if (!allowedOptions) continue;
      const safeOption =
        item.selectedOption && allowedOptions.has(item.selectedOption) ? item.selectedOption : null;
      upsertStmt.run(
        crypto.randomUUID(),
        sessionId,
        item.questionId,
        safeOption,
        item.isDoubtful ? 1 : 0,
        nowIso
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    syncedAt: Date.now(),
    serverTimeMs: Date.now(),
    remainingSeconds: Math.max(0, Math.floor((Date.parse(session.expires_at) - Date.now()) / 1000)),
  };
}

export async function recordStudentViolation(
  sessionId: string,
  reason: string,
  durationSeconds?: number
) {
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const { data: session, error } = await ctx.client
      .from('exam_sessions')
      .select('id, exam_id, participant_id, status, violations_count, violation_logs_json')
      .eq('id', sessionId)
      .maybeSingle();

    if (error || !session) {
      throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
    }

    if (session.status !== 'in_progress') {
      const existingResult = await buildResultPayloadForExistingSession(
        String(session.exam_id),
        String(session.participant_id)
      );
      return {
        locked: session.status === 'locked_cheating',
        violationsCount: Number(session.violations_count || 0),
        result: existingResult,
      };
    }

    const nextCount = Number(session.violations_count || 0) + 1;
    const logs = parseJsonArray<{ at: string; reason: string; durationSeconds?: number }>(
      session.violation_logs_json
    );
    logs.push({
      at: new Date().toISOString(),
      reason,
      durationSeconds,
    });

    await ctx.client
      .from('exam_sessions')
      .update({ violations_count: nextCount, violation_logs_json: logs })
      .eq('id', sessionId);

    if (nextCount >= 3) {
      const result = await finalizeExamSession(
        sessionId,
        'locked_cheating',
        'Terkunci - Indikasi Kecurangan'
      );
      return { locked: true, violationsCount: nextCount, result };
    }

    return { locked: false, violationsCount: nextCount };
  }

  const session = db
    .prepare(
      'SELECT id, exam_id, participant_id, status, violations_count, violation_logs_json FROM exam_sessions WHERE id = ?'
    )
    .get(sessionId) as
    | {
        id: string;
        exam_id: string;
        participant_id: string;
        status: string;
        violations_count: number;
        violation_logs_json: string;
      }
    | undefined;

  if (!session) {
    throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
  }

  if (session.status !== 'in_progress') {
    const existingResult = await buildResultPayloadForExistingSession(
      session.exam_id,
      session.participant_id
    );
    return {
      locked: session.status === 'locked_cheating',
      violationsCount: session.violations_count,
      result: existingResult,
    };
  }

  const nextCount = session.violations_count + 1;
  let logs: Array<{ at: string; reason: string; durationSeconds?: number }> = [];
  try {
    logs = JSON.parse(session.violation_logs_json || '[]');
  } catch {
    logs = [];
  }
  logs.push({
    at: new Date().toISOString(),
    reason,
    durationSeconds,
  });

  db.prepare('UPDATE exam_sessions SET violations_count = ?, violation_logs_json = ? WHERE id = ?').run(
    nextCount,
    JSON.stringify(logs),
    sessionId
  );

  if (nextCount >= 3) {
    const result = await finalizeExamSession(
      sessionId,
      'locked_cheating',
      'Terkunci - Indikasi Kecurangan'
    );
    return { locked: true, violationsCount: nextCount, result };
  }

  return { locked: false, violationsCount: nextCount };
}

export async function submitStudentExam(
  sessionId: string,
  answers: Array<{ questionId: string; selectedOption: OptionKey | null; isDoubtful: boolean }> | undefined,
  reason: string | undefined
) {
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const { data: session, error } = await ctx.client
      .from('exam_sessions')
      .select('id, exam_id, participant_id, status')
      .eq('id', sessionId)
      .maybeSingle();

    if (error || !session) {
      throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
    }

    if (session.status !== 'in_progress') {
      const existing = await buildResultPayloadForExistingSession(
        String(session.exam_id),
        String(session.participant_id)
      );
      return { result: existing };
    }

    if (answers && answers.length > 0) {
      await syncStudentAnswers(sessionId, answers);
    }

    const label = reason === 'timeout' ? 'Selesai (Waktu Habis)' : 'Selesai';
    const result = await finalizeExamSession(sessionId, 'completed', label);
    return { result };
  }

  const session = db
    .prepare('SELECT id, exam_id, participant_id, status FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { id: string; exam_id: string; participant_id: string; status: string } | undefined;

  if (!session) {
    throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
  }

  if (session.status !== 'in_progress') {
    const existing = await buildResultPayloadForExistingSession(session.exam_id, session.participant_id);
    return { result: existing };
  }

  if (answers && answers.length > 0) {
    await syncStudentAnswers(sessionId, answers);
  }

  const label = reason === 'timeout' ? 'Selesai (Waktu Habis)' : 'Selesai';
  const result = await finalizeExamSession(sessionId, 'completed', label);
  return { result };
}

// ================================
// ADMIN DASHBOARD, CRUD & REPORTS
// ================================
export async function getAdminDashboard() {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const [participants, exams, questions, sessions, answers, results] = await Promise.all([
      fetchAllRows(ctx.client, 'participants'),
      fetchAllRows(ctx.client, 'exams'),
      fetchAllRows<{ id: string; exam_id: string }>(ctx.client, 'questions'),
      fetchAllRows(ctx.client, 'exam_sessions', (q) => q.order('start_time', { ascending: false })),
      fetchAllRows<{ session_id: string; selected_option: string | null }>(ctx.client, 'student_answers'),
      fetchAllRows<{ final_score: number }>(ctx.client, 'exam_results'),
    ]);

    const totalParticipants = participants.filter((p) => Boolean(p.is_active)).length;
    const totalExams = exams.length;
    const activeExams = exams.filter((e) => Boolean(e.is_active)).length;
    const totalQuestions = questions.length;
    const inProgressCount = sessions.filter((s) => s.status === 'in_progress').length;
    const completedCount = sessions.filter((s) => s.status === 'completed').length;
    const lockedCount = sessions.filter((s) => s.status === 'locked_cheating').length;
    const participantSessionIds = new Set(sessions.map((s) => String(s.participant_id)));
    const notStartedCount = Math.max(0, totalParticipants - participantSessionIds.size);

    const avgScore =
      results.length > 0
        ? Math.round(
            (results.reduce((acc, r) => acc + Number(r.final_score || 0), 0) / results.length) * 10
          ) / 10
        : 0;

    const participantMap = new Map(participants.map((p) => [String(p.id), p]));
    const examMap = new Map(exams.map((e) => [String(e.id), e]));
    const questionCountByExam = new Map<string, number>();
    for (const q of questions) {
      const eid = String(q.exam_id);
      questionCountByExam.set(eid, (questionCountByExam.get(eid) || 0) + 1);
    }
    const answeredCountBySession = new Map<string, number>();
    for (const a of answers) {
      if (a.selected_option !== null && a.selected_option !== undefined) {
        const sid = String(a.session_id);
        answeredCountBySession.set(sid, (answeredCountBySession.get(sid) || 0) + 1);
      }
    }

    const liveSessions = sessions.slice(0, 25).map((s) => {
      const p = participantMap.get(String(s.participant_id));
      const e = examMap.get(String(s.exam_id));
      return {
        id: String(s.id),
        status: String(s.status),
        violationsCount: Number(s.violations_count || 0),
        startTime: String(s.start_time),
        expiresAt: String(s.expires_at),
        ipAddress: s.ip_address ? String(s.ip_address) : '-',
        examNumber: String(p?.exam_number || '-'),
        fullName: String(p?.full_name || '-'),
        className: String(p?.class_name || '-'),
        examTitle: String(e?.title || '-'),
        subjectName: String(e?.subject_name || '-'),
        answeredCount: answeredCountBySession.get(String(s.id)) || 0,
        totalQuestions: questionCountByExam.get(String(s.exam_id)) || 0,
      };
    });

    return {
      stats: {
        totalParticipants,
        totalExams,
        activeExams,
        totalQuestions,
        inProgressCount,
        completedCount,
        lockedCount,
        notStartedCount,
        averageScore: avgScore,
      },
      liveSessions,
    };
  }

  const totalParticipants = (db.prepare('SELECT COUNT(*) as c FROM participants WHERE is_active = 1').get() as { c: number }).c;
  const totalExams = (db.prepare('SELECT COUNT(*) as c FROM exams').get() as { c: number }).c;
  const activeExams = (db.prepare('SELECT COUNT(*) as c FROM exams WHERE is_active = 1').get() as { c: number }).c;
  const totalQuestions = (db.prepare('SELECT COUNT(*) as c FROM questions').get() as { c: number }).c;
  const inProgressCount = (db.prepare("SELECT COUNT(*) as c FROM exam_sessions WHERE status = 'in_progress'").get() as { c: number }).c;
  const completedCount = (db.prepare("SELECT COUNT(*) as c FROM exam_sessions WHERE status = 'completed'").get() as { c: number }).c;
  const lockedCount = (db.prepare("SELECT COUNT(*) as c FROM exam_sessions WHERE status = 'locked_cheating'").get() as { c: number }).c;
  const participantsWithSession = (
    db.prepare('SELECT COUNT(DISTINCT participant_id) as c FROM exam_sessions').get() as { c: number }
  ).c;
  const notStartedCount = Math.max(0, totalParticipants - participantsWithSession);

  const avgRow = db.prepare('SELECT AVG(final_score) as avg_score FROM exam_results').get() as { avg_score: number | null };
  const averageScore = avgRow.avg_score !== null ? Math.round(avgRow.avg_score * 10) / 10 : 0;

  const liveSessions = db
    .prepare(`
      SELECT s.id, s.status, s.violations_count, s.start_time, s.expires_at, s.ip_address,
             p.exam_number, p.full_name, p.class_name,
             e.title as exam_title, e.subject_name,
             (SELECT COUNT(*) FROM student_answers a WHERE a.session_id = s.id AND a.selected_option IS NOT NULL) as answered_count,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = s.exam_id) as total_questions
      FROM exam_sessions s
      JOIN participants p ON p.id = s.participant_id
      JOIN exams e ON e.id = s.exam_id
      ORDER BY s.start_time DESC
      LIMIT 25
    `)
    .all() as Array<Record<string, unknown>>;

  return {
    stats: {
      totalParticipants,
      totalExams,
      activeExams,
      totalQuestions,
      inProgressCount,
      completedCount,
      lockedCount,
      notStartedCount,
      averageScore,
    },
    liveSessions: liveSessions.map((row) => ({
      id: String(row.id),
      status: String(row.status),
      violationsCount: Number(row.violations_count),
      startTime: String(row.start_time),
      expiresAt: String(row.expires_at),
      ipAddress: row.ip_address ? String(row.ip_address) : '-',
      examNumber: String(row.exam_number),
      fullName: String(row.full_name),
      className: String(row.class_name),
      examTitle: String(row.exam_title),
      subjectName: String(row.subject_name),
      answeredCount: Number(row.answered_count),
      totalQuestions: Number(row.total_questions),
    })),
  };
}

// Participants
export async function listParticipants() {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const rows = await fetchAllRows(ctx.client, 'participants', (q) => q.order('exam_number', { ascending: true }));
    return rows.map((r) => ({
      id: String(r.id),
      examNumber: String(r.exam_number),
      fullName: String(r.full_name),
      className: String(r.class_name),
      isActive: Boolean(r.is_active),
      createdAt: String(r.created_at),
    }));
  }

  const rows = db
    .prepare('SELECT * FROM participants ORDER BY exam_number ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    examNumber: String(r.exam_number),
    fullName: String(r.full_name),
    className: String(r.class_name),
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at),
  }));
}

export async function createParticipant(input: {
  examNumber: string;
  fullName: string;
  className: string;
  isActive?: boolean;
}) {
  const ctx = getDirectSupabaseContext();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const active = input.isActive !== false;

  if (ctx.active && ctx.client) {
    const all = await fetchAllRows<{ id: string; exam_number: string }>(ctx.client, 'participants');
    if (all.some((p) => String(p.exam_number).trim().toLowerCase() === input.examNumber.trim().toLowerCase())) {
      throw new StoreHttpError(409, 'Nomor peserta sudah terdaftar.');
    }
    const { error } = await ctx.client.from('participants').insert({
      id,
      exam_number: input.examNumber,
      full_name: input.fullName,
      class_name: input.className,
      is_active: active,
      created_at: now,
    });
    if (error) {
      throw new StoreHttpError(502, `Gagal menambahkan peserta ke Supabase: ${error.message}`);
    }
    return { id, examNumber: input.examNumber, fullName: input.fullName, className: input.className, isActive: active, createdAt: now };
  }

  const exists = db.prepare('SELECT id FROM participants WHERE LOWER(exam_number) = LOWER(?)').get(input.examNumber);
  if (exists) {
    throw new StoreHttpError(409, 'Nomor peserta sudah terdaftar.');
  }
  db.prepare(`
    INSERT INTO participants (id, exam_number, full_name, class_name, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, input.examNumber, input.fullName, input.className, active ? 1 : 0, now);

  return { id, examNumber: input.examNumber, fullName: input.fullName, className: input.className, isActive: active, createdAt: now };
}

export async function updateParticipant(
  id: string,
  input: { examNumber: string; fullName: string; className: string; isActive?: boolean }
) {
  const ctx = getDirectSupabaseContext();
  const active = input.isActive !== false;

  if (ctx.active && ctx.client) {
    const all = await fetchAllRows<{ id: string; exam_number: string }>(ctx.client, 'participants');
    if (
      all.some(
        (p) =>
          String(p.id) !== id &&
          String(p.exam_number).trim().toLowerCase() === input.examNumber.trim().toLowerCase()
      )
    ) {
      throw new StoreHttpError(409, 'Nomor peserta sudah digunakan peserta lain.');
    }
    const { error } = await ctx.client
      .from('participants')
      .update({
        exam_number: input.examNumber,
        full_name: input.fullName,
        class_name: input.className,
        is_active: active,
      })
      .eq('id', id);
    if (error) {
      throw new StoreHttpError(502, `Gagal memperbarui peserta di Supabase: ${error.message}`);
    }
    return;
  }

  const conflict = db
    .prepare('SELECT id FROM participants WHERE LOWER(exam_number) = LOWER(?) AND id != ?')
    .get(input.examNumber, id);
  if (conflict) {
    throw new StoreHttpError(409, 'Nomor peserta sudah digunakan peserta lain.');
  }
  db.prepare(`
    UPDATE participants
    SET exam_number = ?, full_name = ?, class_name = ?, is_active = ?
    WHERE id = ?
  `).run(input.examNumber, input.fullName, input.className, active ? 1 : 0, id);
}

export async function deleteParticipant(id: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { error } = await ctx.client.from('participants').delete().eq('id', id);
    if (error) {
      throw new StoreHttpError(502, `Gagal menghapus peserta dari Supabase: ${error.message}`);
    }
    return;
  }
  db.prepare('DELETE FROM participants WHERE id = ?').run(id);
}

export async function bulkUpsertParticipants(
  rows: Array<{ examNumber: string; fullName: string; className: string }>
) {
  const ctx = getDirectSupabaseContext();
  const now = new Date().toISOString();

  if (ctx.active && ctx.client) {
    const existingAll = await fetchAllRows<{ id: string; exam_number: string }>(ctx.client, 'participants');
    const existingByLower = new Map<string, string>();
    for (const p of existingAll) {
      existingByLower.set(String(p.exam_number).trim().toLowerCase(), String(p.id));
    }

    let inserted = 0;
    let updated = 0;
    const upsertPayload: Array<Record<string, unknown>> = [];

    for (const row of rows) {
      const key = row.examNumber.trim().toLowerCase();
      const existingId = existingByLower.get(key);
      if (existingId) {
        updated += 1;
        upsertPayload.push({
          id: existingId,
          exam_number: row.examNumber,
          full_name: row.fullName,
          class_name: row.className,
          is_active: true,
        });
      } else {
        const newId = crypto.randomUUID();
        existingByLower.set(key, newId);
        inserted += 1;
        upsertPayload.push({
          id: newId,
          exam_number: row.examNumber,
          full_name: row.fullName,
          class_name: row.className,
          is_active: true,
          created_at: now,
        });
      }
    }

    for (let i = 0; i < upsertPayload.length; i += 250) {
      const batch = upsertPayload.slice(i, i + 250);
      const { error } = await ctx.client.from('participants').upsert(batch, { onConflict: 'id' });
      if (error) {
        throw new StoreHttpError(502, `Gagal mengimpor peserta ke Supabase: ${error.message}`);
      }
    }

    return { inserted, updated, total: inserted + updated };
  }

  let inserted = 0;
  let updated = 0;
  const checkStmt = db.prepare('SELECT id FROM participants WHERE LOWER(exam_number) = LOWER(?)');
  const insertStmt = db.prepare(`
    INSERT INTO participants (id, exam_number, full_name, class_name, is_active, created_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `);
  const updateStmt = db.prepare(`
    UPDATE participants SET full_name = ?, class_name = ?, is_active = 1 WHERE id = ?
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const existing = checkStmt.get(row.examNumber) as { id: string } | undefined;
      if (existing) {
        updateStmt.run(row.fullName, row.className, existing.id);
        updated += 1;
      } else {
        insertStmt.run(crypto.randomUUID(), row.examNumber, row.fullName, row.className, now);
        inserted += 1;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { inserted, updated, total: inserted + updated };
}

// Exams
export async function listExams() {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const [exams, questions, results] = await Promise.all([
      fetchAllRows(ctx.client, 'exams', (q) => q.order('created_at', { ascending: false })),
      fetchAllRows<{ exam_id: string }>(ctx.client, 'questions'),
      fetchAllRows<{ exam_id: string }>(ctx.client, 'exam_results'),
    ]);

    const qCount = new Map<string, number>();
    for (const q of questions) {
      const eid = String(q.exam_id);
      qCount.set(eid, (qCount.get(eid) || 0) + 1);
    }
    const rCount = new Map<string, number>();
    for (const r of results) {
      const eid = String(r.exam_id);
      rCount.set(eid, (rCount.get(eid) || 0) + 1);
    }

    return exams.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      subjectName: String(r.subject_name),
      durationMinutes: Number(r.duration_minutes),
      passingGrade: Number(r.passing_grade),
      isActive: Boolean(r.is_active),
      randomizeQuestions: Boolean(r.randomize_questions),
      optionCount: normalizeOptionCount(r.option_count),
      questionCount: qCount.get(String(r.id)) || 0,
      completedCount: rCount.get(String(r.id)) || 0,
      createdAt: String(r.created_at),
    }));
  }

  const rows = db
    .prepare(`
      SELECT e.*,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) as question_count,
             (SELECT COUNT(*) FROM exam_results r WHERE r.exam_id = e.id) as completed_count
      FROM exams e
      ORDER BY e.created_at DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    subjectName: String(r.subject_name),
    durationMinutes: Number(r.duration_minutes),
    passingGrade: Number(r.passing_grade),
    isActive: Boolean(r.is_active),
    randomizeQuestions: Boolean(r.randomize_questions),
    optionCount: normalizeOptionCount(r.option_count),
    questionCount: Number(r.question_count),
    completedCount: Number(r.completed_count),
    createdAt: String(r.created_at),
  }));
}

export async function createExam(d: {
  title: string;
  subjectName: string;
  durationMinutes: number;
  passingGrade: number;
  isActive: boolean;
  randomizeQuestions: boolean;
  optionCount: OptionCount;
}) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const payload = {
      id,
      title: d.title,
      subject_name: d.subjectName,
      duration_minutes: d.durationMinutes,
      passing_grade: d.passingGrade,
      is_active: d.isActive,
      randomize_questions: d.randomizeQuestions,
      option_count: d.optionCount,
      created_at: now,
    };
    const { error } = await ctx.client.from('exams').insert(payload);
    if (error && isMissingOptionCountColumnError(error)) {
      const { option_count: _ignored, ...fallbackPayload } = payload;
      const { error: retryErr } = await ctx.client.from('exams').insert(fallbackPayload);
      if (retryErr) {
        throw new StoreHttpError(502, `Gagal membuat ujian di Supabase: ${retryErr.message}`);
      }
    } else if (error) {
      throw new StoreHttpError(502, `Gagal membuat ujian di Supabase: ${error.message}`);
    }
    return { id, ...d, questionCount: 0, completedCount: 0, createdAt: now };
  }

  db.prepare(`
    INSERT INTO exams (id, title, subject_name, duration_minutes, passing_grade, is_active, randomize_questions, option_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    d.title,
    d.subjectName,
    d.durationMinutes,
    d.passingGrade,
    d.isActive ? 1 : 0,
    d.randomizeQuestions ? 1 : 0,
    d.optionCount,
    now
  );

  return { id, ...d, questionCount: 0, completedCount: 0, createdAt: now };
}

export async function updateExam(
  id: string,
  d: {
    title: string;
    subjectName: string;
    durationMinutes: number;
    passingGrade: number;
    isActive: boolean;
    randomizeQuestions: boolean;
    optionCount: OptionCount;
  }
) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const payload = {
      title: d.title,
      subject_name: d.subjectName,
      duration_minutes: d.durationMinutes,
      passing_grade: d.passingGrade,
      is_active: d.isActive,
      randomize_questions: d.randomizeQuestions,
      option_count: d.optionCount,
    };
    const { error } = await ctx.client.from('exams').update(payload).eq('id', id);
    if (error && isMissingOptionCountColumnError(error)) {
      const { option_count: _ignored, ...fallbackPayload } = payload;
      const { error: retryErr } = await ctx.client.from('exams').update(fallbackPayload).eq('id', id);
      if (retryErr) {
        throw new StoreHttpError(502, `Gagal memperbarui ujian di Supabase: ${retryErr.message}`);
      }
    } else if (error) {
      throw new StoreHttpError(502, `Gagal memperbarui ujian di Supabase: ${error.message}`);
    }
    return;
  }

  db.prepare(`
    UPDATE exams
    SET title = ?, subject_name = ?, duration_minutes = ?, passing_grade = ?, is_active = ?, randomize_questions = ?, option_count = ?
    WHERE id = ?
  `).run(
    d.title,
    d.subjectName,
    d.durationMinutes,
    d.passingGrade,
    d.isActive ? 1 : 0,
    d.randomizeQuestions ? 1 : 0,
    d.optionCount,
    id
  );
}

export async function deleteExam(id: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { error } = await ctx.client.from('exams').delete().eq('id', id);
    if (error) {
      throw new StoreHttpError(502, `Gagal menghapus ujian dari Supabase: ${error.message}`);
    }
    return;
  }
  db.prepare('DELETE FROM exams WHERE id = ?').run(id);
}

// Questions
export async function listQuestions(examId?: string) {
  const ctx = getDirectSupabaseContext();
  let rows: QuestionRow[] = [];

  if (ctx.active && ctx.client) {
    const raw = await fetchAllRows(ctx.client, 'questions', (q) => {
      let query = q;
      if (examId) query = query.eq('exam_id', examId);
      return query.order('question_number', { ascending: true });
    });
    rows = raw.map(mapSupabaseQuestion);
  } else {
    rows = examId
      ? (db
          .prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY question_number ASC')
          .all(examId) as unknown as QuestionRow[])
      : (db.prepare('SELECT * FROM questions ORDER BY exam_id, question_number ASC').all() as unknown as QuestionRow[]);
  }

  return rows.map((q) => ({
    id: q.id,
    examId: q.exam_id,
    questionNumber: q.question_number,
    questionText: q.question_text,
    imageUrl: q.image_url,
    optionA: q.option_a,
    optionB: q.option_b,
    optionC: q.option_c,
    optionD: q.option_d,
    optionE: q.option_e,
    optionAImage: q.option_a_image,
    optionBImage: q.option_b_image,
    optionCImage: q.option_c_image,
    optionDImage: q.option_d_image,
    optionEImage: q.option_e_image,
    optionCount: inferQuestionOptionCount(q),
    correctAnswer: q.correct_answer,
    scoreWeight: q.score_weight,
  }));
}

export async function createQuestion(q: {
  examId: string;
  questionNumber: number;
  questionText: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionE: string;
  optionAImage: string | null;
  optionBImage: string | null;
  optionCImage: string | null;
  optionDImage: string | null;
  optionEImage: string | null;
  correctAnswer: OptionKey;
  scoreWeight: number;
  optionCount: OptionCount;
}) {
  const id = crypto.randomUUID();
  const ctx = getDirectSupabaseContext();

  if (ctx.active && ctx.client) {
    const { error } = await ctx.client.from('questions').insert({
      id,
      exam_id: q.examId,
      question_number: q.questionNumber,
      question_text: q.questionText,
      image_url: q.imageUrl,
      option_a: q.optionA,
      option_b: q.optionB,
      option_c: q.optionC,
      option_d: q.optionD,
      option_e: q.optionE,
      option_a_image: q.optionAImage,
      option_b_image: q.optionBImage,
      option_c_image: q.optionCImage,
      option_d_image: q.optionDImage,
      option_e_image: q.optionEImage,
      correct_answer: q.correctAnswer,
      score_weight: q.scoreWeight,
    });
    if (error) {
      throw new StoreHttpError(502, `Gagal menyimpan soal ke Supabase: ${error.message}`);
    }
    return { id, ...q };
  }

  db.prepare(`
    INSERT INTO questions (
      id, exam_id, question_number, question_text, image_url,
      option_a, option_b, option_c, option_d, option_e,
      option_a_image, option_b_image, option_c_image, option_d_image, option_e_image,
      correct_answer, score_weight
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    q.examId,
    q.questionNumber,
    q.questionText,
    q.imageUrl,
    q.optionA,
    q.optionB,
    q.optionC,
    q.optionD,
    q.optionE,
    q.optionAImage,
    q.optionBImage,
    q.optionCImage,
    q.optionDImage,
    q.optionEImage,
    q.correctAnswer,
    q.scoreWeight
  );

  return { id, ...q };
}

export async function updateQuestion(
  id: string,
  q: {
    examId: string;
    questionNumber: number;
    questionText: string;
    imageUrl: string | null;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    optionE: string;
    optionAImage: string | null;
    optionBImage: string | null;
    optionCImage: string | null;
    optionDImage: string | null;
    optionEImage: string | null;
    correctAnswer: OptionKey;
    scoreWeight: number;
  }
) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { error } = await ctx.client
      .from('questions')
      .update({
        exam_id: q.examId,
        question_number: q.questionNumber,
        question_text: q.questionText,
        image_url: q.imageUrl,
        option_a: q.optionA,
        option_b: q.optionB,
        option_c: q.optionC,
        option_d: q.optionD,
        option_e: q.optionE,
        option_a_image: q.optionAImage,
        option_b_image: q.optionBImage,
        option_c_image: q.optionCImage,
        option_d_image: q.optionDImage,
        option_e_image: q.optionEImage,
        correct_answer: q.correctAnswer,
        score_weight: q.scoreWeight,
      })
      .eq('id', id);

    if (error) {
      throw new StoreHttpError(502, `Gagal memperbarui soal di Supabase: ${error.message}`);
    }
    return;
  }

  db.prepare(`
    UPDATE questions
    SET exam_id = ?, question_number = ?, question_text = ?, image_url = ?,
        option_a = ?, option_b = ?, option_c = ?, option_d = ?, option_e = ?,
        option_a_image = ?, option_b_image = ?, option_c_image = ?, option_d_image = ?, option_e_image = ?,
        correct_answer = ?, score_weight = ?
    WHERE id = ?
  `).run(
    q.examId,
    q.questionNumber,
    q.questionText,
    q.imageUrl,
    q.optionA,
    q.optionB,
    q.optionC,
    q.optionD,
    q.optionE,
    q.optionAImage,
    q.optionBImage,
    q.optionCImage,
    q.optionDImage,
    q.optionEImage,
    q.correctAnswer,
    q.scoreWeight,
    id
  );
}

export async function deleteQuestion(id: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { error } = await ctx.client.from('questions').delete().eq('id', id);
    if (error) {
      throw new StoreHttpError(502, `Gagal menghapus soal dari Supabase: ${error.message}`);
    }
    return;
  }
  db.prepare('DELETE FROM questions WHERE id = ?').run(id);
}

// Results & Sessions
export async function listResults(examId?: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const [results, exams, participants, sessions] = await Promise.all([
      fetchAllRows(ctx.client, 'exam_results', (q) => {
        let query = q;
        if (examId) query = query.eq('exam_id', examId);
        return query.order(examId ? 'final_score' : 'completed_at', { ascending: false });
      }),
      fetchAllRows(ctx.client, 'exams'),
      fetchAllRows(ctx.client, 'participants'),
      fetchAllRows<{ id: string; violations_count: number }>(ctx.client, 'exam_sessions'),
    ]);

    const examMap = new Map(exams.map((e) => [String(e.id), e]));
    const partMap = new Map(participants.map((p) => [String(p.id), p]));
    const sessMap = new Map(sessions.map((s) => [String(s.id), s]));

    return results.map((r) => {
      const e = examMap.get(String(r.exam_id));
      const p = partMap.get(String(r.participant_id));
      const s = sessMap.get(String(r.session_id));
      return {
        id: String(r.id),
        examId: String(r.exam_id),
        examTitle: String(e?.title || '-'),
        subjectName: String(e?.subject_name || '-'),
        passingGrade: Number(e?.passing_grade ?? 75),
        participantId: String(r.participant_id),
        examNumber: String(p?.exam_number || '-'),
        fullName: String(p?.full_name || '-'),
        className: String(p?.class_name || '-'),
        totalCorrect: Number(r.total_correct || 0),
        totalWrong: Number(r.total_wrong || 0),
        totalEmpty: Number(r.total_empty || 0),
        finalScore: Number(r.final_score || 0),
        passingStatus: String(r.passing_status || 'Belum Tuntas'),
        completionStatus: String(r.completion_status || 'Selesai'),
        violationsCount: Number(s?.violations_count || 0),
        completedAt: String(r.completed_at),
      };
    });
  }

  const rows = examId
    ? (db
        .prepare(`
          SELECT r.*, e.title as exam_title, e.subject_name, e.passing_grade,
                 p.exam_number, p.full_name, p.class_name,
                 s.violations_count
          FROM exam_results r
          JOIN exams e ON e.id = r.exam_id
          JOIN participants p ON p.id = r.participant_id
          LEFT JOIN exam_sessions s ON s.id = r.session_id
          WHERE r.exam_id = ?
          ORDER BY r.final_score DESC, p.full_name ASC
        `)
        .all(examId) as Array<Record<string, unknown>>)
    : (db
        .prepare(`
          SELECT r.*, e.title as exam_title, e.subject_name, e.passing_grade,
                 p.exam_number, p.full_name, p.class_name,
                 s.violations_count
          FROM exam_results r
          JOIN exams e ON e.id = r.exam_id
          JOIN participants p ON p.id = r.participant_id
          LEFT JOIN exam_sessions s ON s.id = r.session_id
          ORDER BY r.completed_at DESC
        `)
        .all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    examId: String(r.exam_id),
    examTitle: String(r.exam_title),
    subjectName: String(r.subject_name),
    passingGrade: Number(r.passing_grade),
    participantId: String(r.participant_id),
    examNumber: String(r.exam_number),
    fullName: String(r.full_name),
    className: String(r.class_name),
    totalCorrect: Number(r.total_correct),
    totalWrong: Number(r.total_wrong),
    totalEmpty: Number(r.total_empty),
    finalScore: Number(r.final_score),
    passingStatus: String(r.passing_status),
    completionStatus: String(r.completion_status),
    violationsCount: Number(r.violations_count || 0),
    completedAt: String(r.completed_at),
  }));
}

export async function listSessions(examId?: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const [sessions, participants, exams, results] = await Promise.all([
      fetchAllRows(ctx.client, 'exam_sessions', (q) => {
        let query = q;
        if (examId) query = query.eq('exam_id', examId);
        return query.order('start_time', { ascending: false });
      }),
      fetchAllRows(ctx.client, 'participants'),
      fetchAllRows(ctx.client, 'exams'),
      fetchAllRows<{ session_id: string; final_score: number; completion_status: string }>(
        ctx.client,
        'exam_results'
      ),
    ]);

    const partMap = new Map(participants.map((p) => [String(p.id), p]));
    const examMap = new Map(exams.map((e) => [String(e.id), e]));
    const resultMap = new Map(results.map((r) => [String(r.session_id), r]));

    return sessions.map((r) => {
      const p = partMap.get(String(r.participant_id));
      const e = examMap.get(String(r.exam_id));
      const res = resultMap.get(String(r.id));
      return {
        id: String(r.id),
        examId: String(r.exam_id),
        examTitle: String(e?.title || '-'),
        subjectName: String(e?.subject_name || '-'),
        participantId: String(r.participant_id),
        examNumber: String(p?.exam_number || '-'),
        fullName: String(p?.full_name || '-'),
        className: String(p?.class_name || '-'),
        status: String(r.status),
        violationsCount: Number(r.violations_count || 0),
        violationLogs: parseJsonArray(r.violation_logs_json),
        startTime: String(r.start_time),
        endTime: r.end_time ? String(r.end_time) : null,
        expiresAt: String(r.expires_at),
        ipAddress: r.ip_address ? String(r.ip_address) : '-',
        finalScore:
          res?.final_score !== null && res?.final_score !== undefined ? Number(res.final_score) : null,
        completionStatus: res?.completion_status ? String(res.completion_status) : null,
      };
    });
  }

  const rows = examId
    ? (db
        .prepare(`
          SELECT s.*, p.exam_number, p.full_name, p.class_name,
                 e.title as exam_title, e.subject_name,
                 r.final_score, r.completion_status
          FROM exam_sessions s
          JOIN participants p ON p.id = s.participant_id
          JOIN exams e ON e.id = s.exam_id
          LEFT JOIN exam_results r ON r.session_id = s.id
          WHERE s.exam_id = ?
          ORDER BY s.start_time DESC
        `)
        .all(examId) as Array<Record<string, unknown>>)
    : (db
        .prepare(`
          SELECT s.*, p.exam_number, p.full_name, p.class_name,
                 e.title as exam_title, e.subject_name,
                 r.final_score, r.completion_status
          FROM exam_sessions s
          JOIN participants p ON p.id = s.participant_id
          JOIN exams e ON e.id = s.exam_id
          LEFT JOIN exam_results r ON r.session_id = s.id
          ORDER BY s.start_time DESC
        `)
        .all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    examId: String(r.exam_id),
    examTitle: String(r.exam_title),
    subjectName: String(r.subject_name),
    participantId: String(r.participant_id),
    examNumber: String(r.exam_number),
    fullName: String(r.full_name),
    className: String(r.class_name),
    status: String(r.status),
    violationsCount: Number(r.violations_count),
    violationLogs: parseJsonArray(r.violation_logs_json),
    startTime: String(r.start_time),
    endTime: r.end_time ? String(r.end_time) : null,
    expiresAt: String(r.expires_at),
    ipAddress: r.ip_address ? String(r.ip_address) : '-',
    finalScore: r.final_score !== null && r.final_score !== undefined ? Number(r.final_score) : null,
    completionStatus: r.completion_status ? String(r.completion_status) : null,
  }));
}

export async function resetSession(sessionId: string) {
  const ctx = getDirectSupabaseContext();
  if (ctx.active && ctx.client) {
    const { data: session, error } = await ctx.client
      .from('exam_sessions')
      .select('id, exam_id, participant_id')
      .eq('id', sessionId)
      .maybeSingle();

    if (error || !session) {
      throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
    }

    await ctx.client.from('student_answers').delete().eq('session_id', session.id);
    await ctx.client
      .from('exam_results')
      .delete()
      .eq('exam_id', session.exam_id)
      .eq('participant_id', session.participant_id);
    await ctx.client.from('exam_sessions').delete().eq('id', session.id);
    return;
  }

  const session = db
    .prepare('SELECT id, exam_id, participant_id FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { id: string; exam_id: string; participant_id: string } | undefined;

  if (!session) {
    throw new StoreHttpError(404, 'Sesi ujian tidak ditemukan.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM student_answers WHERE session_id = ?').run(session.id);
    db.prepare('DELETE FROM exam_results WHERE exam_id = ? AND participant_id = ?').run(
      session.exam_id,
      session.participant_id
    );
    db.prepare('DELETE FROM exam_sessions WHERE id = ?').run(session.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export async function uploadImageToSupabaseStorage(
  buffer: Buffer,
  mimetype: string,
  safeFilename: string
): Promise<string | null> {
  const ctx = getDirectSupabaseContext();
  if (!ctx.active || !ctx.client) return null;

  const objectPath = `questions/${safeFilename}`;
  const { error } = await ctx.client.storage
    .from(ctx.storageBucket)
    .upload(objectPath, buffer, {
      contentType: mimetype,
      upsert: false,
    });

  if (error) {
    return null;
  }

  const { data } = ctx.client.storage.from(ctx.storageBucket).getPublicUrl(objectPath);
  return data?.publicUrl || null;
}

// Safe non-destructive seed/push helper (upsert ONLY, never deletes Supabase rows!)
export async function pushLocalDataToSupabaseNonDestructive() {
  const ctx = getDirectSupabaseContext();
  if (!ctx.active || !ctx.client) {
    throw new StoreHttpError(
      400,
      'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum siap. Pastikan konfigurasi server valid terlebih dahulu.'
    );
  }

  const client = ctx.client;

  const upsertBatched = async (table: string, rows: Array<Record<string, unknown>>) => {
    if (rows.length === 0) return;
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200);
      const { error } = await client.from(table).upsert(batch, { onConflict: 'id' });
      if (error) {
        throw new Error(`Gagal menyalin tabel ${table}: ${error.message}`);
      }
    }
  };

  const inst = db
    .prepare('SELECT id, school_name, logo_url, academic_year, exam_event_name FROM institution_settings WHERE id = 1')
    .all() as Array<Record<string, unknown>>;
  const dev = db
    .prepare('SELECT id, full_name, role_title, institution, email, phone, website_url, bio, photo_url FROM developer_profile WHERE id = 1')
    .all() as Array<Record<string, unknown>>;
  const exams = db
    .prepare('SELECT id, title, subject_name, duration_minutes, passing_grade, is_active, randomize_questions, option_count, created_at FROM exams')
    .all() as Array<Record<string, unknown>>;
  const participants = db
    .prepare('SELECT id, exam_number, full_name, class_name, is_active, created_at FROM participants')
    .all() as Array<Record<string, unknown>>;
  const questions = db.prepare('SELECT * FROM questions').all() as Array<Record<string, unknown>>;
  const sessions = db
    .prepare('SELECT id, exam_id, participant_id, session_token, question_order_json, start_time, end_time, expires_at, status, violations_count, violation_logs_json FROM exam_sessions')
    .all() as Array<Record<string, unknown>>;
  const answers = db
    .prepare('SELECT id, session_id, question_id, selected_option, is_doubtful, updated_at FROM student_answers')
    .all() as Array<Record<string, unknown>>;
  const results = db
    .prepare('SELECT id, exam_id, participant_id, session_id, total_correct, total_wrong, total_empty, final_score, passing_status, completion_status, completed_at FROM exam_results')
    .all() as Array<Record<string, unknown>>;

  await upsertBatched('institution_settings', inst);
  try {
    await upsertBatched('developer_profile', dev);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (!/42P01|PGRST205|Could not find the table|does not exist/i.test(msg)) {
      throw err;
    }
  }

  const mappedExams = exams.map((e) => ({
    ...e,
    is_active: Boolean(e.is_active),
    randomize_questions: Boolean(e.randomize_questions),
    option_count: normalizeOptionCount(e.option_count),
  }));

  try {
    await upsertBatched('exams', mappedExams);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/option_count|PGRST204|column/i.test(msg)) {
      await upsertBatched(
        'exams',
        mappedExams.map(({ option_count: _ignored, ...rest }) => rest)
      );
    } else {
      throw err;
    }
  }

  await upsertBatched(
    'participants',
    participants.map((p) => ({ ...p, is_active: Boolean(p.is_active) }))
  );
  await upsertBatched('questions', questions);
  await upsertBatched(
    'exam_sessions',
    sessions.map((s) => ({
      ...s,
      question_order_json: parseJsonArray(s.question_order_json),
      violation_logs_json: parseJsonArray(s.violation_logs_json),
    }))
  );
  await upsertBatched(
    'student_answers',
    answers.map((a) => ({ ...a, is_doubtful: Boolean(a.is_doubtful) }))
  );
  await upsertBatched('exam_results', results);

  const nowIso = new Date().toISOString();
  const summary = `Salin Lokal → Supabase (${exams.length} ujian, ${participants.length} peserta, ${questions.length} soal, ${results.length} nilai — tanpa menghapus data cloud)`;
  db.prepare('UPDATE supabase_settings SET last_sync_at = ?, last_sync_status = ? WHERE id = 1').run(
    nowIso,
    summary
  );

  return {
    syncedAt: nowIso,
    summary,
    counts: {
      exams: exams.length,
      participants: participants.length,
      questions: questions.length,
      sessions: sessions.length,
      answers: answers.length,
      results: results.length,
    },
  };
}
