import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { db } from './server/db.ts';
import {
  hashPin,
  verifyPinHash,
  verifyEnvPin,
  signToken,
  requireAdmin,
  requireStudent,
} from './server/auth.ts';
import type { StudentRequest } from './server/auth.ts';
import {
  StoreHttpError,
  type OptionCount,
  inferQuestionOptionCount,
  getAllowedOptionKeys,
  normalizeSecretValue,
  describeKeySafe,
  inspectSupabaseKeyCompatibility,
  checkServiceKeyRole,
  validateSupabaseProjectUrl,
  createServerSupabaseClient,
  getLocalSupabaseSettings,
  getDirectSupabaseContext,
  getInstitution,
  updateInstitution,
  getAdminPinHash,
  setAdminPinHash,
  getDeveloperProfile,
  updateDeveloperProfile,
  getPublicExams,
  lookupParticipantForLogin,
  loginStudentAndStartOrResumeSession,
  syncStudentAnswers,
  recordStudentViolation,
  submitStudentExam,
  getAdminDashboard,
  listParticipants,
  createParticipant,
  updateParticipant,
  deleteParticipant,
  bulkUpsertParticipants,
  listExams,
  createExam,
  updateExam,
  deleteExam,
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  listResults,
  listSessions,
  resetSession,
  uploadImageToSupabaseStorage,
  pushLocalDataToSupabaseNonDestructive,
} from './server/data-store.ts';

const PORT = 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Format gambar harus PNG, JPG, WEBP, atau GIF (maks 3MB).'));
    }
  },
});

const adminAttemptMap = new Map<string, { count: number; resetAt: number }>();

function checkAdminRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = adminAttemptMap.get(ip);
  if (!entry || entry.resetAt < now) {
    adminAttemptMap.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

const lookupAttemptMap = new Map<string, { count: number; resetAt: number }>();

function checkLookupRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = lookupAttemptMap.get(ip);
  if (!entry || entry.resetAt < now) {
    lookupAttemptMap.set(ip, { count: 1, resetAt: now + 60 * 1000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

function asyncHandler<TReq extends Request = Request>(
  fn: (req: TReq, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as TReq, res, next)).catch((err: unknown) => {
      if (err instanceof StoreHttpError) {
        res.status(err.status).json({
          error: err.message,
          ...(err.code ? { code: err.code } : {}),
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal pada server.';
      res.status(500).json({ error: message });
    });
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR)
  );

  // ========================
  // PUBLIC ENDPOINTS
  // ========================
  app.get(
    '/api/public/institution',
    asyncHandler(async (_req, res) => {
      res.json(await getInstitution());
    })
  );

  app.get(
    '/api/public/developer',
    asyncHandler(async (_req, res) => {
      res.json(await getDeveloperProfile());
    })
  );

  app.get(
    '/api/public/exams',
    asyncHandler(async (_req, res) => {
      res.json(await getPublicExams());
    })
  );

  // ========================
  // STUDENT EXAM ENDPOINTS
  // ========================
  const lookupParticipantSchema = z.object({
    examNumber: z.string().trim().min(1, 'Nomor peserta wajib diisi').max(64),
  });

  app.post(
    '/api/student/lookup-participant',
    asyncHandler(async (req, res) => {
      const clientIp = req.ip || 'unknown';
      if (!checkLookupRateLimit(clientIp)) {
        res.status(429).json({ error: 'Terlalu banyak permintaan pengecekan. Coba lagi sebentar.' });
        return;
      }

      const parsed = lookupParticipantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ found: false, message: 'Peserta belum terdaftar!' });
        return;
      }

      res.json(await lookupParticipantForLogin(parsed.data.examNumber));
    })
  );

  const studentLoginSchema = z.object({
    examNumber: z.string().trim().min(1, 'Nomor peserta wajib diisi'),
    fullName: z.string().trim().min(1, 'Nama peserta wajib diisi'),
    examId: z.string().trim().min(1, 'Silakan pilih ujian terlebih dahulu'),
  });

  app.post(
    '/api/student/login',
    asyncHandler(async (req, res) => {
      const parsed = studentLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input login tidak valid.' });
        return;
      }

      const payload = await loginStudentAndStartOrResumeSession({
        examNumber: parsed.data.examNumber,
        fullName: parsed.data.fullName,
        examId: parsed.data.examId,
        clientIp: req.ip || 'unknown',
        signStudentToken: (sessionId, ttlSeconds) => signToken('student', sessionId, ttlSeconds),
      });

      res.json(payload);
    })
  );

  const syncAnswersSchema = z.object({
    answers: z.array(
      z.object({
        questionId: z.string().min(1),
        selectedOption: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(),
        isDoubtful: z.boolean(),
      })
    ),
  });

  app.post(
    '/api/student/answers/sync',
    requireStudent,
    asyncHandler<StudentRequest>(async (req, res) => {
      const parsed = syncAnswersSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Format jawaban tidak valid.' });
        return;
      }

      res.json(await syncStudentAnswers(req.studentSessionId!, parsed.data.answers));
    })
  );

  const violationSchema = z.object({
    reason: z.string().trim().min(1).max(200),
    durationSeconds: z.number().min(0).max(3600).optional(),
  });

  app.post(
    '/api/student/violation',
    requireStudent,
    asyncHandler<StudentRequest>(async (req, res) => {
      const parsed = violationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Payload pelanggaran tidak valid.' });
        return;
      }

      res.json(
        await recordStudentViolation(
          req.studentSessionId!,
          parsed.data.reason,
          parsed.data.durationSeconds
        )
      );
    })
  );

  const submitSchema = z.object({
    answers: z
      .array(
        z.object({
          questionId: z.string().min(1),
          selectedOption: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(),
          isDoubtful: z.boolean(),
        })
      )
      .optional(),
    reason: z.string().optional(),
  });

  app.post(
    '/api/student/submit',
    requireStudent,
    asyncHandler<StudentRequest>(async (req, res) => {
      const parsed = submitSchema.safeParse(req.body || {});
      const answers = parsed.success ? parsed.data.answers : undefined;
      const reason = parsed.success ? parsed.data.reason : undefined;
      res.json(await submitStudentExam(req.studentSessionId!, answers, reason));
    })
  );

  // ========================
  // ADMIN AUTH ENDPOINTS
  // ========================
  app.get(
    '/api/admin/auth/status',
    asyncHandler(async (_req, res) => {
      const envPin = process.env.ADMIN_PIN?.trim();
      const storedHash = await getAdminPinHash();

      res.json({
        hasPinConfigured: Boolean(envPin || storedHash),
        usesEnvPin: Boolean(envPin),
      });
    })
  );

  const pinSchema = z.object({
    pin: z.string().trim().min(4, 'PIN/Password Admin minimal 4 karakter').max(64),
  });

  app.post(
    '/api/admin/auth/claim',
    asyncHandler(async (req, res) => {
      const envPin = process.env.ADMIN_PIN?.trim();
      if (envPin) {
        res.status(403).json({ error: 'PIN Admin sudah dikunci melalui variabel lingkungan server.' });
        return;
      }

      const existingHash = await getAdminPinHash();
      if (existingHash) {
        res.status(409).json({ error: 'PIN Admin sudah diaktivasi sebelumnya. Silakan login.' });
        return;
      }

      const parsed = pinSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'PIN tidak valid.' });
        return;
      }

      const hashed = hashPin(parsed.data.pin);
      await setAdminPinHash(hashed);

      const token = signToken('admin', 'proctor-admin', 8 * 3600);
      res.json({ token });
    })
  );

  app.post(
    '/api/admin/auth/login',
    asyncHandler(async (req, res) => {
      const ip = req.ip || 'unknown';
      if (!checkAdminRateLimit(ip)) {
        res.status(429).json({ error: 'Terlalu banyak percobaan login. Tunggu 5 menit sebelum mencoba lagi.' });
        return;
      }

      const parsed = pinSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'PIN tidak valid.' });
        return;
      }

      const envPin = process.env.ADMIN_PIN?.trim();
      if (envPin) {
        if (!verifyEnvPin(parsed.data.pin, envPin)) {
          res.status(401).json({ error: 'PIN atau kata sandi Admin tidak sesuai.' });
          return;
        }
        const token = signToken('admin', 'proctor-admin', 8 * 3600);
        res.json({ token });
        return;
      }

      const storedHash = await getAdminPinHash();
      if (!storedHash) {
        res.status(400).json({ error: 'PIN Admin belum diaktivasi. Silakan buat PIN pertama Anda.' });
        return;
      }

      if (!verifyPinHash(parsed.data.pin, storedHash)) {
        res.status(401).json({ error: 'PIN atau kata sandi Admin tidak sesuai.' });
        return;
      }

      const token = signToken('admin', 'proctor-admin', 8 * 3600);
      res.json({ token });
    })
  );

  app.post(
    '/api/admin/auth/change-pin',
    requireAdmin,
    asyncHandler(async (req, res) => {
      if (process.env.ADMIN_PIN?.trim()) {
        res.status(400).json({
          error: 'ADMIN_PIN diatur melalui Secrets/Environment server dan tidak dapat diubah dari antarmuka.',
        });
        return;
      }

      const schema = z.object({
        currentPin: z.string().min(1),
        newPin: z.string().trim().min(4, 'PIN baru minimal 4 karakter').max(64),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input PIN tidak valid.' });
        return;
      }

      const storedHash = await getAdminPinHash();
      if (storedHash && !verifyPinHash(parsed.data.currentPin, storedHash)) {
        res.status(401).json({ error: 'PIN lama tidak sesuai.' });
        return;
      }

      const nextHash = hashPin(parsed.data.newPin);
      await setAdminPinHash(nextHash);
      res.json({ success: true });
    })
  );

  // ========================
  // ADMIN PROTECTED ENDPOINTS
  // ========================
  app.put(
    '/api/admin/institution',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const isSafeUrl = (val: string | null | undefined) => {
        if (!val) return true;
        return val.startsWith('/') || val.startsWith('https://') || val.startsWith('http://');
      };
      const schema = z.object({
        schoolName: z.string().trim().min(2).max(120),
        logoUrl: z.string().trim().max(500).refine(isSafeUrl, 'URL logo tidak valid').nullable().optional(),
        academicYear: z.string().trim().min(4).max(32),
        examEventName: z.string().trim().min(2).max(120),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data profil sekolah tidak valid.' });
        return;
      }

      const { schoolName, logoUrl, academicYear, examEventName } = parsed.data;
      const updated = await updateInstitution({
        schoolName,
        logoUrl: logoUrl || null,
        academicYear,
        examEventName,
      });

      res.json(updated);
    })
  );

  app.put(
    '/api/admin/developer',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const isSafeUrl = (val: string | null | undefined) => {
        if (!val) return true;
        return val.startsWith('/') || val.startsWith('https://') || val.startsWith('http://');
      };
      const isSafeWebsite = (val: string | null | undefined) => {
        if (!val) return true;
        return val.startsWith('https://') || val.startsWith('http://');
      };
      const schema = z.object({
        fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
        roleTitle: z.string().trim().min(2, 'Peran / jabatan minimal 2 karakter').max(120),
        institution: z.string().trim().max(160).optional().default(''),
        email: z
          .string()
          .trim()
          .max(120)
          .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Format email tidak valid')
          .optional()
          .default(''),
        phone: z.string().trim().max(40).optional().default(''),
        websiteUrl: z
          .string()
          .trim()
          .max(300)
          .refine(isSafeWebsite, 'URL situs web harus diawali https:// atau http://')
          .optional()
          .default(''),
        bio: z.string().trim().max(1500).optional().default(''),
        photoUrl: z
          .string()
          .trim()
          .max(500)
          .refine(isSafeUrl, 'URL foto tidak valid')
          .nullable()
          .optional(),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data profil pengembang tidak valid.' });
        return;
      }

      const { fullName, roleTitle, institution, email, phone, websiteUrl, bio, photoUrl } = parsed.data;
      const saved = await updateDeveloperProfile({
        fullName,
        roleTitle,
        institution,
        email,
        phone,
        websiteUrl,
        bio,
        photoUrl: photoUrl || null,
      });

      res.json(saved);
    })
  );

  app.post('/api/admin/upload', requireAdmin, (req: Request, res: Response) => {
    upload.single('file')(req, res, async (err) => {
      try {
        if (err) {
          res.status(400).json({ error: err.message || 'Gagal mengunggah gambar.' });
          return;
        }
        if (!req.file) {
          res.status(400).json({ error: 'Tidak ada berkas gambar yang dikirim.' });
          return;
        }
        const ext = ALLOWED_IMAGE_MIME[req.file.mimetype];
        if (!ext) {
          res.status(400).json({ error: 'Tipe berkas tidak didukung.' });
          return;
        }

        const safeFilename = `${crypto.randomUUID()}${ext}`;

        // Utamakan Supabase Storage agar gambar permanen saat container deploy ulang
        const cloudUrl = await uploadImageToSupabaseStorage(
          req.file.buffer,
          req.file.mimetype,
          safeFilename
        );
        if (cloudUrl) {
          res.json({ url: cloudUrl, storage: 'supabase' });
          return;
        }

        // Fallback ke folder uploads lokal jika Supabase Storage belum aktif
        const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Lokasi penyimpanan tidak valid.' });
          return;
        }
        fs.writeFileSync(targetPath, req.file.buffer);
        res.json({ url: `/uploads/${safeFilename}`, storage: 'local' });
      } catch (uploadErr) {
        res.status(500).json({
          error: uploadErr instanceof Error ? uploadErr.message : 'Gagal menyimpan berkas gambar.',
        });
      }
    });
  });

  app.get(
    '/api/admin/dashboard',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json(await getAdminDashboard());
    })
  );

  // Participants CRUD & Bulk Import
  app.get(
    '/api/admin/participants',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json(await listParticipants());
    })
  );

  const participantSchema = z.object({
    examNumber: z.string().trim().min(1).max(40),
    fullName: z.string().trim().min(2).max(120),
    className: z.string().trim().min(1).max(40),
    isActive: z.boolean().optional(),
  });

  app.post(
    '/api/admin/participants',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = participantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data peserta tidak valid.' });
        return;
      }

      const created = await createParticipant(parsed.data);
      res.status(201).json(created);
    })
  );

  app.put(
    '/api/admin/participants/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = participantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data peserta tidak valid.' });
        return;
      }

      await updateParticipant(String(req.params.id), parsed.data);
      res.json({ success: true });
    })
  );

  app.delete(
    '/api/admin/participants/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteParticipant(String(req.params.id));
      res.json({ success: true });
    })
  );

  app.post(
    '/api/admin/participants/bulk',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const bulkSchema = z.object({
        rows: z
          .array(
            z.object({
              examNumber: z.string().trim().min(1),
              fullName: z.string().trim().min(1),
              className: z.string().trim().min(1),
            })
          )
          .min(1)
          .max(2000),
      });

      const parsed = bulkSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Format baris Excel tidak valid atau kosong.' });
        return;
      }

      res.json(await bulkUpsertParticipants(parsed.data.rows));
    })
  );

  // Exams CRUD
  app.get(
    '/api/admin/exams',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json(await listExams());
    })
  );

  const examSchema = z.object({
    title: z.string().trim().min(2).max(160),
    subjectName: z.string().trim().min(2).max(80),
    durationMinutes: z.number().int().min(5).max(300),
    passingGrade: z.number().min(0).max(100),
    isActive: z.boolean(),
    randomizeQuestions: z.boolean(),
    optionCount: z.union([z.literal(4), z.literal(5)]).optional().default(5),
  });

  app.post(
    '/api/admin/exams',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = examSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data ujian tidak valid.' });
        return;
      }

      res.status(201).json(await createExam(parsed.data));
    })
  );

  app.put(
    '/api/admin/exams/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = examSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data ujian tidak valid.' });
        return;
      }

      await updateExam(String(req.params.id), parsed.data);
      res.json({ success: true });
    })
  );

  app.delete(
    '/api/admin/exams/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteExam(String(req.params.id));
      res.json({ success: true });
    })
  );

  // Questions CRUD
  app.get(
    '/api/admin/questions',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      res.json(await listQuestions(examId));
    })
  );

  const safeImgUrl = z
    .string()
    .trim()
    .max(2048)
    .refine(
      (v) => v === '' || v.startsWith('/') || v.startsWith('https://') || v.startsWith('http://'),
      'URL gambar tidak valid'
    )
    .nullable()
    .optional();

  const questionSchema = z.object({
    examId: z.string().min(1),
    questionNumber: z.number().int().min(1),
    questionText: z.string().trim().min(1, 'Teks soal wajib diisi'),
    imageUrl: safeImgUrl,
    optionA: z.string().trim().min(1, 'Opsi A wajib diisi'),
    optionB: z.string().trim().min(1, 'Opsi B wajib diisi'),
    optionC: z.string().trim().min(1, 'Opsi C wajib diisi'),
    optionD: z.string().trim().optional().default(''),
    optionE: z.string().trim().optional().default(''),
    optionAImage: safeImgUrl,
    optionBImage: safeImgUrl,
    optionCImage: safeImgUrl,
    optionDImage: safeImgUrl,
    optionEImage: safeImgUrl,
    optionCount: z.union([z.literal(4), z.literal(5)]).optional(),
    correctAnswer: z.enum(['A', 'B', 'C', 'D', 'E']),
    scoreWeight: z.number().min(0.5).max(1000),
  });

  function normalizeAndValidateQuestionPayload(d: z.infer<typeof questionSchema>) {
    const effectiveOptionCount: OptionCount =
      d.optionCount ??
      inferQuestionOptionCount({
        option_d: d.optionD,
        option_d_image: d.optionDImage,
        option_e: d.optionE,
        option_e_image: d.optionEImage,
      });

    if (effectiveOptionCount >= 4 && !d.optionD && !d.optionDImage) {
      return { error: 'Opsi D wajib diisi untuk soal dengan 4 atau 5 pilihan.' as const };
    }
    if (effectiveOptionCount === 5 && !d.optionE && !d.optionEImage) {
      return { error: 'Opsi E wajib diisi untuk soal dengan 5 pilihan.' as const };
    }

    const allowedKeys = getAllowedOptionKeys(effectiveOptionCount);
    if (!allowedKeys.includes(d.correctAnswer)) {
      return {
        error: `Kunci jawaban "${d.correctAnswer}" tidak tersedia untuk soal ${effectiveOptionCount} pilihan (A–${allowedKeys[allowedKeys.length - 1]}).`,
      };
    }

    return {
      effectiveOptionCount,
      optionD: effectiveOptionCount >= 4 ? d.optionD : '',
      optionE: effectiveOptionCount === 5 ? d.optionE : '',
      optionDImage: effectiveOptionCount >= 4 ? d.optionDImage || null : null,
      optionEImage: effectiveOptionCount === 5 ? d.optionEImage || null : null,
    };
  }

  app.post(
    '/api/admin/questions',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = questionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data soal tidak valid.' });
        return;
      }

      const d = parsed.data;
      const normalized = normalizeAndValidateQuestionPayload(d);
      if ('error' in normalized) {
        res.status(400).json({ error: normalized.error });
        return;
      }

      const created = await createQuestion({
        examId: d.examId,
        questionNumber: d.questionNumber,
        questionText: d.questionText,
        imageUrl: d.imageUrl || null,
        optionA: d.optionA,
        optionB: d.optionB,
        optionC: d.optionC,
        optionD: normalized.optionD,
        optionE: normalized.optionE,
        optionAImage: d.optionAImage || null,
        optionBImage: d.optionBImage || null,
        optionCImage: d.optionCImage || null,
        optionDImage: normalized.optionDImage,
        optionEImage: normalized.optionEImage,
        correctAnswer: d.correctAnswer,
        scoreWeight: d.scoreWeight,
        optionCount: normalized.effectiveOptionCount,
      });

      res.status(201).json(created);
    })
  );

  app.put(
    '/api/admin/questions/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = questionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data soal tidak valid.' });
        return;
      }

      const d = parsed.data;
      const normalized = normalizeAndValidateQuestionPayload(d);
      if ('error' in normalized) {
        res.status(400).json({ error: normalized.error });
        return;
      }

      await updateQuestion(String(req.params.id), {
        examId: d.examId,
        questionNumber: d.questionNumber,
        questionText: d.questionText,
        imageUrl: d.imageUrl || null,
        optionA: d.optionA,
        optionB: d.optionB,
        optionC: d.optionC,
        optionD: normalized.optionD,
        optionE: normalized.optionE,
        optionAImage: d.optionAImage || null,
        optionBImage: d.optionBImage || null,
        optionCImage: d.optionCImage || null,
        optionDImage: normalized.optionDImage,
        optionEImage: normalized.optionEImage,
        correctAnswer: d.correctAnswer,
        scoreWeight: d.scoreWeight,
      });

      res.json({ success: true });
    })
  );

  app.delete(
    '/api/admin/questions/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteQuestion(String(req.params.id));
      res.json({ success: true });
    })
  );

  // Results & Proctor Sessions
  app.get(
    '/api/admin/results',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      res.json(await listResults(examId));
    })
  );

  app.get(
    '/api/admin/sessions',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      res.json(await listSessions(examId));
    })
  );

  app.post(
    '/api/admin/sessions/:sessionId/reset',
    requireAdmin,
    asyncHandler(async (req, res) => {
      await resetSession(String(req.params.sessionId));
      res.json({ success: true });
    })
  );

  // ========================
  // DATABASE & SUPABASE INTEGRATION ENDPOINTS
  // ========================
  app.get('/api/admin/supabase/status', requireAdmin, (_req: Request, res: Response) => {
    const row = getLocalSupabaseSettings();
    const directCtx = getDirectSupabaseContext();

    const envUrl = normalizeSecretValue(process.env.SUPABASE_URL);
    const envAnonKey = normalizeSecretValue(process.env.SUPABASE_ANON_KEY);
    const envServiceRoleKey = normalizeSecretValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const effectiveUrl = envUrl || row?.project_url || '';

    let safeOrigin: string | null = null;
    try {
      safeOrigin = validateSupabaseProjectUrl(effectiveUrl);
    } catch {
      safeOrigin = null;
    }

    res.json({
      activeMode: directCtx.active ? 'supabase' : 'sqlite',
      projectUrl: effectiveUrl,
      storageBucket: row?.storage_bucket || 'cbt-assets',
      syncEnabled: directCtx.active || Boolean(row?.sync_enabled),
      lastSyncAt: row?.last_sync_at || null,
      lastSyncStatus: row?.last_sync_status || null,
      envConfigured: {
        hasEnvUrl: Boolean(envUrl),
        hasEnvAnonKey: Boolean(envAnonKey),
        hasEnvServiceRoleKey: Boolean(envServiceRoleKey),
      },
      keyDiagnostics: {
        anon: describeKeySafe(envAnonKey, 'anon', safeOrigin),
        serviceRole: describeKeySafe(envServiceRoleKey, 'service_role', safeOrigin),
      },
    });
  });

  app.put('/api/admin/supabase/config', requireAdmin, (req: Request, res: Response) => {
    const schema = z.object({
      projectUrl: z.string().trim().max(300),
      storageBucket: z
        .string()
        .trim()
        .min(2, 'Nama bucket minimal 2 karakter')
        .max(64)
        .regex(/^[a-z0-9-_]+$/, 'Nama bucket hanya boleh huruf kecil, angka, tanda hubung, atau garis bawah'),
      syncEnabled: z.boolean(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Konfigurasi Supabase tidak valid.' });
      return;
    }

    let safeOrigin = '';
    try {
      safeOrigin = validateSupabaseProjectUrl(parsed.data.projectUrl) || '';
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'URL Supabase tidak valid.' });
      return;
    }

    db.prepare(`
      UPDATE supabase_settings
      SET project_url = ?, storage_bucket = ?, sync_enabled = ?
      WHERE id = 1
    `).run(safeOrigin, parsed.data.storageBucket, parsed.data.syncEnabled ? 1 : 0);

    res.json({
      projectUrl: safeOrigin,
      storageBucket: parsed.data.storageBucket,
      syncEnabled: parsed.data.syncEnabled,
    });
  });

  app.post('/api/admin/supabase/test', requireAdmin, async (_req: Request, res: Response) => {
    const row = getLocalSupabaseSettings();
    const rawUrl = normalizeSecretValue(process.env.SUPABASE_URL) || row?.project_url || '';
    const bucket = row?.storage_bucket || 'cbt-assets';
    const serviceKey = normalizeSecretValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const anonKey = normalizeSecretValue(process.env.SUPABASE_ANON_KEY);
    const apiKey = serviceKey || anonKey;

    let safeOrigin: string | null = null;
    try {
      safeOrigin = validateSupabaseProjectUrl(rawUrl);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'URL Supabase tidak valid.' });
      return;
    }

    if (!safeOrigin) {
      res.status(400).json({
        error: 'Project URL Supabase belum diisi. Masukkan URL proyek (https://xxxx.supabase.co) lalu simpan konfigurasi.',
      });
      return;
    }

    if (!apiKey) {
      res.status(400).json({
        error: 'Kunci API Supabase (SUPABASE_SERVICE_ROLE_KEY atau SUPABASE_ANON_KEY) belum diatur di environment server / Secrets.',
      });
      return;
    }

    try {
      const supabase = createServerSupabaseClient(safeOrigin, apiKey);
      const restResult = await supabase.from('institution_settings').select('id').limit(1);

      const restStatus = restResult.status || (restResult.error ? 500 : 200);
      const restOk = !restResult.error;
      let tablesReady = restOk;
      let restDetail = restOk
        ? 'Tabel skema CBT terdeteksi dan mode database langsung aktif.'
        : `REST API merespons HTTP ${restStatus}.`;

      const errMsg = restResult.error?.message || '';
      const errHint = (restResult.error as { hint?: string } | null)?.hint || '';
      const errCode = restResult.error?.code || '';
      const isAuthFailure =
        restStatus === 401 ||
        restStatus === 403 ||
        /invalid api key|jwt|unauthorized/i.test(errMsg);

      if (!restOk) {
        if (
          restStatus === 404 ||
          errCode === '42P01' ||
          errCode === 'PGRST205' ||
          errMsg.includes('relation') ||
          errMsg.includes('Could not find the table')
        ) {
          tablesReady = false;
          restDetail =
            'Koneksi ke Supabase berhasil, namun tabel CBT belum dibuat. Jalankan skrip SQL dari menu Cetak Biru PRD & SQL.';
        } else if (isAuthFailure) {
          const compatHint = inspectSupabaseKeyCompatibility(apiKey, safeOrigin);
          if (compatHint) {
            restDetail = compatHint;
          } else {
            let anonWorks = false;
            if (serviceKey && anonKey && serviceKey !== anonKey) {
              const anonClient = createServerSupabaseClient(safeOrigin, anonKey);
              const anonProbe = await anonClient.from('institution_settings').select('id').limit(1);
              anonWorks =
                !anonProbe.error ||
                anonProbe.status === 404 ||
                anonProbe.error.code === '42P01' ||
                anonProbe.error.code === 'PGRST205' ||
                anonProbe.error.message.includes('Could not find the table');
            }
            if (anonWorks) {
              restDetail =
                'SUPABASE_ANON_KEY valid, namun SUPABASE_SERVICE_ROLE_KEY ditolak oleh Supabase. Periksa kembali Secret key (sb_secret_...) / legacy service_role key di Secrets.';
            } else {
              const detailText = `${errMsg}${errHint ? ` (${errHint})` : ''}`.trim();
              restDetail = `Autentikasi kunci API ditolak oleh Supabase (HTTP ${restStatus}${detailText ? `: ${detailText}` : ''}). Pastikan SUPABASE_SERVICE_ROLE_KEY dan SUPABASE_ANON_KEY valid untuk proyek ${new URL(safeOrigin).hostname}.`;
            }
          }
        } else if (errMsg) {
          restDetail = `REST API merespons HTTP ${restStatus}: ${errMsg}`;
        }
      }

      let bucketReady = false;
      let bucketDetail = 'Belum diperiksa.';
      if (serviceKey) {
        const roleIssue = checkServiceKeyRole(serviceKey);
        if (roleIssue) {
          bucketDetail = roleIssue;
        } else {
          const srvClient = createServerSupabaseClient(safeOrigin, serviceKey);
          const { data: bucketData, error: bucketError } = await srvClient.storage.getBucket(bucket);
          if (!bucketError && bucketData) {
            bucketReady = true;
            bucketDetail = `Storage bucket "${bucket}" tersedia (${bucketData.public ? 'Public' : 'Private'}).`;
          } else {
            const bMsg = bucketError?.message || '';
            if (/not found/i.test(bMsg)) {
              bucketDetail = `Storage bucket "${bucket}" belum ditemukan. Buat bucket "${bucket}" (Public) di menu Storage Supabase atau jalankan skrip SQL.`;
            } else if (/unauthorized|invalid|jwt|api key|forbidden/i.test(bMsg)) {
              bucketDetail = `Autentikasi Storage ditolak (${bMsg}). Pastikan SUPABASE_SERVICE_ROLE_KEY benar (sb_secret_... atau legacy service_role).`;
            } else {
              bucketDetail = `Gagal memeriksa bucket "${bucket}": ${bMsg || 'Tidak diketahui'}.`;
            }
          }
        }
      } else {
        bucketDetail = 'Pemeriksaan bucket membutuhkan SUPABASE_SERVICE_ROLE_KEY di Secrets server.';
      }

      res.json({
        connected: !isAuthFailure && restStatus < 500,
        tablesReady,
        bucketReady,
        httpStatus: restStatus,
        restDetail,
        bucketDetail,
      });
    } catch (err) {
      res.status(502).json({
        error: `Gagal menghubungi server Supabase: ${err instanceof Error ? err.message : 'Timeout jaringan'}`,
      });
    }
  });

  // Salin data lokal ke Supabase (hanya upsert aman, TIDAK PERNAH menghapus data cloud)
  app.post('/api/admin/supabase/sync', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pushLocalDataToSupabaseNonDestructive();
      res.json(result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menyalin data lokal ke Supabase.';
      db.prepare('UPDATE supabase_settings SET last_sync_at = ?, last_sync_status = ? WHERE id = 1').run(
        new Date().toISOString(),
        `Gagal: ${errMsg}`
      );
      if (err instanceof StoreHttpError) {
        res.status(err.status).json({ error: errMsg });
        return;
      }
      res.status(502).json({ error: errMsg });
    }
  });

  // ========================
  // VITE / STATIC SERVING
  // ========================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const ctx = getDirectSupabaseContext();
    console.log(
      `MadrasahCBT server listening on http://0.0.0.0:${PORT} [DB mode: ${ctx.active ? 'supabase-direct' : 'sqlite-fallback'}]`
    );
  });
}

startServer();
