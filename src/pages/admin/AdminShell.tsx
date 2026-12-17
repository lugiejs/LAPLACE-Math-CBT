import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  FileQuestion,
  BarChart3,
  RotateCcw,
  LogOut,
  Menu,
  X,
  ExternalLink,
  BookMarked,
  Database,
  Code2,
} from 'lucide-react';
import type { DeveloperProfile, InstitutionInfo } from '../../types/cbt';
import { ThemeToggleButton } from '../../components/cbt/ThemeToggleButton';
import { AdminDashboardTab } from './AdminDashboardTab';
import { AdminParticipantsTab } from './AdminParticipantsTab';
import { AdminExamsTab } from './AdminExamsTab';
import { AdminQuestionsTab } from './AdminQuestionsTab';
import { AdminResultsTab } from './AdminResultsTab';
import { AdminResetTab } from './AdminResetTab';
import { AdminBlueprintTab } from './AdminBlueprintTab';
import { AdminSupabaseTab } from './AdminSupabaseTab';
import { AdminDeveloperTab } from './AdminDeveloperTab';

type AdminTabKey =
  | 'dashboard'
  | 'participants'
  | 'exams'
  | 'questions'
  | 'results'
  | 'reset'
  | 'supabase'
  | 'blueprint'
  | 'developer';

interface AdminShellProps {
  adminToken: string;
  institution: InstitutionInfo;
  developer: DeveloperProfile;
  onInstitutionUpdated: (next: InstitutionInfo) => void;
  onDeveloperUpdated: (next: DeveloperProfile) => void;
  onLogout: () => void;
  onSwitchToStudentPortal: () => void;
}

export const AdminShell: React.FC<AdminShellProps> = ({
  adminToken,
  institution,
  developer,
  onInstitutionUpdated,
  onDeveloperUpdated,
  onLogout,
  onSwitchToStudentPortal,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabKey>('dashboard');
  const [preselectedExamId, setPreselectedExamId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ key: AdminTabKey; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Dashboard & Sekolah', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'participants', label: 'Peserta Ujian', icon: <Users className="w-4 h-4" /> },
    { key: 'exams', label: 'Jadwal Ujian', icon: <CalendarClock className="w-4 h-4" /> },
    { key: 'questions', label: 'Bank Soal', icon: <FileQuestion className="w-4 h-4" /> },
    { key: 'results', label: 'Rekap Nilai', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'reset', label: 'Reset Sesi Peserta', icon: <RotateCcw className="w-4 h-4" /> },
    { key: 'supabase', label: 'Integrasi Database', icon: <Database className="w-4 h-4" /> },
    { key: 'blueprint', label: 'Cetak Biru PRD & SQL', icon: <BookMarked className="w-4 h-4" /> },
    { key: 'developer', label: 'Profil Pengembang', icon: <Code2 className="w-4 h-4" /> },
  ];

  const handleManageQuestionsForExam = (examId: string) => {
    setPreselectedExamId(examId);
    setActiveTab('questions');
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
          {institution.logoUrl ? (
            <img
              src={institution.logoUrl}
              alt={institution.schoolName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain p-0.5"
            />
          ) : (
            <LayoutDashboard className="w-5 h-5 text-emerald-700" />
          )}
        </div>
        <div className="min-w-0">
          <p className="font-display font-bold text-sm text-slate-900 truncate">
            {institution.schoolName}
          </p>
          <p className="text-[11px] text-slate-500 truncate">Panel Proktor &amp; Admin</p>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab(item.key);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1.5">
        <button
          type="button"
          onClick={onSwitchToStudentPortal}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span>Portal Login Peserta</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Keluar dari Admin</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 h-14 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700"
              aria-label="Buka menu admin"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm text-slate-500 truncate">
              {institution.examEventName} · {institution.academicYear}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggleButton compact />
            <button
              type="button"
              onClick={onLogout}
              className="text-xs font-semibold text-slate-700 hover:text-red-700 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <AdminDashboardTab
              adminToken={adminToken}
              institution={institution}
              onInstitutionUpdated={onInstitutionUpdated}
            />
          )}
          {activeTab === 'participants' && <AdminParticipantsTab adminToken={adminToken} />}
          {activeTab === 'exams' && (
            <AdminExamsTab
              adminToken={adminToken}
              onManageQuestionsForExam={handleManageQuestionsForExam}
            />
          )}
          {activeTab === 'questions' && (
            <AdminQuestionsTab adminToken={adminToken} initialExamId={preselectedExamId} />
          )}
          {activeTab === 'results' && (
            <AdminResultsTab adminToken={adminToken} institution={institution} />
          )}
          {activeTab === 'reset' && <AdminResetTab adminToken={adminToken} />}
          {activeTab === 'supabase' && (
            <AdminSupabaseTab
              adminToken={adminToken}
              onOpenSqlBlueprint={() => setActiveTab('blueprint')}
            />
          )}
          {activeTab === 'blueprint' && <AdminBlueprintTab institution={institution} />}
          {activeTab === 'developer' && (
            <AdminDeveloperTab
              adminToken={adminToken}
              developer={developer}
              onDeveloperUpdated={onDeveloperUpdated}
            />
          )}
        </main>
      </div>

      {/* Sidebar Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 lg:hidden flex">
          <div className="w-72 bg-white h-full relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}
    </div>
  );
};
