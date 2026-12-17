/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  DeveloperProfile,
  ExamResultSummary,
  InstitutionInfo,
  PublicExam,
  StudentSessionPayload,
} from './types/cbt';
import { ThemeProvider } from './lib/theme';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { ExamWorkspacePage } from './pages/ExamWorkspacePage';
import { ExamCompletedPage } from './pages/ExamCompletedPage';
import { DeveloperProfilePage } from './pages/DeveloperProfilePage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminShell } from './pages/admin/AdminShell';

type AppRoute =
  | 'student-login'
  | 'student-exam'
  | 'student-done'
  | 'developer-profile'
  | 'admin-login'
  | 'admin-dashboard';

const PUBLIC_CACHE_KEY = 'madrasahcbt:public_bootstrap_v1';

interface PublicBootstrapCache {
  institution?: InstitutionInfo;
  developerProfile?: DeveloperProfile;
  publicExams?: PublicExam[];
}

function readPublicCache(): PublicBootstrapCache | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicBootstrapCache;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writePublicCache(patch: PublicBootstrapCache): void {
  try {
    const current = readPublicCache() || {};
    window.localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Abaikan jika storage penuh / diblokir browser
  }
}

const DEFAULT_INSTITUTION: InstitutionInfo = {
  schoolName: 'MAN 1 Kota Bandung',
  logoUrl: '/src/assets/images/school_crest_logo_1797471608425.jpg',
  academicYear: '2025/2026',
  examEventName: 'Asesmen Madrasah Berbasis Komputer 2026',
};

const DEFAULT_DEVELOPER: DeveloperProfile = {
  fullName: 'Pengembang Sistem CBT',
  roleTitle: 'Web Developer & Administrator Sistem Ujian',
  institution: 'Tim Pengembang Aplikasi Pendidikan',
  email: '',
  phone: '',
  websiteUrl: '',
  bio: 'Merancang dan mengembangkan sistem ujian berbasis komputer (CBT) yang ringan, aman dari kecurangan, serta mendukung rumus matematika KaTeX, tabel, dan gambar ilustrasi.',
  photoUrl: '/favicon.jpg',
};

function AppContent() {
  const [initialCache] = useState<PublicBootstrapCache | null>(() => readPublicCache());
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(() => !initialCache?.institution);
  const [route, setRoute] = useState<AppRoute>('student-login');
  const [institution, setInstitution] = useState<InstitutionInfo>(
    () => initialCache?.institution || DEFAULT_INSTITUTION
  );
  const [developerProfile, setDeveloperProfile] = useState<DeveloperProfile>(
    () => initialCache?.developerProfile || DEFAULT_DEVELOPER
  );
  const [publicExams, setPublicExams] = useState<PublicExam[]>(
    () => initialCache?.publicExams || []
  );
  const [studentSession, setStudentSession] = useState<StudentSessionPayload | null>(null);
  const [examResult, setExamResult] = useState<ExamResultSummary | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [abortedNotice, setAbortedNotice] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [instRes, devRes, examsRes] = await Promise.all([
        fetch('/api/public/institution', { cache: 'no-store' }),
        fetch('/api/public/developer', { cache: 'no-store' }),
        fetch('/api/public/exams', { cache: 'no-store' }),
      ]);

      const nextCache: PublicBootstrapCache = {};
      if (instRes.ok) {
        const instData = (await instRes.json()) as InstitutionInfo;
        setInstitution(instData);
        nextCache.institution = instData;
      }
      if (devRes.ok) {
        const devData = (await devRes.json()) as DeveloperProfile;
        setDeveloperProfile(devData);
        nextCache.developerProfile = devData;
      }
      if (examsRes.ok) {
        const examsData = (await examsRes.json()) as PublicExam[];
        setPublicExams(examsData);
        nextCache.publicExams = examsData;
      }
      if (Object.keys(nextCache).length > 0) {
        writePublicCache(nextCache);
      }
    } catch {
      // Gunakan data cache / fallback default jika server tidak terjangkau
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  const handleStartStudentSession = (payload: StudentSessionPayload) => {
    setAbortedNotice(null);
    setExamResult(null);
    setStudentSession(payload);
    setRoute('student-exam');
  };

  const handleExamFinished = (result: ExamResultSummary) => {
    setStudentSession(null);
    setExamResult(result);
    setRoute('student-done');
  };

  const handleSessionAborted = (reason: string) => {
    setStudentSession(null);
    setAbortedNotice(reason);
    setRoute('student-login');
    loadPublicData();
  };

  const handleStudentLogout = () => {
    setStudentSession(null);
    setExamResult(null);
    setRoute('student-login');
    loadPublicData();
  };

  const handleNavigateAdmin = () => {
    if (adminToken) {
      setRoute('admin-dashboard');
    } else {
      setRoute('admin-login');
    }
  };

  const handleAdminAuthenticated = (token: string) => {
    setAdminToken(token);
    setRoute('admin-dashboard');
  };

  const handleAdminLogout = () => {
    setAdminToken(null);
    setRoute('student-login');
    loadPublicData();
  };

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-600 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">Memuat portal ujian...</p>
      </div>
    );
  }

  if (route === 'student-exam' && studentSession) {
    return (
      <ExamWorkspacePage
        sessionPayload={studentSession}
        onExamFinished={handleExamFinished}
        onSessionAborted={handleSessionAborted}
      />
    );
  }

  if (route === 'student-done' && examResult) {
    return <ExamCompletedPage result={examResult} onLogout={handleStudentLogout} />;
  }

  if (route === 'developer-profile') {
    return (
      <DeveloperProfilePage
        institution={institution}
        developer={developerProfile}
        onBackToPortal={() => {
          setRoute('student-login');
          loadPublicData();
        }}
        onNavigateAdmin={handleNavigateAdmin}
      />
    );
  }

  if (route === 'admin-login') {
    return (
      <AdminLoginPage
        institution={institution}
        onAuthenticated={handleAdminAuthenticated}
        onBackToStudent={() => {
          setRoute('student-login');
          loadPublicData();
        }}
      />
    );
  }

  if (route === 'admin-dashboard' && adminToken) {
    return (
      <AdminShell
        adminToken={adminToken}
        institution={institution}
        developer={developerProfile}
        onInstitutionUpdated={(next) => {
          setInstitution(next);
          writePublicCache({ institution: next });
        }}
        onDeveloperUpdated={(next) => {
          setDeveloperProfile(next);
          writePublicCache({ developerProfile: next });
        }}
        onLogout={handleAdminLogout}
        onSwitchToStudentPortal={() => {
          setRoute('student-login');
          loadPublicData();
        }}
      />
    );
  }

  return (
    <>
      {abortedNotice && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs font-medium px-4 py-2 text-center">
          {abortedNotice}
        </div>
      )}
      <StudentLoginPage
        institution={institution}
        exams={publicExams}
        onStartSession={handleStartStudentSession}
        onNavigateAdmin={handleNavigateAdmin}
        onNavigateDeveloper={() => setRoute('developer-profile')}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
