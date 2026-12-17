/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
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
  const [route, setRoute] = useState<AppRoute>('student-login');
  const [institution, setInstitution] = useState<InstitutionInfo>(DEFAULT_INSTITUTION);
  const [developerProfile, setDeveloperProfile] = useState<DeveloperProfile>(DEFAULT_DEVELOPER);
  const [publicExams, setPublicExams] = useState<PublicExam[]>([]);
  const [studentSession, setStudentSession] = useState<StudentSessionPayload | null>(null);
  const [examResult, setExamResult] = useState<ExamResultSummary | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [abortedNotice, setAbortedNotice] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [instRes, devRes, examsRes] = await Promise.all([
        fetch('/api/public/institution'),
        fetch('/api/public/developer'),
        fetch('/api/public/exams'),
      ]);
      if (instRes.ok) {
        setInstitution(await instRes.json());
      }
      if (devRes.ok) {
        setDeveloperProfile(await devRes.json());
      }
      if (examsRes.ok) {
        setPublicExams(await examsRes.json());
      }
    } catch {
      // Gunakan fallback default jika server sedang restart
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
        onInstitutionUpdated={(next) => setInstitution(next)}
        onDeveloperUpdated={(next) => setDeveloperProfile(next)}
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
