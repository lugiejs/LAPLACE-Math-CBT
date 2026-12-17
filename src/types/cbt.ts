export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E';
export type OptionCount = 4 | 5;

export interface InstitutionInfo {
  schoolName: string;
  logoUrl: string | null;
  academicYear: string;
  examEventName: string;
}

export interface DeveloperProfile {
  fullName: string;
  roleTitle: string;
  institution: string;
  email: string;
  phone: string;
  websiteUrl: string;
  bio: string;
  photoUrl: string | null;
}

export interface PublicExam {
  id: string;
  title: string;
  subjectName: string;
  durationMinutes: number;
  passingGrade: number;
  randomizeQuestions: boolean;
  optionCount: OptionCount;
  questionCount: number;
}

export interface StudentQuestion {
  id: string;
  displayNumber: number;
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
  optionCount?: OptionCount;
  scoreWeight: number;
}

export interface StudentAnswerItem {
  questionId: string;
  selectedOption: OptionKey | null;
  isDoubtful: boolean;
}

export interface StudentSessionPayload {
  sessionToken: string;
  session: {
    id: string;
    examId: string;
    examTitle: string;
    subjectName: string;
    durationMinutes: number;
    passingGrade: number;
    startTime: string;
    expiresAt: string;
    violationsCount: number;
    resumed: boolean;
  };
  participant: {
    id: string;
    examNumber: string;
    fullName: string;
    className: string;
  };
  questions: StudentQuestion[];
  answers: StudentAnswerItem[];
  serverTimeMs: number;
}

export interface ExamResultSummary {
  totalQuestions: number;
  totalCorrect: number;
  totalWrong: number;
  totalEmpty: number;
  finalScore: number;
  passingGrade: number;
  passingStatus: 'Lulus' | 'Belum Tuntas';
  completionStatus: string;
  completedAt: string;
  examTitle: string;
  subjectName: string;
  participant: {
    examNumber: string;
    fullName: string;
    className: string;
  };
  institution: InstitutionInfo;
}

export interface AdminDashboardStats {
  totalParticipants: number;
  totalExams: number;
  activeExams: number;
  totalQuestions: number;
  inProgressCount: number;
  completedCount: number;
  lockedCount: number;
  notStartedCount: number;
  averageScore: number;
}

export interface AdminLiveSession {
  id: string;
  status: 'in_progress' | 'completed' | 'locked_cheating';
  violationsCount: number;
  startTime: string;
  expiresAt: string;
  ipAddress: string;
  examNumber: string;
  fullName: string;
  className: string;
  examTitle: string;
  subjectName: string;
  answeredCount: number;
  totalQuestions: number;
}

export interface AdminParticipant {
  id: string;
  examNumber: string;
  fullName: string;
  className: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdminExam {
  id: string;
  title: string;
  subjectName: string;
  durationMinutes: number;
  passingGrade: number;
  isActive: boolean;
  randomizeQuestions: boolean;
  optionCount: OptionCount;
  questionCount: number;
  completedCount: number;
  createdAt: string;
}

export interface AdminQuestion {
  id: string;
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
  optionCount?: OptionCount;
  correctAnswer: OptionKey;
  scoreWeight: number;
}

export interface AdminResultRow {
  id: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  passingGrade: number;
  participantId: string;
  examNumber: string;
  fullName: string;
  className: string;
  totalCorrect: number;
  totalWrong: number;
  totalEmpty: number;
  finalScore: number;
  passingStatus: string;
  completionStatus: string;
  violationsCount: number;
  completedAt: string;
}

export interface AdminSessionRow {
  id: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  participantId: string;
  examNumber: string;
  fullName: string;
  className: string;
  status: 'in_progress' | 'completed' | 'locked_cheating';
  violationsCount: number;
  violationLogs: Array<{ at: string; reason: string; durationSeconds?: number }>;
  startTime: string;
  endTime: string | null;
  expiresAt: string;
  ipAddress: string;
  finalScore: number | null;
  completionStatus: string | null;
}
