import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Code2,
  Globe,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import type { DeveloperProfile, InstitutionInfo } from '../types/cbt';
import { ThemeToggleButton } from '../components/cbt/ThemeToggleButton';

interface DeveloperProfilePageProps {
  institution: InstitutionInfo;
  developer: DeveloperProfile;
  onBackToPortal: () => void;
  onNavigateAdmin: () => void;
}

export const DeveloperProfilePage: React.FC<DeveloperProfilePageProps> = ({
  institution,
  developer,
  onBackToPortal,
  onNavigateAdmin,
}) => {
  const [imgBroken, setImgBroken] = useState(false);

  const safeWebsite =
    developer.websiteUrl &&
    (developer.websiteUrl.startsWith('https://') || developer.websiteUrl.startsWith('http://'))
      ? developer.websiteUrl
      : '';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Portal Peserta</span>
            </button>
            <div className="hidden sm:block h-5 w-px bg-slate-200 shrink-0" />
            <span className="hidden sm:inline font-display font-bold text-base text-slate-900 truncate">
              Profil Pengembang
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeToggleButton compact />
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-slate-600" />
              <span>Panel Proktor</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Informasi Pembuat Aplikasi Ujian
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 tracking-tight">
            Profil Pengembang Web Ujian
          </h1>
          <p className="text-sm text-slate-600">
            Sistem ujian berbasis komputer yang digunakan pada {institution.schoolName} ({institution.examEventName}).
          </p>
        </div>

        {/* Kartu Profil Utama */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 pb-6 border-b border-slate-100">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
              {developer.photoUrl && !imgBroken ? (
                <img
                  src={developer.photoUrl}
                  alt={developer.fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setImgBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserRound className="w-10 h-10 text-emerald-700" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                <Code2 className="w-3.5 h-3.5" />
                <span>{developer.roleTitle}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900">
                {developer.fullName}
              </h2>
              {developer.institution && (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{developer.institution}</span>
                </div>
              )}
            </div>
          </div>

          {/* Deskripsi / Bio */}
          {developer.bio && (
            <div className="py-6 border-b border-slate-100">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Tentang Pengembang & Sistem
              </h3>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {developer.bio}
              </p>
            </div>
          )}

          {/* Kontak & Tautan */}
          <div className="pt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Mail className="w-3.5 h-3.5 text-emerald-700" />
                <span>Email</span>
              </div>
              {developer.email ? (
                <a
                  href={`mailto:${developer.email}`}
                  className="block text-sm font-medium text-slate-900 hover:text-emerald-700 break-all"
                >
                  {developer.email}
                </a>
              ) : (
                <p className="text-sm text-slate-500">Belum dicantumkan</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Phone className="w-3.5 h-3.5 text-emerald-700" />
                <span>Telepon / WhatsApp</span>
              </div>
              {developer.phone ? (
                <p className="text-sm font-medium text-slate-900 tabular-nums">
                  {developer.phone}
                </p>
              ) : (
                <p className="text-sm text-slate-500">Belum dicantumkan</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Globe className="w-3.5 h-3.5 text-emerald-700" />
                <span>Situs Web / Portofolio</span>
              </div>
              {safeWebsite ? (
                <a
                  href={safeWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-sm font-medium text-emerald-700 hover:underline break-all"
                >
                  {safeWebsite}
                </a>
              ) : (
                <p className="text-sm text-slate-500">Belum dicantumkan</p>
              )}
            </div>
          </div>
        </section>

        {/* Catatan Keandalan Sistem */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex items-start gap-3.5">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">
              Dukungan Teknis & Pemeliharaan Sistem
            </p>
            <p>
              Apabila mengalami kendala teknis saat pelaksanaan ujian, silakan hubungi pengawas ruang atau proktor ujian melalui Panel Proktor maupun kontak pengembang di atas.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
