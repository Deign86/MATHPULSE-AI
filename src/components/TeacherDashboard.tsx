import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { Virtuoso } from 'react-virtuoso';
import AppLoadingScreen from './AppLoadingScreen';
import {
  Users, TrendingUp, AlertTriangle, Calendar,
  CheckCircle, BarChart3, Clock, AlertCircle, ChevronRight, Menu, X,
  FileText, Target, Zap, FileSpreadsheet,
  Video, ClipboardCheck, Info, Bell, Search, LayoutDashboard, Database, BookOpen,
  ChevronLeft, ChevronDown, Download, Send, Edit3, Save, Sparkles, Activity, MoreHorizontal, ArrowLeft, Bot, RefreshCw, PenTool, ListChecks, Award, CalendarPlus, Printer, Play, CheckCircle2, Wand2, Library, Plus, BadgeCheck,
  User as UserIcon, Settings as SettingsIcon, LogOut as LogOutIcon, ArrowUpRight,
  Trash2, Loader2, CircleHelp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Skeleton as BoneSkeleton } from 'boneyard-js/react';
import { z } from 'zod';
import { Button } from './ui/button';
import { Input } from './ui/input';
import ConfirmModal from './ConfirmModal';
import { CreateClassModal } from './CreateClassModal';
import { AddStudentsModal } from './AddStudentsModal';
import { NotificationBell } from '@/features/notifications';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './ui/dropdown-menu';
import UserAvatar from './UserAvatar';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { GuidedTour, type TourStep } from './onboarding/GuidedTour';
import { teacherPageTour, teacherTourPages, teacherTourSteps } from './onboarding/teacherTourSteps';
import { PageGuideConfirm } from './onboarding/PageGuideConfirm';
import { FirstUseGuidePrompt } from './onboarding/FirstUseGuidePrompt';
import { useOnboardingTour } from '../hooks/useOnboardingTour';
import {
  getClassAnalytics,
  refreshClassInsights,
  type ClassAnalyticsReport,
} from '../services/classAnalyticsService';
import { getUserProgress } from '../services/progressService';
import {
  getInterventionPlan,
  generateInterventionPlan,
  assignLearningPathAsModule,
  revokeAssignedModules,
  getAssignedModuleIds,
  type InterventionPlan,
} from '../services/interventionService';
import { InterventionStepGuide } from './InterventionStepGuide';
import { normalizeTopicDisplay } from '../config/subjects';
import { latexToPlainText } from '../utils/latexToPlainText';
import { RiskBadge } from './risk/RiskBadge';
import { InterventionChecklistPanel } from './risk/InterventionChecklistPanel';
import { AssignTaskPanel } from './teacher/AssignTaskPanel';
import { getRiskOverrides, setRiskOverride, type RiskLevel } from '../services/riskOverrideService';
import {
  getClassroomsByTeacher,
  getStudentsByTeacher,
  getAllRegisteredStudentsByTeacher,
  mapRegisteredStudentToManaged,
  markRosterStudentsWithoutAccounts,
  normalizeStudentName,
  reassignStudentSection,
  removeStudentFromClass,
  subscribeToActivityFeed,
  updateStudentRisk,
  assignStudentToClassSection,
  updateManagedStudentSectionAssignment,
  assignClassSectionManager,
  getClassSectionOwnershipByTeacher,
  getTeacherDirectoryOptions,
  buildClassSectionId,
  normalizeGradeLevel,
  inferClassification,
  inferStrand,
  parseClassName,
  resolveClassMetadata,
  type Classroom,
  type ManagedStudent,
  type RegisteredStudentAccount,
  type TeacherDirectoryOption,
} from '../services/studentService';
import {
  apiService,
  ApiError,
  apiFetch,
  fetchAnalysisCurriculumContext,
  type DailyInsightRequest,
  type ImportedClassOverviewResponse,
  type LessonPlanResponse,
  type UploadResponse,
} from '../services/apiService';
import {
  publishLessonPlan,
  saveGeneratedLessonPlan,
  generateLessonPlanWithCurriculumGrounding,
} from '../services/lessonPlanService';
import { assignQuizToStudent, fetchQuizzesByTeacher } from '../services/quizService';
import type { GeneratedQuiz } from '../types/models';
import type { CurriculumSource } from '../types/curriculum';
import CurriculumSourceBadge from './CurriculumSourceBadge';
import { toast } from 'sonner';
import QuizMaker from './QuizMaker';
import QuestionBankPanel from './QuestionBankPanel';
import TopicMasteryView from './TopicMasteryView';
import StudentCompetencyTable from './StudentCompetencyTable';
import ChatMarkdown from './ChatMarkdown';
import TeacherNotificationsView from './TeacherNotificationsView';
import TeacherCalendarView from './TeacherCalendarView';
import { Skeleton } from './ui/skeleton';
import type { ClassSectionMetadata } from '../types/models';
import type { ParseWorkbookResult } from '../features/import/services/shsExcel/parser/types';
import { ClassesOverviewMenu, CLASS_COLORS } from './ClassesOverviewMenu';
import { DETECTION_CONFIDENCE_THRESHOLD } from '../features/import/services/shsExcel/parser/constants';
import { parseShsWorkbook } from '../features/import/services/shsExcel/parser';
import DataImportView from '../features/DataImport/DataImportView';
import { subscribeToUserCalendarEvents } from '../services/calendarService';
import type { CalendarEvent, UserSettings, TeacherProfile } from '../types/models';
import CreateStudentAccountModal, {
  type CreateStudentAccountSeed,
} from './CreateStudentAccountModal';
import { recordGet } from '../utils/memberOf';
import { TeacherStatCard, RadialScoreRing } from './TeacherStatCard';
import type { ProfileData } from './SettingsPage';
import TeacherProfilePage from './teacher/TeacherProfilePage';
import TeacherSettingsPage from './teacher/TeacherSettingsPage';
import AiText from './AiText';

export function isNum<T>(value: T): value is T & number {
  return typeof value === "number";
}

interface TeacherDashboardProps {
  onLogout: () => void;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
  profileData?: ProfileData;
  onSaveProfile?: (data: ProfileData) => Promise<void> | void;
  userSettings?: UserSettings;
  onSaveSettings?: (settings: Partial<UserSettings>) => Promise<void>;
  onApplySettingsPreview?: (settings: UserSettings) => void;
  onExportData?: () => Promise<void>;
  onClearCache?: () => Promise<void>;
}

const TEACHER_TOUR_VIEWS = ['dashboard', 'analytics', 'calendar', 'topic_mastery', 'competency', 'quiz_maker', 'question_bank', 'import', 'notifications', 'profile', 'settings'] as const;

type View =
  | 'dashboard'
  | 'analytics'
  | 'intervention'
  | 'import'
  | 'topic_mastery'
  | 'competency'
  | 'notifications'
  | 'calendar'
  | 'quiz_maker'
  | 'question_bank'
  | 'profile'
  | 'settings';

// Local view types mapped from service types
interface ClassView {
  id: string;
  name: string;
  classSectionId?: string;
  classMetadata?: ClassSectionMetadata;
  gradeLevel?: string;
  classification?: string;
  strand?: string;
  managerId?: string;
  managerName?: string;
  schedule: string;
  studentCount: number;
  avgScore: number;
  atRiskCount: number;
  riskLevel: 'high' | 'medium' | 'low';
}

export interface StudentView {
  id: string;
  lrn?: string;
  name: string;
  avatar: string;
  avgScore: number;
  riskLevel: 'high' | 'medium' | 'low';
  riskStatus?: 'safe' | 'watch' | 'intervene' | 'critical' | 'at_risk' | null;
  /** Set while a teacher's label replaces the AI's; keeps the AI's own values. */
  aiRisk?: Pick<StudentView, 'riskLevel' | 'riskStatus'>;
  wri?: number | null;
  weakestTopic: string;
  classroomId: string;
  className: string;
  grade: string;
  gradeLevel?: string;
  classification?: string;
  strand?: string;
  section: string;
  classSectionId?: string;
  classMetadata?: ClassSectionMetadata;
  managerId?: string;
  managerName?: string;
  lastActive: string;
  struggles: string[];
  engagementScore: number;
  attendance: number;
  assignmentCompletion: number;
  // Registered-account linkage (registered-first merge pipeline).
  hasRegisteredAccount?: boolean;
  source?: 'registered' | 'import' | 'both';
  accountUid?: string;
  email?: string;
}

export const RISK_LABELS = { high: 'High Risk', medium: 'Medium Risk', low: 'Low Risk' } as const satisfies Record<RiskLevel, string>;

/** Show the teacher's risk label instead of the AI's, or restore the AI's when there is none. */
export function applyRiskOverride(student: StudentView, level: RiskLevel | undefined): StudentView {
  const aiRisk = student.aiRisk ?? { riskLevel: student.riskLevel, riskStatus: student.riskStatus };
  return level
    ? { ...student, riskLevel: level, riskStatus: null, aiRisk }
    : { ...student, ...aiRisk, aiRisk: undefined };
}

/** Class analytics come from the backend, which only knows the AI's labels. */
export function applyRiskOverridesToReport(
  report: ClassAnalyticsReport | null,
  roster: StudentView[],
): ClassAnalyticsReport | null {
  if (!report || !roster.some((student) => student.aiRisk)) return report;
  const students = report.students.map((summary) => {
    const match = findRosterStudent(summary.student_id, roster);
    return match?.aiRisk ? { ...summary, risk_level: RISK_LABELS[match.riskLevel] } : summary;
  });
  if (!report.insights) return { ...report, students };
  const riskCounts: Record<string, number> = {};
  students.forEach((summary) => {
    const label = normalizeAnalyticsRisk(summary.risk_level);
    riskCounts[label] = (riskCounts[label] ?? 0) + 1;
  });
  return { ...report, students, insights: { ...report.insights, risk_distribution: riskCounts } };
}

export function findRosterStudent(studentId: string, students: StudentView[]): StudentView | undefined {
  const normalizedId = studentId.trim().toLowerCase();
  if (!normalizedId) return undefined;
  const uidMatches = students.filter((student) =>
    [student.accountUid, student.id]
      .some((identifier) => identifier?.trim().toLowerCase() === normalizedId)
  );
  if (uidMatches.length === 1) return uidMatches[0];
  if (uidMatches.length > 1) return undefined;

  const secondaryMatches = students.filter((student) =>
    [student.lrn, student.email]
      .some((identifier) => identifier?.trim().toLowerCase() === normalizedId)
  );
  return secondaryMatches.length === 1 ? secondaryMatches[0] : undefined;
}

function toClassView(c: Classroom): ClassView {
  const riskLevel = c.atRiskCount >= 5 ? 'high' : c.atRiskCount >= 2 ? 'medium' : 'low';
  const classMetadata = resolveClassMetadata({
    metadata: c.classMetadata,
    classSectionId: c.classSectionId,
    className: c.name,
    grade: c.grade,
    gradeLevel: c.gradeLevel,
    classification: c.classification,
    strand: c.strand,
    section: c.section,
    schoolYear: c.schoolYear,
    ownerTeacherId: c.ownerTeacherId || c.teacherId,
    ownerTeacherName: c.ownerTeacherName,
    adviserTeacherId: c.adviserTeacherId || c.teacherId,
    adviserTeacherName: c.adviserTeacherName || c.ownerTeacherName,
    managerId: c.managerId,
    managerName: c.managerName,
  });

  return {
    id: c.id,
    name: classMetadata.className || c.name,
    classSectionId: classMetadata.classSectionId || c.classSectionId,
    classMetadata,
    gradeLevel: classMetadata.gradeLevel || undefined,
    classification: classMetadata.classification || undefined,
    strand: classMetadata.strand || undefined,
    managerId: classMetadata.managerId || undefined,
    managerName: classMetadata.managerName || undefined,
    schedule: c.schedule,
    studentCount: c.studentCount,
    avgScore: c.avgScore,
    atRiskCount: c.atRiskCount,
    riskLevel,
  };
}

function toStudentView(s: ManagedStudent, className: string): StudentView {
  // Prefer WRI riskStatus (PR 110) over legacy riskLevel field
  // SAFETY: ManagedStudent.riskLevel is a trusted internal label; lowercasing maps High/Medium/Low onto the view union.
  const legacyRiskLevel = ((s.riskLevel || 'Low').toLowerCase()) as 'high' | 'medium' | 'low';
  const riskLevel: 'high' | 'medium' | 'low' = s.riskStatus
    ? (['intervene', 'critical', 'at_risk'].includes(s.riskStatus) ? 'high'
      : s.riskStatus === 'watch' ? 'medium' : 'low')
    : legacyRiskLevel;
  const lastActiveStr = s.lastActive
    ? formatRelativeTime(s.lastActive.toDate())
    : 'Unknown';
  const baseClassName = s.className || className || 'Imported Class';
  const parsed = parseClassName(baseClassName);
  const grade = s.grade || parsed.grade;
  const section = s.section || parsed.section;
  const classMetadata = resolveClassMetadata({
    metadata: s.classMetadata,
    classSectionId: s.classSectionId || s.classroomId,
    className: [grade, section].filter(Boolean).join(' - ') || baseClassName,
    grade,
    gradeLevel: s.gradeLevel,
    classification: s.classification,
    strand: s.strand,
    section,
    adviserTeacherId: s.teacherId,
    ownerTeacherId: s.teacherId,
    managerId: s.classMetadata?.managerId || s.managerId,
    managerName: s.classMetadata?.managerName || s.managerName,
  });

  return {
    id: s.id,
    lrn: s.lrn,
    name: s.name,
    avatar: s.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random`,
    avgScore: s.avgQuizScore,
    riskLevel,
    riskStatus: s.riskStatus || null,
    wri: s.wri ?? null,
    weakestTopic: s.weakestTopic && s.weakestTopic !== 'N/A' ? s.weakestTopic : (s.struggles?.[0] || 'Foundational Mathematics'),
    classroomId: s.classroomId || classMetadata.classSectionId || baseClassName,
    className: classMetadata.className || [grade, section].filter(Boolean).join(' - ') || baseClassName,
    grade,
    gradeLevel: classMetadata.gradeLevel || normalizeGradeLevel(grade) || undefined,
    classification: classMetadata.classification || inferClassification(classMetadata.gradeLevel || grade) || undefined,
    strand: classMetadata.strand || inferStrand(classMetadata.className, section) || undefined,
    section,
    classSectionId: classMetadata.classSectionId || s.classSectionId,
    classMetadata,
    managerId: classMetadata.managerId || undefined,
    managerName: classMetadata.managerName || undefined,
    lastActive: lastActiveStr,
    struggles: s.struggles && s.struggles.length > 0
      ? s.struggles
      : (s.weakestTopic && s.weakestTopic !== 'N/A' ? [s.weakestTopic] : ['Foundational Mathematics']),
    engagementScore: s.engagementScore,
    attendance: s.attendance,
    assignmentCompletion: s.assignmentCompletion,
    hasRegisteredAccount: s.hasRegisteredAccount,
    source: s.source,
    accountUid: s.accountUid,
    email: s.email,
  };
}

function toImportedClassView(c: ImportedClassOverviewResponse['classrooms'][number]): ClassView {
  const riskLevel = c.atRiskCount >= 5 ? 'high' : c.atRiskCount >= 2 ? 'medium' : 'low';
  const classMetadata = resolveClassMetadata({
    metadata: c.classMetadata,
    classSectionId: c.classSectionId,
    className: c.name,
    grade: c.grade,
    gradeLevel: c.gradeLevel || c.classMetadata?.gradeLevel,
    classification: c.classification || c.classMetadata?.classification,
    strand: c.strand || c.classMetadata?.strand,
    section: c.section,
    managerId: c.managerId || c.classMetadata?.managerId,
    managerName: c.managerName || c.classMetadata?.managerName,
  });

  return {
    id: c.id,
    name: classMetadata.className || c.name,
    classSectionId: classMetadata.classSectionId || c.classSectionId || undefined,
    classMetadata,
    gradeLevel: classMetadata.gradeLevel || undefined,
    classification: classMetadata.classification || undefined,
    strand: classMetadata.strand || undefined,
    managerId: classMetadata.managerId || undefined,
    managerName: classMetadata.managerName || undefined,
    schedule: c.schedule || 'Mon-Fri',
    studentCount: c.studentCount,
    avgScore: c.avgScore,
    atRiskCount: c.atRiskCount,
    riskLevel,
  };
}

function toImportedStudentView(s: ImportedClassOverviewResponse['students'][number]): StudentView {
  // SAFETY: trusted internal value already conforms to the asserted type.
  const riskLevel = (s.riskLevel || 'Low').toLowerCase() as 'high' | 'medium' | 'low';
  const classMetadata = resolveClassMetadata({
    metadata: s.classMetadata,
    classSectionId: s.classSectionId,
    className: s.className || [s.grade, s.section].filter(Boolean).join(' - ') || 'Imported Class',
    grade: s.grade,
    gradeLevel: s.gradeLevel || s.classMetadata?.gradeLevel,
    classification: s.classification || s.classMetadata?.classification,
    strand: s.strand || s.classMetadata?.strand,
    section: s.section,
    managerId: s.managerId || s.classMetadata?.managerId,
    managerName: s.managerName || s.classMetadata?.managerName,
  });
  const className = classMetadata.className || 'Imported Class';

  return {
    id: s.id,
    lrn: s.lrn || undefined,
    name: s.name,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random`,
    avgScore: s.avgQuizScore,
    riskLevel,
    weakestTopic: s.weakestTopic || 'Foundational Skills',
    classroomId: classMetadata.classSectionId || s.classSectionId || className,
    className,
    grade: classMetadata.grade || parseClassName(className).grade,
    gradeLevel: classMetadata.gradeLevel || normalizeGradeLevel(classMetadata.grade || parseClassName(className).grade) || undefined,
    classification: classMetadata.classification || inferClassification(classMetadata.gradeLevel || classMetadata.grade) || undefined,
    strand: classMetadata.strand || inferStrand(className, classMetadata.section || s.section) || undefined,
    section: classMetadata.section || parseClassName(className).section,
    classSectionId: classMetadata.classSectionId || s.classSectionId || undefined,
    classMetadata,
    managerId: classMetadata.managerId || undefined,
    managerName: classMetadata.managerName || undefined,
    lastActive: 'Recently imported',
    struggles: [s.weakestTopic || 'Foundational Skills'],
    engagementScore: s.engagementScore,
    attendance: s.attendance,
    assignmentCompletion: s.assignmentCompletion,
  };
}

function deriveRiskLevel(avgQuiz: number, attendance: number, engagement: number): 'high' | 'medium' | 'low' {
  if (avgQuiz < 60 || attendance < 75 || engagement < 55) return 'high';
  if (avgQuiz < 75 || attendance < 85 || engagement < 70) return 'medium';
  return 'low';
}

export function normalizeAnalyticsRisk(label: string): string {
  const normalized = label.trim().toLowerCase().replace(/[_-]/g, ' ');
  if (normalized === 'critical') return 'Critical';
  if (['high risk', 'intervene', 'at risk'].includes(normalized)) return 'High Risk';
  if (['medium risk', 'medium', 'watch'].includes(normalized)) return 'Medium Risk';
  if (['low risk', 'low', 'safe'].includes(normalized)) return 'Low Risk';
  if (normalized === 'unassessed' || normalized === 'pending assessment') return 'Unassessed';
  return label;
}

export function deriveTopicPerformance(
  backendTopics: readonly { topic: string; class_accuracy: number }[] | undefined,
): { topic: string; score: number }[] {
  return (backendTopics ?? [])
    .filter((topic) => topic.topic.trim() && Number.isFinite(topic.class_accuracy))
    .map((topic) => ({ topic: topic.topic, score: Math.round(topic.class_accuracy) }))
    .sort((left, right) => left.score - right.score);
}

export function getRiskDistribution(riskCounts: Record<string, number> | null | undefined) {
  if (!riskCounts) return [];
  const readCount = (target: string) => {
    const matchingLabel = Object.keys(riskCounts).find((label) => normalizeAnalyticsRisk(label) === target);
    return matchingLabel ? riskCounts[matchingLabel] : 0;
  };
  return [
    { name: 'Critical', value: readCount('Critical'), color: '#dc2626' },
    { name: 'High Risk', value: readCount('High Risk'), color: '#f43f5e' },
    { name: 'Medium Risk', value: readCount('Medium Risk'), color: '#f59e0b' },
    { name: 'Low Risk', value: readCount('Low Risk'), color: '#10b981' },
    { name: 'Unassessed', value: readCount('Unassessed'), color: '#94a3b8' },
  ].filter((entry) => entry.value > 0);
}

function toUploadedStudentView(
  student: UploadResponse['students'][number],
  classSectionId?: string,
  className?: string,
  classMetadata?: ClassSectionMetadata | null,
): StudentView {
  const resolvedMetadata = resolveClassMetadata({
    metadata: classMetadata,
    classSectionId,
    className,
  });
  const resolvedClassName = resolvedMetadata.className || 'Imported Class';
  const resolvedClassSectionId = resolvedMetadata.classSectionId || 'imported_class';
  const avgScore = Number(student.avgQuizScore || 0);
  const attendance = Number(student.attendance || 0);
  const engagementScore = Number(student.engagementScore || 0);
  const assignmentCompletion = Number(student.assignmentCompletion || 0);
  const weakestTopic = student.unknownFields?.weakestTopic || student.unknownFields?.topic || 'Foundational Skills';
  const riskLevel = deriveRiskLevel(avgScore, attendance, engagementScore);
  const identity = student.studentId || student.lrn || student.email || student.name || Math.random().toString(36).slice(2);

  return {
    id: `upload-${resolvedClassSectionId}-${identity}`,
    lrn: student.lrn,
    name: student.name,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=random`,
    avgScore,
    riskLevel,
    weakestTopic,
    classroomId: resolvedClassSectionId,
    className: resolvedClassName,
    grade: resolvedMetadata.grade || parseClassName(resolvedClassName).grade,
    gradeLevel: resolvedMetadata.gradeLevel || normalizeGradeLevel(resolvedMetadata.grade || parseClassName(resolvedClassName).grade) || undefined,
    classification: resolvedMetadata.classification || inferClassification(resolvedMetadata.gradeLevel || resolvedMetadata.grade) || undefined,
    strand: resolvedMetadata.strand || inferStrand(resolvedClassName, resolvedMetadata.section) || undefined,
    section: resolvedMetadata.section || parseClassName(resolvedClassName).section,
    classSectionId: resolvedClassSectionId,
    classMetadata: resolvedMetadata,
    managerId: resolvedMetadata.managerId || undefined,
    managerName: resolvedMetadata.managerName || undefined,
    lastActive: 'Recently imported',
    struggles: [weakestTopic],
    engagementScore,
    attendance,
    assignmentCompletion,
  };
}

/** Class identity resolved from an uploaded roster, with fallbacks applied. */
interface UploadedClassContext {
  classSectionId: string;
  className: string;
  classMetadata: ClassSectionMetadata;
}

function resolveUploadedClassContext(
  result: UploadResponse,
  fallbackClassSectionId?: string,
  fallbackClassName?: string,
  fallbackClassMetadata?: ClassSectionMetadata | null,
): UploadedClassContext {
  const responseMetadata = resolveClassMetadata({
    metadata: result.dashboardSync?.classMetadata || result.classMetadata || fallbackClassMetadata,
    classSectionId: result.dashboardSync?.classSectionId || fallbackClassSectionId,
    className: result.dashboardSync?.className || fallbackClassName,
  });

  const classSectionId = responseMetadata.classSectionId || 'imported_class';
  const className = responseMetadata.className || 'Imported Class';

  return {
    classSectionId,
    className,
    classMetadata: {
      ...responseMetadata,
      classSectionId,
      className,
    },
  };
}

function formatRelativeTime(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}


function normalizeClassSectionId(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function buildClassMergeKey(classView: ClassView): string {
  const classSectionKey = normalizeClassSectionId(classView.classSectionId);
  if (classSectionKey) return `section:${classSectionKey}`;
  const idKey = (classView.id || '').trim().toLowerCase();
  if (idKey) return `id:${idKey}`;
  return `name:${(classView.name || '').trim().toLowerCase()}`;
}

type ClassCountClass = Pick<ClassView, 'id' | 'classSectionId' | 'name'>;
type ClassCountStudent = Pick<StudentView, 'classroomId' | 'classSectionId' | 'className'>;

function isStudentInClass(student: ClassCountStudent, classView: ClassCountClass): boolean {
  const selectedId = classView.id.trim().toLowerCase();
  const selectedSectionId = normalizeClassSectionId(classView.classSectionId);
  const selectedName = classView.name.trim().toLowerCase();
  const studentClassroomId = normalizeClassSectionId(student.classroomId);
  const studentClassSectionId = normalizeClassSectionId(student.classSectionId);
  const studentClassName = student.className.trim().toLowerCase();

  return Boolean(
    (selectedSectionId && (studentClassSectionId === selectedSectionId || studentClassroomId === selectedSectionId))
    || (selectedId && (studentClassroomId === selectedId || studentClassSectionId === selectedId))
    || (selectedName && studentClassName === selectedName)
  );
}

export function countResolvedStudentsForClass(
  classView: ClassCountClass,
  resolvedStudents: readonly ClassCountStudent[],
): number {
  return resolvedStudents.filter((student) => isStudentInClass(student, classView)).length;
}

export function deriveResolvedClassCounts(
  classViews: ClassView[],
  resolvedStudents: readonly (ClassCountStudent & Pick<StudentView, 'id' | 'lrn' | 'name'>)[],
) {
  return {
    classes: classViews.map((classView) => ({
      ...classView,
      studentCount: countResolvedStudentsForClass(classView, resolvedStudents),
    })),
    totalStudents: new Set(resolvedStudents.map(buildStudentMergeKey)).size,
  };
}

/**
 * When the roster came from the all-students fallback, only students already in
 * one of the teacher's classes count as enrolled; the rest are an unassigned pool.
 */
export interface EnrollmentSplit<S> {
  enrolled: S[];
  unassigned: S[];
}

export function splitEnrolledStudents<S extends ClassCountStudent>(
  loadedStudents: readonly S[],
  classViews: readonly ClassCountClass[],
  isUnassignedPool: boolean,
): EnrollmentSplit<S> {
  if (!isUnassignedPool) return { enrolled: [...loadedStudents], unassigned: [] };
  const enrolled: S[] = [];
  const unassigned: S[] = [];
  loadedStudents.forEach((student) => {
    (classViews.some((classView) => isStudentInClass(student, classView)) ? enrolled : unassigned).push(student);
  });
  return { enrolled, unassigned };
}

export const UnassignedStudentsNotice: React.FC<{ count: number }> = ({ count }) => (
  <div className="text-left p-4 bg-amber-50/60 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800">
    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
      Unassigned students
    </span>
    <p className="font-body text-sm font-semibold text-slate-700 dark:text-slate-200 mt-2">
      {count} {count === 1 ? 'student' : 'students'} not in any class
    </p>
    <p className="font-body text-xs text-slate-500 mt-0.5">
      These students aren't in any of your classes yet. Add them to a class to track their progress.
    </p>
  </div>
);

export function mergeClassViews(primary: ClassView[], imported: ClassView[]): ClassView[] {
  const merged = new Map<string, ClassView>();

  primary.forEach((item) => {
    merged.set(buildClassMergeKey(item), item);
  });

  imported.forEach((item) => {
    const key = buildClassMergeKey(item);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, item);
      return;
    }

    const atRiskCount = Math.max(existing.atRiskCount || 0, item.atRiskCount || 0);
    const avgScore = item.avgScore > 0 ? item.avgScore : existing.avgScore;
    const riskLevel = atRiskCount >= 5 ? 'high' : atRiskCount >= 2 ? 'medium' : 'low';
    const classMetadata = resolveClassMetadata({
      metadata: existing.classMetadata,
      classSectionId: existing.classSectionId || item.classSectionId,
      className: existing.name || item.name,
      grade: existing.classMetadata?.grade || item.classMetadata?.grade,
      gradeLevel: existing.classMetadata?.gradeLevel || item.classMetadata?.gradeLevel,
      classification: existing.classMetadata?.classification || item.classMetadata?.classification,
      strand: existing.classMetadata?.strand || item.classMetadata?.strand,
      section: existing.classMetadata?.section || item.classMetadata?.section,
      schoolYear: existing.classMetadata?.schoolYear || item.classMetadata?.schoolYear,
      ownerTeacherId: existing.classMetadata?.ownerTeacherId || item.classMetadata?.ownerTeacherId,
      ownerTeacherName: existing.classMetadata?.ownerTeacherName || item.classMetadata?.ownerTeacherName,
      adviserTeacherId: existing.classMetadata?.adviserTeacherId || item.classMetadata?.adviserTeacherId,
      adviserTeacherName: existing.classMetadata?.adviserTeacherName || item.classMetadata?.adviserTeacherName,
      managerId: existing.classMetadata?.managerId || item.classMetadata?.managerId,
      managerName: existing.classMetadata?.managerName || item.classMetadata?.managerName,
    });

    merged.set(key, {
      ...existing,
      classSectionId: classMetadata.classSectionId || existing.classSectionId || item.classSectionId,
      name: classMetadata.className || existing.name || item.name,
      classMetadata,
      gradeLevel: classMetadata.gradeLevel || undefined,
      classification: classMetadata.classification || undefined,
      strand: classMetadata.strand || undefined,
      managerId: classMetadata.managerId || undefined,
      managerName: classMetadata.managerName || undefined,
      schedule: existing.schedule || item.schedule,
      studentCount: item.studentCount,
      atRiskCount,
      avgScore,
      riskLevel,
    });
  });

  return Array.from(merged.values());
}

function buildStudentMergeKey(student: Pick<StudentView, 'id' | 'lrn' | 'name' | 'classSectionId' | 'classroomId'>): string {
  const lrnKey = (student.lrn || '').trim().toLowerCase();
  if (lrnKey) return `lrn:${lrnKey}`;
  const nameKey = student.name.trim().toLowerCase();
  if (nameKey) return `name:${nameKey}`;
  const classSectionKey = normalizeClassSectionId(student.classSectionId) || normalizeClassSectionId(student.classroomId);
  const idKey = (student.id || '').trim().toLowerCase();
  if (classSectionKey && idKey) return `${classSectionKey}|id:${idKey}`;
  return `${classSectionKey}|anonymous`;
}

function buildStudentViewKey(student: StudentView): string {
  const classSectionKey = normalizeClassSectionId(student.classSectionId) || normalizeClassSectionId(student.classroomId);
  const lrnKey = (student.lrn || '').trim().toLowerCase();
  const idKey = (student.id || '').trim().toLowerCase();
  const nameKey = student.name.trim().toLowerCase().replace(/\s+/g, '_');

  if (classSectionKey && lrnKey) return `${classSectionKey}|lrn:${lrnKey}`;
  if (classSectionKey && idKey) return `${classSectionKey}|id:${idKey}`;
  if (lrnKey) return `lrn:${lrnKey}`;
  if (idKey && nameKey) return `id:${idKey}|name:${nameKey}`;
  if (idKey) return `id:${idKey}`;
  if (classSectionKey && nameKey) return `${classSectionKey}|name:${nameKey}`;
  return `name:${nameKey || 'unknown'}`;
}

function mergeStudentViews(primary: StudentView[], imported: StudentView[]): StudentView[] {
  const merged = new Map<string, StudentView>();

  primary.forEach((item) => {
    merged.set(buildStudentMergeKey(item), item);
  });

  imported.forEach((item) => {
    const key = buildStudentMergeKey(item);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, item);
      return;
    }

    const chosenRisk = [existing.riskLevel, item.riskLevel].includes('high')
      ? 'high'
      : [existing.riskLevel, item.riskLevel].includes('medium')
        ? 'medium'
        : 'low';
    const classMetadata = resolveClassMetadata({
      metadata: existing.classMetadata,
      classSectionId: existing.classSectionId || item.classSectionId,
      className: existing.className || item.className,
      grade: existing.grade || item.grade,
      gradeLevel: existing.gradeLevel || item.gradeLevel,
      classification: existing.classification || item.classification,
      strand: existing.strand || item.strand,
      section: existing.section || item.section,
      managerId: existing.managerId || item.managerId,
      managerName: existing.managerName || item.managerName,
    });

    merged.set(key, {
      ...existing,
      lrn: existing.lrn || item.lrn,
      classSectionId: classMetadata.classSectionId || existing.classSectionId || item.classSectionId,
      classroomId: existing.classroomId || item.classroomId,
      className: classMetadata.className || existing.className || item.className,
      grade: classMetadata.grade || existing.grade || item.grade,
      gradeLevel: classMetadata.gradeLevel || existing.gradeLevel || item.gradeLevel,
      classification: classMetadata.classification || existing.classification || item.classification,
      strand: classMetadata.strand || existing.strand || item.strand,
      section: classMetadata.section || existing.section || item.section,
      managerId: classMetadata.managerId || existing.managerId || item.managerId,
      managerName: classMetadata.managerName || existing.managerName || item.managerName,
      classMetadata,
      avgScore: item.avgScore > 0 ? item.avgScore : existing.avgScore,
      attendance: item.attendance > 0 ? item.attendance : existing.attendance,
      engagementScore: item.engagementScore > 0 ? item.engagementScore : existing.engagementScore,
      assignmentCompletion: item.assignmentCompletion > 0 ? item.assignmentCompletion : existing.assignmentCompletion,
      weakestTopic: existing.weakestTopic && existing.weakestTopic !== 'N/A' ? existing.weakestTopic : item.weakestTopic,
      riskLevel: chosenRisk,
      struggles: existing.struggles.length > 0 ? existing.struggles : item.struggles,
      hasRegisteredAccount:
        existing.hasRegisteredAccount === true || item.hasRegisteredAccount === true
          ? true
          : existing.hasRegisteredAccount ?? item.hasRegisteredAccount,
      source:
        (existing.source === 'registered' && item.source === 'import')
          || (existing.source === 'import' && item.source === 'registered')
          || existing.source === 'both'
          || item.source === 'both'
          ? 'both'
          : existing.source || item.source,
      accountUid: existing.accountUid || item.accountUid,
      email: existing.email || item.email,
    });
  });

  return Array.from(merged.values());
}

const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  onLogout,
  onOpenProfile,
  onOpenSettings,
  profileData,
  onSaveProfile,
  userSettings,
  onSaveSettings,
  onApplySettingsPreview,
  onExportData,
  onClearCache,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [previousView, setPreviousView] = useState<View>('dashboard');

  const fallbackProfileData = useMemo<ProfileData>(() => {
    const isTeacher = userProfile?.role === 'teacher';
    // SAFETY: Role check validates that userProfile conforms to TeacherProfile
    const teacherUser = isTeacher ? (userProfile as TeacherProfile) : null;
    return {
      uid: currentUser?.uid,
      name: userProfile?.name || 'Mathematics Educator',
      email: currentUser?.email || userProfile?.email || 'teacher@mathpulse.ai',
      phone: userProfile?.phone || '',
      role: 'teacher',
      department: teacherUser?.department || 'Senior High School STEM Department',
      subject: teacherUser?.subject || 'General Mathematics & Pre-Calculus',
      position: 'Senior High School Mathematics Faculty',
      school: 'Senior High School',
      yearsOfExperience: teacherUser?.yearsOfExperience || '5+ Years',
      qualification: teacherUser?.qualification || 'B.S. Secondary Education (Mathematics)',
      lrn: teacherUser?.teacherId || (currentUser?.uid ? `TCH-${currentUser.uid.slice(0, 6).toUpperCase()}` : 'TCH-2025-001'),
      photo: userProfile?.photo || '',
      gender: userProfile?.gender || 'male',
    };
  }, [currentUser?.uid, currentUser?.email, userProfile]);

  const effectiveProfileData = profileData ?? fallbackProfileData;

  const handleNavigateToProfile = useCallback(() => {
    setPreviousView((prev) => (prev !== 'profile' && prev !== 'settings' ? prev : 'dashboard'));
    setActiveView('profile');
    onOpenProfile?.();
  }, [onOpenProfile]);

  const handleNavigateToSettings = useCallback(() => {
    setPreviousView((prev) => (prev !== 'profile' && prev !== 'settings' ? prev : 'dashboard'));
    setActiveView('settings');
    onOpenSettings?.();
  }, [onOpenSettings]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [pendingRemoveStudent, setPendingRemoveStudent] = useState<StudentView | null>(null);
  const [pendingDeleteClass, setPendingDeleteClass] = useState<ClassView | null>(null);
  const [deleteClassBusy, setDeleteClassBusy] = useState(false);
  const [deleteClassError, setDeleteClassError] = useState<string | null>(null);
  const [deletingClassId, setDeletingClassId] = useState<string | null>(null);
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);
  const [showAddStudentsModal, setShowAddStudentsModal] = useState(false);

  const [selectedClass, setSelectedClass] = useState<ClassView | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentView | null>(null);
  const [insightDismissed, setInsightDismissed] = useState(false);
  const [insightModalOpen, setInsightModalOpen] = useState(false);
  const [showMobileCalendar, setShowMobileCalendar] = useState(false);
  const [topicMasteryTab, setTopicMasteryTab] = useState<'mastery' | 'availability'>('mastery');

  // Data from Firebase
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [rosterStudents, setStudents] = useState<StudentView[]>([]);
  const [riskOverrides, setRiskOverrides] = useState<Map<string, RiskLevel>>(new Map());
  const allLoadedStudents = useMemo(
    () => (riskOverrides.size === 0
      ? rosterStudents
      : rosterStudents.map((student) => applyRiskOverride(student, riskOverrides.get(student.id)))),
    [rosterStudents, riskOverrides],
  );
  useEffect(() => {
    if (!currentUser?.uid) return;
    void getRiskOverrides(currentUser.uid)
      .then(setRiskOverrides)
      .catch((error) => console.warn('[TeacherDashboard] risk overrides not loaded:', error));
  }, [currentUser?.uid]);
  // True when the list came from the all-students fallback (teacher has no students of their own).
  const [studentsAreUnassignedPool, setStudentsAreUnassignedPool] = useState(false);
  const { enrolled: students, unassigned: unassignedStudents } = useMemo(
    () => splitEnrolledStudents(allLoadedStudents, classes, studentsAreUnassignedPool),
    [allLoadedStudents, classes, studentsAreUnassignedPool],
  );
  const resolvedClassCounts = useMemo(
    () => deriveResolvedClassCounts(classes, students),
    [classes, students],
  );
  const classesWithResolvedCounts = resolvedClassCounts.classes;

  // Only classes this teacher manages (managerId matches current user)
  const managedClasses = useMemo(() => {
    if (!currentUser?.uid) return classes;
    return classes.filter(c => c.managerId === currentUser.uid || c.classMetadata?.managerId === currentUser.uid);
  }, [classes, currentUser?.uid]);
  const managedClassesWithResolvedCounts = managedClasses.map((classView) =>
    classesWithResolvedCounts.find((resolvedClass) => resolvedClass.id === classView.id) || classView,
  );
  const [liveActivity, setLiveActivity] = useState<{ id: string; student: string; action: string; topic: string; time: string; type: string }[]>([]);
  const [dailyInsight, setDailyInsight] = useState<string>('');
  const [dataLoading, setDataLoading] = useState(true);
  const [insightLoading, setInsightLoading] = useState(false);
  const [dataRefreshNonce, setDataRefreshNonce] = useState(0);
  const [teacherDirectory, setTeacherDirectory] = useState<TeacherDirectoryOption[]>([]);
  const [managerUpdating, setManagerUpdating] = useState(false);
  const [createAccountSeed, setCreateAccountSeed] = useState<CreateStudentAccountSeed | null>(null);
  const [reassignBusyId, setReassignBusyId] = useState<string | null>(null);

  const teacherName = userProfile?.name || 'Teacher';
  const interventionCacheRef = useRef<Map<string, {
    lessonPlan: LessonPlanResponse | null;
    learningPath: string;
    gradeDraft: string;
    sectionDraft: string;
  }>>(new Map());

  // Expandable popup state for mobile bottom navigation (student-aligned)
  const [openMobileMenu, setOpenMobileMenu] = useState<'teaching' | 'insights' | 'tools' | null>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  // Teacher onboarding: a general first-use tour plus per-page guides. Modals and drawers block it.
  const teacherTour = useOnboardingTour(
    currentUser?.uid ?? null,
    !dataLoading,
    showLogoutConfirm || showCreateClassModal || showAddStudentsModal || insightModalOpen || showMobileCalendar
      || pendingRemoveStudent !== null || pendingDeleteClass !== null,
    userProfile?.guideOfferPending === true && activeView === 'dashboard',
  );
  const [tourStep, setTourStep] = useState<TourStep | null>(null);
  const tourOrigin = useRef<View | null>(null);
  const teacherTourPage = teacherTour.page ? teacherPageTour(teacherTour.page) : undefined;
  const showTourView = (tab: string) => {
    const view = TEACHER_TOUR_VIEWS.find(candidate => candidate === tab);
    if (!view || view === activeView) return;
    if (view === 'profile') handleNavigateToProfile();
    else if (view === 'settings') handleNavigateToSettings();
    else {
      // Same entry points as the sidebar; the Intervention Center is never opened by the guide.
      setActiveView(view);
      if (view !== 'analytics' && view !== 'competency') setSelectedClass(null);
      setSelectedStudent(null);
    }
  };
  const handleTourNavigate = (tab: string) => {
    tourOrigin.current ??= activeView;
    showTourView(tab);
  };
  const handleDismissTour = () => {
    teacherTour.dismiss();
    setTourStep(null);
    showTourView(tourOrigin.current ?? 'dashboard');
    tourOrigin.current = null;
  };
  useEffect(() => {
    if (teacherTour.isOpen) return;
    tourOrigin.current = null;
    setTourStep(null);
  }, [teacherTour.isOpen]);
  // Module Availability unmounts the Mastery Matrix; show it while the guide explains it, then restore.
  const masteryTabBeforeTour = useRef<'mastery' | 'availability' | null>(null);
  const tourShowsMastery = teacherTour.isOpen && tourStep?.view === 'mastery';
  useEffect(() => {
    if (tourShowsMastery) {
      masteryTabBeforeTour.current ??= topicMasteryTab;
      setTopicMasteryTab('mastery');
    } else if (masteryTabBeforeTour.current) {
      setTopicMasteryTab(masteryTabBeforeTour.current);
      masteryTabBeforeTour.current = null;
    }
    // topicMasteryTab is read only to remember the pre-guide tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourShowsMastery]);
  // Track mobile viewport (< 1024px = below lg breakpoint)
  useEffect(() => {
    const checkViewport = () => setIsMobileViewport(window.innerWidth < 1024);
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  // Close open popup on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Clicks inside the guide must not close a submenu it opened to point at a destination.
      if (event.target instanceof Element && event.target.closest('[data-tour-dialog],[data-tour-overlay]')) return;
      if (mobileNavRef.current && event.target instanceof Node && !mobileNavRef.current.contains(event.target)) {
        setOpenMobileMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch classrooms and students from Firebase
  useEffect(() => {
    if (!currentUser) return;
    const teacherId = currentUser.uid;
    let isActive = true;

    let unsubActivity: (() => void) | undefined;

    const fetchData = async () => {
      setDataLoading(true);
      try {
        const classrooms = await getClassroomsByTeacher(teacherId);
        let classViews = classrooms.map(toClassView);
        const ownershipRecords = await getClassSectionOwnershipByTeacher(teacherId).catch(() => []);

        const ownershipMap = new Map<string, (typeof ownershipRecords)[number]>();
        ownershipRecords.forEach((record) => {
          const key = normalizeClassSectionId(record.classSectionId);
          if (key) {
            ownershipMap.set(key, record);
          }
        });

        classViews = classViews.map((item) => {
          const ownership = ownershipMap.get(normalizeClassSectionId(item.classSectionId));
          if (!ownership) return item;

          const classMetadata = resolveClassMetadata({
            metadata: item.classMetadata,
            classSectionId: ownership.classSectionId || item.classSectionId,
            className: ownership.className || item.name,
            grade: ownership.grade || item.classMetadata?.grade,
            gradeLevel: ownership.gradeLevel || item.classMetadata?.gradeLevel,
            classification: ownership.classification || item.classMetadata?.classification,
            strand: ownership.strand || item.classMetadata?.strand,
            section: ownership.section || item.classMetadata?.section,
            schoolYear: ownership.schoolYear || item.classMetadata?.schoolYear,
            ownerTeacherId: ownership.ownerTeacherId || item.classMetadata?.ownerTeacherId,
            ownerTeacherName: ownership.ownerTeacherName || item.classMetadata?.ownerTeacherName,
            managerId: ownership.managerId || item.classMetadata?.managerId,
            managerName: ownership.managerName || item.classMetadata?.managerName,
          });

          return {
            ...item,
            name: classMetadata.className || item.name,
            classSectionId: classMetadata.classSectionId || item.classSectionId,
            classMetadata,
            gradeLevel: classMetadata.gradeLevel || item.gradeLevel,
            classification: classMetadata.classification || item.classification,
            strand: classMetadata.strand || item.strand,
            managerId: classMetadata.managerId || item.managerId,
            managerName: classMetadata.managerName || item.managerName,
          };
        });

        // Build a lookup by both classroom doc id and classSectionId.
        const classNameLookup = new Map<string, string>();
        const classMetadataLookup = new Map<string, ClassSectionMetadata>();
        classrooms.forEach((c) => {
          const normalizedMetadata = resolveClassMetadata({
            metadata: c.classMetadata,
            classSectionId: c.classSectionId,
            className: c.name,
            grade: c.grade,
            gradeLevel: c.gradeLevel,
            classification: c.classification,
            strand: c.strand,
            section: c.section,
            schoolYear: c.schoolYear,
            ownerTeacherId: c.ownerTeacherId || c.teacherId,
            ownerTeacherName: c.ownerTeacherName,
            adviserTeacherId: c.adviserTeacherId || c.teacherId,
            adviserTeacherName: c.adviserTeacherName,
            managerId: c.managerId,
            managerName: c.managerName,
          });

          classNameLookup.set(c.id, normalizedMetadata.className || c.name);
          classMetadataLookup.set(c.id, normalizedMetadata);
          const normalizedClassSectionId = normalizeClassSectionId(c.classSectionId);
          if (normalizedClassSectionId) {
            const ownership = ownershipMap.get(normalizedClassSectionId);
            const mergedMetadata = resolveClassMetadata({
              metadata: normalizedMetadata,
              classSectionId: ownership?.classSectionId || normalizedClassSectionId,
              className: ownership?.className || normalizedMetadata.className,
              grade: ownership?.grade || normalizedMetadata.grade,
              gradeLevel: ownership?.gradeLevel || normalizedMetadata.gradeLevel,
              classification: ownership?.classification || normalizedMetadata.classification,
              strand: ownership?.strand || normalizedMetadata.strand,
              section: ownership?.section || normalizedMetadata.section,
              schoolYear: ownership?.schoolYear || normalizedMetadata.schoolYear,
              ownerTeacherId: ownership?.ownerTeacherId || normalizedMetadata.ownerTeacherId,
              ownerTeacherName: ownership?.ownerTeacherName || normalizedMetadata.ownerTeacherName,
              managerId: ownership?.managerId || normalizedMetadata.managerId,
              managerName: ownership?.managerName || normalizedMetadata.managerName,
            });
            classNameLookup.set(normalizedClassSectionId, mergedMetadata.className || c.name);
            classMetadataLookup.set(normalizedClassSectionId, mergedMetadata);
          }
        });

        // Apply the same class metadata lookup to a student-shaped record so
        // that registered, managed, and roster rows all share the same
        // class-name/strand/grade-level enrichment.
        const enrichStudentClassMetadata = (mapped: StudentView): StudentView => {
          const sectionLookupKey = normalizeClassSectionId(mapped.classSectionId || mapped.classroomId);
          if (!sectionLookupKey) return mapped;
          const matchedMetadata = classMetadataLookup.get(sectionLookupKey);
          if (!matchedMetadata) return mapped;

          const classMetadata = resolveClassMetadata({
            metadata: matchedMetadata,
            classSectionId: mapped.classSectionId || matchedMetadata.classSectionId,
            className: mapped.className || matchedMetadata.className,
            grade: mapped.grade || matchedMetadata.grade,
            gradeLevel: mapped.gradeLevel || matchedMetadata.gradeLevel,
            classification: mapped.classification || matchedMetadata.classification,
            strand: mapped.strand || matchedMetadata.strand,
            section: mapped.section || matchedMetadata.section,
            managerId: mapped.managerId || matchedMetadata.managerId,
            managerName: mapped.managerName || matchedMetadata.managerName,
          });

          return {
            ...mapped,
            className: classMetadata.className || mapped.className,
            grade: classMetadata.grade || mapped.grade,
            gradeLevel: classMetadata.gradeLevel || mapped.gradeLevel,
            classification: classMetadata.classification || mapped.classification,
            strand: classMetadata.strand || mapped.strand,
            section: classMetadata.section || mapped.section,
            classSectionId: classMetadata.classSectionId || mapped.classSectionId,
            classMetadata,
            managerId: classMetadata.managerId || mapped.managerId,
            managerName: classMetadata.managerName || mapped.managerName,
          };
        };

        const resolveClassNameFor = (classroomId: string, classSectionKey: string, fallback?: string) =>
          classNameLookup.get(classroomId)
          || (classSectionKey ? classNameLookup.get(classSectionKey) : undefined)
          || fallback
          || 'Unknown';

        // Build the deduped list of class section ids the teacher can see —
        // ownership + classroom rows. Registered student lookup keys off this.
        const knownClassSectionIds = Array.from(
          new Set(
            [
              ...ownershipRecords.map((record) => record.classSectionId),
              // SAFETY: trusted internal value already conforms to the asserted type.
              ...classrooms.map((classroom) => classroom.classSectionId).filter(Boolean) as string[],
              // SAFETY: trusted internal value already conforms to the asserted type.
              ...classViews.map((view) => view.classSectionId).filter(Boolean) as string[],
            ]
              .map((entry) => (entry || '').trim())
              .filter((entry): entry is string => !!entry)
          )
        );

        // ── PRIMARY DATA LOAD (registered users + managed-student enrichment) ──
        // Both queries run in parallel; the dashboard does not finish loading
        // until both resolve.
        const [allManagedStudents, registeredStudents] = await Promise.all([
          getStudentsByTeacher(teacherId).catch((error) => {
            console.warn('[TeacherDashboard] managed-student fetch failed:', error);
            // SAFETY: trusted internal value already conforms to the asserted type.
            return [] as ManagedStudent[];
          }),
          getAllRegisteredStudentsByTeacher(teacherId, knownClassSectionIds).catch((error) => {
            console.warn('[TeacherDashboard] registered-student fetch failed:', error);
            // SAFETY: trusted internal value already conforms to the asserted type.
            return [] as RegisteredStudentAccount[];
          }),
        ]);

        // Fallback: if no students found via teacher-scoped queries, load all
        // registered students so the teacher can see and assign them to classes.
        let finalRegisteredStudents = registeredStudents;
        let loadedAllStudentsFallback = false;
        if (registeredStudents.length === 0 && allManagedStudents.length === 0) {
          try {
            const { collection: firestoreCollection, query: firestoreQuery, where: firestoreWhere, getDocs: firestoreGetDocs } = await import('firebase/firestore');
            const { db: firestoreDb } = await import('../lib/firebase');
            const allStudentsQuery = firestoreQuery(
              firestoreCollection(firestoreDb, 'users'),
              firestoreWhere('role', '==', 'student')
            );
            const allStudentsSnap = await firestoreGetDocs(allStudentsQuery);
            finalRegisteredStudents = allStudentsSnap.docs.map((d) => {
              const data = d.data();
              return {
                uid: d.id,
                name: String(data.name || data.displayName || '').trim() || 'Student',
                email: String(data.email || '').trim(),
                lrn: data.lrn ? String(data.lrn).trim() : undefined,
                photo: data.photo ? String(data.photo).trim() : data.photoURL ? String(data.photoURL).trim() : undefined,
                grade: data.grade ? String(data.grade).trim() : undefined,
                section: data.section ? String(data.section).trim() : undefined,
                classSectionId: data.classSectionId ? String(data.classSectionId).trim() : undefined,
                adviserTeacherId: data.adviserTeacherId ? String(data.adviserTeacherId).trim() : undefined,
                role: 'student' as const,
                createdAt: data.createdAt || undefined,
              };
            }).filter((s) => s.name !== 'Student' || s.email);
            loadedAllStudentsFallback = true;
          } catch (err) {
            console.warn('[TeacherDashboard] fallback all-students fetch failed:', err);
          }
        }

        // Index managed students for fast match-by-uid / LRN / name+section.
        const managedById = new Map<string, ManagedStudent>();
        const managedByLrn = new Map<string, ManagedStudent>();
        const managedByNameSection = new Map<string, ManagedStudent>();
        allManagedStudents.forEach((managed) => {
          managedById.set(managed.id, managed);
          if (managed.lrn) {
            managedByLrn.set(managed.lrn.trim().toLowerCase(), managed);
          }
          const nameKey = normalizeStudentName(managed.name);
          const sectionKey = normalizeClassSectionId(managed.classSectionId || managed.classroomId);
          if (nameKey) {
            managedByNameSection.set(`${nameKey}|${sectionKey}`, managed);
          }
        });

        // Track which managed records have been claimed by a registered base
        // row so we can later identify the import-only orphans.
        const consumedManagedIds = new Set<string>();

        // (Step 1) Build the base list from registered accounts and enrich
        // each one with the matching managed-student record (academic data).
        const enrichedRegistered: StudentView[] = finalRegisteredStudents.map((account) => {
          const baseManaged = mapRegisteredStudentToManaged(account);
          const lrnKey = (account.lrn || '').trim().toLowerCase();
          const nameKey = normalizeStudentName(account.name);
          const sectionKey = normalizeClassSectionId(account.classSectionId);

          let match: ManagedStudent | undefined;
          if (managedById.has(account.uid)) {
            match = managedById.get(account.uid);
          } else if (lrnKey && managedByLrn.has(lrnKey)) {
            match = managedByLrn.get(lrnKey);
          } else if (nameKey) {
            const composite = `${nameKey}|${sectionKey}`;
            match = managedByNameSection.get(composite);
          }

          if (match) {
            consumedManagedIds.add(match.id);
            const merged: ManagedStudent = {
              ...baseManaged,
              // Identity from registered side wins.
              id: account.uid,
              accountUid: account.uid,
              email: baseManaged.email || match.email,
              lrn: baseManaged.lrn || match.lrn,
              name: baseManaged.name || match.name,
              avatar: baseManaged.avatar || match.avatar,
              // Academic enrichment from managed side wins where present.
              riskLevel: match.riskLevel || baseManaged.riskLevel,
              avgQuizScore: match.avgQuizScore || baseManaged.avgQuizScore,
              engagementScore: match.engagementScore || baseManaged.engagementScore,
              attendance: match.attendance || baseManaged.attendance,
              assignmentCompletion: match.assignmentCompletion || baseManaged.assignmentCompletion,
              weakestTopic: match.weakestTopic || baseManaged.weakestTopic,
              struggles: match.struggles || baseManaged.struggles,
              lastActive: match.lastActive || baseManaged.lastActive,
              wri: match.wri ?? null,
              riskStatus: match.riskStatus ?? null,
              riskUpdatedAt: match.riskUpdatedAt ?? null,
              diagnosticScore: match.diagnosticScore ?? null,
              externalGradesAvg: match.externalGradesAvg ?? null,
              systemPerformanceAvg: match.systemPerformanceAvg ?? null,
              riskHistory: match.riskHistory,
              // Section/classroom: prefer registered's classSectionId so the
              // section management UI follows the user profile, but fall back
              // to managed's where registered is empty.
              grade: baseManaged.grade || match.grade,
              gradeLevel: baseManaged.gradeLevel || match.gradeLevel,
              section: baseManaged.section || match.section,
              classSectionId: baseManaged.classSectionId || match.classSectionId,
              classroomId: baseManaged.classroomId || match.classroomId,
              classMetadata: match.classMetadata || baseManaged.classMetadata,
              hasRegisteredAccount: true,
              source: 'both',
            };
            const sectionLookupKey = normalizeClassSectionId(merged.classSectionId || merged.classroomId);
            const resolvedClassName = resolveClassNameFor(merged.classroomId || '', sectionLookupKey, merged.className);
            return enrichStudentClassMetadata(toStudentView(merged, resolvedClassName));
          }

          // No managed match — pure registered row.
          const sectionLookupKey = normalizeClassSectionId(baseManaged.classSectionId || baseManaged.classroomId);
          const resolvedClassName = resolveClassNameFor(baseManaged.classroomId || '', sectionLookupKey, baseManaged.className);
          return enrichStudentClassMetadata(toStudentView(baseManaged, resolvedClassName));
        });

        // (Step 2) Surface managed students that have no registered account —
        // these are roster-only rows that need a "Create Account" CTA.
        const importOnlyStudents: StudentView[] = allManagedStudents
          .filter((managed) => !consumedManagedIds.has(managed.id))
          .map((managed) => {
            const taggedManaged: ManagedStudent = {
              ...managed,
              hasRegisteredAccount: false,
              source: 'import',
            };
            const sectionLookupKey = normalizeClassSectionId(taggedManaged.classSectionId || taggedManaged.classroomId);
            const resolvedClassName = resolveClassNameFor(taggedManaged.classroomId, sectionLookupKey, taggedManaged.className);
            return enrichStudentClassMetadata(toStudentView(taggedManaged, resolvedClassName));
          });

        const studentViews: StudentView[] = [...enrichedRegistered, ...importOnlyStudents];

        if (!isActive) return;
        setClasses((prev) => {
          if (classViews.length === 0 && prev.length > 0) {
            return prev;
          }
          return classViews;
        });
        setStudentsAreUnassignedPool(loadedAllStudentsFallback);
        setStudents((prev) => {
          if (studentViews.length === 0 && prev.length > 0) {
            return prev;
          }
          return studentViews;
        });

        // Load imported overview as a best-effort background merge so dashboard render is never blocked.
        // Per the registered-first contract, this background pass MUST NOT
        // introduce new student rows that bypass the registered/managed merge
        // — it is restricted to enriching class metadata and patching
        // already-known students.
        void apiService
          .getImportedClassOverview({
            limit: 3000,
            forceRefresh: dataRefreshNonce > 0,
          })
          .then((imported) => {
            if (!isActive) return;
            if (imported.warnings.length > 0) {
              console.warn('Imported class overview warnings:', imported.warnings.join(' '));
            }
            setClasses((prev) => mergeClassViews(prev, imported.classrooms.map(toImportedClassView)));
            setStudents((prev) => {
              if (prev.length === 0) return prev;
              const importedViews = imported.students.map(toImportedStudentView);
              // Build the set of dedupe keys present in the current
              // (registered-first) state. Anything not already present is
              // dropped so we never silently inject roster-only rows.
              const existingKeys = new Set<string>();
              prev.forEach((entry) => existingKeys.add(buildStudentMergeKey(entry)));
              const enrichmentOnly = importedViews.filter((entry) =>
                existingKeys.has(buildStudentMergeKey(entry))
              );
              if (enrichmentOnly.length === 0) return prev;
              return mergeStudentViews(prev, enrichmentOnly);
            });
          })
          .catch((importedErr) => {
            console.warn('Imported class overview merge unavailable:', importedErr);
          });

        // Subscribe to live activity
        const classroomIds = classrooms.map((c) => c.id);
        if (classroomIds.length > 0) {
          unsubActivity = subscribeToActivityFeed(classroomIds, (activities) => {
            if (!isActive) return;
            setLiveActivity(
              activities.map((a) => ({
                id: a.id,
                student: a.studentName,
                action: a.action,
                topic: a.topic,
                time: formatRelativeTime(a.timestamp.toDate()),
                type: a.type,
              }))
            );
          });
        }
      } catch (err) {
        console.error('Failed to load teacher data:', err);
        toast.error('Failed to load dashboard data');
      } finally {
        setDataLoading(false);
      }
    };

    fetchData();

    return () => {
      isActive = false;
      if (unsubActivity) unsubActivity();
    };
  }, [currentUser, dataRefreshNonce]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;

    void getTeacherDirectoryOptions('', 80)
      .then((teachers) => {
        if (!active) return;
        setTeacherDirectory(teachers);
      })
      .catch((err) => {
        console.warn('Failed to load teacher directory options:', err);
      });

    return () => {
      active = false;
    };
  }, [currentUser]);

  // The insight only depends on these fields; keying on their serialized form stops the AI call from
  // refiring when `students` gets a new array reference with the same values (roster merges, snapshots).
  const dailyInsightInputKey = useMemo(() => JSON.stringify(students.map((student) => ({
    name: student.name || 'Student',
    engagementScore: Number.isFinite(student.engagementScore) ? student.engagementScore : 0,
    avgQuizScore: Number.isFinite(student.avgScore) ? student.avgScore : 0,
    attendance: Number.isFinite(student.attendance) ? student.attendance : 0,
    riskLevel: student.riskLevel || 'low',
  }))), [students]);

  // Fetch AI daily insight when students data is available
  useEffect(() => {
    // SAFETY: dailyInsightInputKey is JSON.stringify of the DailyInsightRequest student rows built above.
    const studentData = JSON.parse(dailyInsightInputKey) as DailyInsightRequest['students'];
    if (studentData.length === 0) return;
    let active = true;
    const highRiskCount = studentData.filter((s) => s.riskLevel === 'high').length;
    const highRiskMessage = `${highRiskCount} students are at high risk of falling behind. Review their progress in the analytics view.`;

    const fetchInsight = async () => {
      setInsightLoading(true);
      try {
        const { data, fromFallback } = await apiService.getDailyInsightSafe({ students: studentData });
        if (!active) return;
        setDailyInsight(fromFallback && highRiskCount > 0 ? highRiskMessage : data.insight);
      } catch {
        if (active) setDailyInsight(highRiskMessage);
      } finally {
        if (active) setInsightLoading(false);
      }
    };

    void fetchInsight();
    return () => {
      active = false;
    };
  }, [dailyInsightInputKey]);

  // Computed stats
  const totalStudents = resolvedClassCounts.totalStudents;
  // Compute at-risk from actual student data (WRI-aware) instead of stale classrooms doc
  const totalAtRisk = students.filter(s => s.riskLevel === 'high').length;
  const avgPerformance = (() => {
    const scores = students.map(s => s.avgScore).filter(s => s > 0);
    return scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  })();

  const riskDistribution = [
    { name: 'High Risk', value: students.filter((s) => s.riskLevel === 'high').length, color: '#FF8B8B' },
    { name: 'Medium Risk', value: students.filter((s) => s.riskLevel === 'medium').length, color: '#F08386' },
    { name: 'Low Risk', value: students.filter((s) => s.riskLevel === 'low').length, color: '#75D06A' },
  ];

  // Gather weakest topics as topic performance data
  const topicCounts: Record<string, { total: number; sum: number }> = {};
  students.forEach((s) => {
    if (s.weakestTopic && s.weakestTopic !== 'N/A') {
      if (!topicCounts[s.weakestTopic]) topicCounts[s.weakestTopic] = { total: 0, sum: 0 };
      topicCounts[s.weakestTopic].total += 1;
      topicCounts[s.weakestTopic].sum += s.avgScore;
    }
  });
  const topicPerformance = Object.entries(topicCounts)
    .map(([topic, data]) => ({ topic, score: Math.round(data.sum / data.total) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 6);

  const handleViewClass = (classItem: ClassView) => {
    setSelectedClass(classItem);
    setActiveView('analytics');
  };

  const handleRequestDeleteClass = useCallback((classItem: ClassView) => {
    setDeleteClassError(null);
    setPendingDeleteClass(classItem);
  }, []);

  const closeDeleteClassDialog = useCallback(() => {
    if (deleteClassBusy) return;
    setPendingDeleteClass(null);
    setDeleteClassError(null);
  }, [deleteClassBusy]);

  const confirmDeleteClass = useCallback(async () => {
    if (!pendingDeleteClass || deleteClassBusy) return;
    const classItem = pendingDeleteClass;
    const classSectionId = (classItem.classSectionId || classItem.classMetadata?.classSectionId || '').trim();
    if (!classSectionId) {
      setDeleteClassError('This class is missing a section ID, so it cannot be deleted yet.');
      return;
    }

    const snapshotClasses = classes;
    const snapshotStudents = students;
    setDeleteClassBusy(true);
    setDeleteClassError(null);
    setDeletingClassId(classItem.id);
    // Optimistically drop the class and its students while the request is in flight.
    setClasses(prev => prev.filter(c => c.id !== classItem.id));
    setStudents(prev => prev.filter(s => {
      const studentSection = normalizeClassSectionId(s.classSectionId || s.classroomId);
      return studentSection !== normalizeClassSectionId(classSectionId);
    }));

    try {
      // TODO: picks up fixer service method with same signature (deleteClassSection(classSectionId)).
      await apiFetch<{ success: boolean; deletedDocs: number; classSectionId: string }>(
        `/api/class-section/${encodeURIComponent(classSectionId)}`,
        { method: 'DELETE' },
      );
      setPendingDeleteClass(null);
      toast.success(`Deleted ${classItem.name}.`);
      if (selectedClass && normalizeClassSectionId(selectedClass.classSectionId || '') === normalizeClassSectionId(classSectionId)) {
        setSelectedClass(null);
        setActiveView('dashboard');
      }
      setDataRefreshNonce((nonce) => nonce + 1);
    } catch (err) {
      console.error('Delete class section failed:', err);
      setClasses(snapshotClasses);
      setStudents(snapshotStudents);
      if (err instanceof ApiError && err.status === 403) {
        setDeleteClassError('You do not own this class section, so it cannot be deleted.');
      } else {
        setDeleteClassError('Failed to delete the class. Please try again.');
      }
      toast.error('Failed to delete class.');
    } finally {
      setDeleteClassBusy(false);
      setDeletingClassId(null);
    }
  }, [pendingDeleteClass, deleteClassBusy, classes, students, selectedClass]);

  const handleViewStudent = (student: StudentView) => {
    setSelectedStudent(student);
    setActiveView('intervention');
  };

  const handleBackToAnalytics = () => {
    setSelectedStudent(null);
    setActiveView('analytics');
  };

  const handleBackToDashboard = () => {
    setSelectedClass(null);
    setSelectedStudent(null);
    setActiveView('dashboard');
  };

  const handleAssignClassManager = async (classItem: ClassView, manager: TeacherDirectoryOption) => {
    if (!currentUser) {
      toast.error('Unable to assign manager: teacher context is missing.');
      return;
    }

    const parsed = parseClassName(classItem.classMetadata?.className || classItem.name);
    const classMetadata = resolveClassMetadata({
      metadata: classItem.classMetadata,
      classSectionId: classItem.classSectionId,
      className: classItem.name,
      grade: classItem.classMetadata?.grade || parsed.grade,
      gradeLevel: classItem.classMetadata?.gradeLevel,
      classification: classItem.classMetadata?.classification,
      strand: classItem.classMetadata?.strand,
      section: classItem.classMetadata?.section || parsed.section,
      schoolYear: classItem.classMetadata?.schoolYear || String(new Date().getFullYear()),
      ownerTeacherId: classItem.classMetadata?.ownerTeacherId || currentUser.uid,
      ownerTeacherName: classItem.classMetadata?.ownerTeacherName || teacherName,
      adviserTeacherId: classItem.classMetadata?.adviserTeacherId || currentUser.uid,
      adviserTeacherName: classItem.classMetadata?.adviserTeacherName || teacherName,
      managerId: manager.uid,
      managerName: manager.name,
    });

    const classSectionId = classMetadata.classSectionId || buildClassSectionId(classMetadata.grade || parsed.grade, classMetadata.section || parsed.section);
    if (!classSectionId) {
      toast.error('Unable to assign manager: missing class section ID.');
      return;
    }

    setManagerUpdating(true);
    try {
      await assignClassSectionManager({
        classSectionId,
        className: classMetadata.className || classItem.name,
        grade: classMetadata.grade || parsed.grade,
        gradeLevel: classMetadata.gradeLevel || normalizeGradeLevel(classMetadata.grade || parsed.grade) || classMetadata.grade || parsed.grade,
        classification: classMetadata.classification || inferClassification(classMetadata.gradeLevel || classMetadata.grade) || undefined,
        strand: classMetadata.strand || inferStrand(classMetadata.className, classMetadata.section) || undefined,
        section: classMetadata.section || parsed.section,
        schoolYear: classMetadata.schoolYear || String(new Date().getFullYear()),
        ownerTeacherId: classMetadata.ownerTeacherId || currentUser.uid,
        ownerTeacherName: classMetadata.ownerTeacherName || teacherName,
        managerId: manager.uid,
        managerName: manager.name,
      });

      const updatedMetadata = resolveClassMetadata({
        metadata: classMetadata,
        classSectionId,
        managerId: manager.uid,
        managerName: manager.name,
      });
      const normalizedTargetSection = normalizeClassSectionId(classSectionId);

      setClasses((prev) =>
        prev.map((entry) => {
          const entrySectionId = normalizeClassSectionId(entry.classSectionId);
          if (entrySectionId !== normalizedTargetSection) return entry;
          return {
            ...entry,
            name: updatedMetadata.className || entry.name,
            classSectionId: updatedMetadata.classSectionId || entry.classSectionId,
            classMetadata: updatedMetadata,
            gradeLevel: updatedMetadata.gradeLevel || entry.gradeLevel,
            classification: updatedMetadata.classification || entry.classification,
            strand: updatedMetadata.strand || entry.strand,
            managerId: manager.uid,
            managerName: manager.name,
          };
        })
      );

      setStudents((prev) =>
        prev.map((entry) => {
          const studentSection = normalizeClassSectionId(entry.classSectionId || entry.classroomId);
          if (studentSection !== normalizedTargetSection) return entry;
          const mergedMetadata = resolveClassMetadata({
            metadata: entry.classMetadata,
            classSectionId: updatedMetadata.classSectionId || entry.classSectionId,
            className: entry.className || updatedMetadata.className,
            grade: entry.grade || updatedMetadata.grade,
            gradeLevel: entry.gradeLevel || updatedMetadata.gradeLevel,
            classification: entry.classification || updatedMetadata.classification,
            strand: entry.strand || updatedMetadata.strand,
            section: entry.section || updatedMetadata.section,
            managerId: manager.uid,
            managerName: manager.name,
          });

          return {
            ...entry,
            classMetadata: mergedMetadata,
            gradeLevel: mergedMetadata.gradeLevel || entry.gradeLevel,
            classification: mergedMetadata.classification || entry.classification,
            strand: mergedMetadata.strand || entry.strand,
            managerId: manager.uid,
            managerName: manager.name,
          };
        })
      );

      setSelectedClass((prev) => {
        if (!prev) return prev;
        const prevSection = normalizeClassSectionId(prev.classSectionId);
        if (prevSection !== normalizedTargetSection) return prev;
        return {
          ...prev,
          classMetadata: updatedMetadata,
          managerId: manager.uid,
          managerName: manager.name,
          gradeLevel: updatedMetadata.gradeLevel || prev.gradeLevel,
          classification: updatedMetadata.classification || prev.classification,
          strand: updatedMetadata.strand || prev.strand,
        };
      });

      toast.success(`Assigned ${manager.name} as section manager.`);
    } catch (error) {
      console.error('Failed to assign class manager:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to assign class manager');
    } finally {
      setManagerUpdating(false);
    }
  };

  const handleOpenCreateAccount = useCallback((student: StudentView) => {
    setCreateAccountSeed({
      rosterId: student.id,
      name: student.name,
      lrn: student.lrn,
      email: student.email,
      grade: student.grade,
      section: student.section,
      classSectionId: student.classSectionId,
    });
  }, []);

  const handleAccountCreated = useCallback(
    (result: { uid: string; email: string; temporaryPassword: string; rosterId: string }) => {
      setStudents((prev) =>
        prev.map((entry) =>
          entry.id === result.rosterId
            ? {
              ...entry,
              hasRegisteredAccount: true,
              source: 'both',
              accountUid: result.uid,
              email: result.email || entry.email,
            }
            : entry,
        ),
      );
      // Trigger a quiet background refresh so the new uid-keyed registered
      // record replaces the import row on the next pass.
      setDataRefreshNonce((nonce) => nonce + 1);
    },
    [],
  );

  const handleReassignSection = useCallback(
    async (
      student: StudentView,
      target: { classSectionId: string; grade: string; section: string },
    ) => {
      if (!currentUser) {
        toast.error('Cannot reassign section without an authenticated teacher.');
        return;
      }
      const teacherId = currentUser.uid;
      const targetSectionId = (target.classSectionId || '').trim();
      if (!targetSectionId) {
        toast.error('Pick a target section first.');
        return;
      }

      setReassignBusyId(student.id);
      try {
        await reassignStudentSection({
          studentId: student.accountUid || student.id,
          isRegisteredAccount: !!student.hasRegisteredAccount,
          newClassSectionId: targetSectionId,
          newGrade: target.grade,
          newSection: target.section,
          previousClassSectionId: student.classSectionId,
          teacherId,
          teacherName,
          schoolYear:
            student.classMetadata?.schoolYear || String(new Date().getFullYear()),
        });

        setStudents((prev) =>
          prev.map((entry) => {
            if (entry.id !== student.id) return entry;
            const refreshedMetadata = resolveClassMetadata({
              metadata: entry.classMetadata,
              classSectionId: targetSectionId,
              className: entry.className,
              grade: target.grade,
              section: target.section,
            });
            return {
              ...entry,
              grade: target.grade,
              section: target.section,
              classSectionId: targetSectionId,
              classroomId: targetSectionId,
              classMetadata: refreshedMetadata,
            };
          }),
        );
        toast.success(`Moved ${student.name} to ${target.grade} - ${target.section}.`);
      } catch (err) {
        console.error('Section reassignment failed:', err);
        toast.error(err instanceof Error ? err.message : 'Failed to reassign section.');
      } finally {
        setReassignBusyId(null);
      }
    },
    [currentUser, teacherName],
  );

  const handleRemoveStudent = useCallback(
    async (student: StudentView) => {
      if (!currentUser) return;
      setPendingRemoveStudent(student);
    },
    [currentUser],
  );

  const confirmRemoveStudent = useCallback(async () => {
    if (!currentUser || !pendingRemoveStudent) return;
    const student = pendingRemoveStudent;
    setPendingRemoveStudent(null);
    const classSectionId = student.classSectionId || student.classroomId || '';
    if (!classSectionId) {
      toast.error('Cannot determine class section for this student.');
      return;
    }
    try {
      await removeStudentFromClass(student.accountUid || student.id, classSectionId);
      setStudents((prev) => prev.filter((s) => s.id !== student.id));
      toast.success(`Removed ${student.name} from class.`);
    } catch (err) {
      console.error('Remove student failed:', err);
      toast.error('Failed to remove student.');
    }
  },
    [currentUser, pendingRemoveStudent],
  );

  useEffect(() => {
    const updateViewport = () => {
      const nextIsMobile = window.innerWidth < 1024;
      setIsMobileViewport(nextIsMobile);
      if (nextIsMobile) {
        setSidebarCollapsed(false);
      }
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    if (!isMobileViewport) return;
    setOpenMobileMenu(null);
  }, [activeView, isMobileViewport]);

  // Declared after the effect above so a guide-opened submenu survives the view switch it causes.
  useEffect(() => {
    if (!teacherTour.isOpen || !isMobileViewport) return;
    const menu = tourStep?.menu;
    setOpenMobileMenu(menu === 'teaching' || menu === 'insights' || menu === 'tools' ? menu : null);
  }, [teacherTour.isOpen, tourStep, activeView, isMobileViewport]);

  const availableClasses = useMemo(() => {
    return managedClasses.length > 0 ? managedClasses : classes;
  }, [managedClasses, classes]);

  const classSectionIdFor = useCallback((classItem: ClassView): string | undefined => {
    if (classItem.classMetadata?.classSectionId) return classItem.classMetadata.classSectionId;
    if (classItem.classSectionId) return classItem.classSectionId;
    const parsed = parseClassName(classItem.classMetadata?.className || classItem.name);
    return buildClassSectionId(parsed.grade, parsed.section) || undefined;
  }, []);

  const [competencyPickerOpen, setCompetencyPickerOpen] = useState(false);

  const handleSidebarNav = (view: View) => {
    setActiveView(view);
    if (view !== 'analytics' && view !== 'competency') {
      setSelectedClass(null);
    }
    setSelectedStudent(null);
  };

  const selectedClassSectionId = useMemo(() => {
    if (!selectedClass) return undefined;
    return classSectionIdFor(selectedClass);
  }, [selectedClass, classSectionIdFor]);

  const effectiveAnalyticsClass = useMemo(() => {
    if (selectedClass) return selectedClass;
    return availableClasses[0] || null;
  }, [selectedClass, availableClasses]);

  const effectiveClassColor = useMemo(() => {
    if (!effectiveAnalyticsClass) return undefined;
    const idx = availableClasses.findIndex(c => c.id === effectiveAnalyticsClass.id);
    return CLASS_COLORS[Math.max(0, idx) % CLASS_COLORS.length];
  }, [effectiveAnalyticsClass, availableClasses]);

  const filteredStudentsForAnalytics = useMemo(() => {
    if (!effectiveAnalyticsClass) return students;
    return students.filter((student) => isStudentInClass(student, effectiveAnalyticsClass));
  }, [effectiveAnalyticsClass, students]);

  if (dataLoading) {
    return <AppLoadingScreen message="Loading dashboard..." />;
  }

  return (
    <div className="relative flex h-dvh w-full bg-background overflow-hidden pl-safe pr-safe">

      {/* Collapsible Sidebar (Desktop lg+) */}
      <motion.aside
        initial={false}
        animate={{
          width: sidebarCollapsed && !sidebarHovered ? 80 : 280,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
        onMouseEnter={() => sidebarCollapsed && setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className="hidden lg:flex static bg-[#f7f9fc] rounded-3xl border border-[#dde3eb] flex-col shadow-sm p-5 overflow-y-auto pb-6 shrink-0"
      >
        {/* Logo & Toggle */}
        <div className={`mb-8 flex items-center ${sidebarCollapsed && !sidebarHovered ? 'justify-center' : 'justify-between'}`}>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-r from-[#7274ED] to-[#a855f7] rounded-2xl flex items-center justify-center shadow-md flex-shrink-0">
              <img src="/avatar/avatar_icon.png" alt="MathPulse AI" className="w-10 h-10 object-contain drop-shadow-md" />
            </div>
            {(!sidebarCollapsed || sidebarHovered) && (
              <div>
                <h1 className="text-base font-semibold font-display text-[#0a1628] whitespace-nowrap">MathPulse AI</h1>
              </div>
            )}
          </div>
          {(!sidebarCollapsed || sidebarHovered) && (
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-2 hover:bg-[#dde3eb] rounded-lg transition-colors text-[#5a6578]"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
            </motion.button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-5">
          {/* Teaching Section */}
          <div>
            {sidebarCollapsed && !sidebarHovered ? (
              <div className="px-4 mb-2 flex items-center gap-2">
                <div className="flex-1 h-[1px] bg-[#dde3eb]"></div>
              </div>
            ) : (
              <p className="px-4 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Teaching</p>
            )}
            <div className="space-y-1">
              <NavItem
                icon={LayoutDashboard}
                label="Dashboard" tourNav="dashboard"
                active={activeView === 'dashboard'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={handleBackToDashboard}
                forceExpanded={isMobileViewport}
              />
              <NavItem
                icon={BookOpen}
                label="My Classes" tourNav="analytics"
                active={activeView === 'analytics' || activeView === 'intervention'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => handleSidebarNav('analytics')}
                forceExpanded={isMobileViewport}
              />
              <NavItem
                icon={Calendar}
                label="Schedule & Calendar" tourNav="calendar"
                active={activeView === 'calendar'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => setActiveView('calendar')}
                forceExpanded={isMobileViewport}
              />
            </div>
          </div>

          {/* Insights Section */}
          <div>
            {sidebarCollapsed && !sidebarHovered ? (
              <div className="px-4 mb-2 flex items-center gap-2">
                <div className="flex-1 h-[1px] bg-[#dde3eb]"></div>
              </div>
            ) : (
              <p className="px-4 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Insights</p>
            )}
            <div className="space-y-1">
              <NavItem
                icon={Target}
                label="Topic Mastery" tourNav="topic_mastery"
                active={activeView === 'topic_mastery'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => handleSidebarNav('topic_mastery')}
                forceExpanded={isMobileViewport}
              />
              <NavItem
                icon={Users}
                label="Competency Matrix" tourNav="competency"
                active={activeView === 'competency'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => handleSidebarNav('competency')}
                forceExpanded={isMobileViewport}
              />
            </div>
          </div>

          {/* AI & Tools Section */}
          <div>
            {sidebarCollapsed && !sidebarHovered ? (
              <div className="px-4 mb-2 flex items-center gap-2">
                <div className="flex-1 h-[1px] bg-[#dde3eb]"></div>
              </div>
            ) : (
              <p className="px-4 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">AI & Tools</p>
            )}
            <div className="space-y-1">
              <NavItem
                icon={ClipboardCheck}
                label="AI Quiz Maker" tourNav="quiz_maker"
                active={activeView === 'quiz_maker'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => setActiveView('quiz_maker')}
                forceExpanded={isMobileViewport}
              />
              <NavItem
                icon={Database}
                label="Question Bank" tourNav="question_bank"
                active={activeView === 'question_bank'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => setActiveView('question_bank')}
                forceExpanded={isMobileViewport}
              />
              <NavItem
                icon={FileSpreadsheet}
                label="Data Import" tourNav="import"
                active={activeView === 'import'}
                collapsed={sidebarCollapsed && !sidebarHovered}
                onClick={() => setActiveView('import')}
                forceExpanded={isMobileViewport}
              />
            </div>
          </div>
        </nav>

      </motion.aside>

      {/* Main Content + Right Sidebar */}
      <div className="flex-1 min-h-0 flex overflow-hidden bg-gradient-to-br from-[#eef2ff] via-[#f5f3ff] to-[#fff7ed]">

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Header */}
          {['dashboard', 'analytics', 'intervention', 'competency', 'topic_mastery', 'calendar', 'notifications', 'question_bank', 'import', 'quiz_maker'].includes(activeView) && (
            <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3.5 sm:px-6 xl:px-8 py-3 sm:py-4 short:py-1.5 flex-shrink-0 z-30 w-full min-w-0 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <div className="flex flex-row items-center justify-between gap-2 sm:gap-4 mb-0 w-full min-w-0">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div className="min-w-0 flex-1">
                    <h1 className="font-display text-base sm:text-xl lg:text-[24px] font-black text-slate-900 dark:text-white tracking-tight leading-tight line-clamp-2">
                      {activeView === 'dashboard' && 'Teacher Dashboard'}
                      {activeView === 'analytics' && 'Class Analytics'}
                      {activeView === 'intervention' && 'Intervention Center'}
                      {activeView === 'competency' && 'Student Competency'}
                      {activeView === 'topic_mastery' && 'Topic Mastery'}
                      {activeView === 'calendar' && 'Academic Calendar'}
                      {activeView === 'notifications' && 'Notifications'}
                      {activeView === 'question_bank' && 'Question Bank'}
                      {activeView === 'import' && 'Data Import'}
                      {activeView === 'quiz_maker' && 'AI Quiz Maker'}
                    </h1>
                    <p className="font-body text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 font-medium short:hidden">
                      {activeView === 'dashboard' && `Welcome back, ${teacherName}`}
                      {activeView === 'analytics' && 'Analyze class performance and risk metrics.'}
                      {activeView === 'intervention' && 'Identify and support at-risk students.'}
                      {activeView === 'competency' && 'Track student learning competencies.'}
                      {activeView === 'topic_mastery' && 'Mastery breakdown across math topics.'}
                      {activeView === 'calendar' && 'Schedules, deadlines, and events.'}
                      {activeView === 'notifications' && 'Recent student and system alerts.'}
                      {activeView === 'question_bank' && 'Manage curriculum quiz questions.'}
                      {activeView === 'import' && 'Upload spreadsheets and curriculum docs.'}
                      {activeView === 'quiz_maker' && 'Create AI-generated curriculum quizzes.'}
                    </p>
                  </div>
                  {/* Quick teacher stats */}
                  {activeView === 'dashboard' && (
                    <div data-tour="teacher-quick-stats" className="hidden xl:flex items-center gap-2 ml-4 mt-1">
                      <button
                        type="button"
                        onClick={() => setActiveView('competency')}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#f3e8ff] dark:bg-purple-950/40 border border-[#e9d5ff] dark:border-purple-800/60 rounded-full shadow-2xs hover:shadow-xs hover:bg-[#ede9fe] hover:border-purple-300 cursor-pointer transition-all active:scale-95"
                        title="View student competency matrix"
                      >
                        <Users size={13} className="text-[#9333ea] dark:text-purple-300" />
                        <span className="text-xs font-display font-bold text-[#9333ea] dark:text-purple-300 tabular-nums">{totalStudents} students</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('intervention')}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#ffe4e6] dark:bg-rose-950/40 border border-[#fecdd3] dark:border-rose-800/60 rounded-full shadow-2xs hover:shadow-xs hover:bg-[#fecdd3]/70 hover:border-rose-300 cursor-pointer transition-all active:scale-95"
                        title="View at-risk intervention"
                      >
                        <AlertTriangle size={13} className="text-[#e11d48] dark:text-rose-300" />
                        <span className="text-xs font-display font-bold text-[#e11d48] dark:text-rose-300 tabular-nums">{totalAtRisk} at risk</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('analytics')}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#dcfce7] dark:bg-emerald-950/40 border border-[#bbf7d0] dark:border-emerald-800/60 rounded-full shadow-2xs hover:shadow-xs hover:bg-[#bbf7d0]/70 hover:border-emerald-300 cursor-pointer transition-all active:scale-95"
                        title="View class analytics"
                      >
                        <TrendingUp size={13} className="text-[#15803d] dark:text-emerald-300" />
                        <span className="text-xs font-display font-bold text-[#15803d] dark:text-emerald-300 tabular-nums">{avgPerformance}% avg</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2.5 max-sm:pointer-coarse:gap-2 shrink-0">
                  <PageGuideConfirm
                    guide={teacherPageTour(activeView)?.label ?? null}
                    audience="teacher"
                    onPlay={() => teacherTour.start(teacherPageTour(activeView) ? activeView : null)}
                  >
                    <button
                      type="button"
                      data-tour="page-guide"
                      className="relative w-9 h-9 sm:w-11 sm:h-11 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 flex items-center justify-center bg-white/70 hover:bg-white dark:bg-slate-900/60 rounded-2xl backdrop-blur-xl shadow-[0_4px_16px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] border border-white/80 dark:border-white/10 text-slate-700 dark:text-slate-100 hover:text-purple-600 hover:border-purple-200 transition-all cursor-pointer active:scale-95 shrink-0"
                      title="Guide for this page"
                      aria-label="Guide for this page"
                    >
                      <CircleHelp size={16} className="sm:w-[18px] sm:h-[18px]" />
                    </button>
                  </PageGuideConfirm>

                  {/* AI Insights Button */}
                  <div className="relative group">
                    <button
                      type="button"
                      onClick={() => {
                        setInsightModalOpen(true);
                        setInsightDismissed(true);
                      }}
                      className="relative w-9 h-9 sm:w-11 sm:h-11 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 flex items-center justify-center bg-white/70 hover:bg-white dark:bg-slate-900/60 rounded-2xl backdrop-blur-xl shadow-[0_4px_16px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] border border-white/80 dark:border-white/10 text-[#a855f7] hover:border-purple-200 transition-all cursor-pointer active:scale-95 sm:hover:scale-[1.02] shrink-0"
                      aria-label="View AI Insight"
                    >
                      <Sparkles size={16} className="sm:w-[18px] sm:h-[18px]" />
                      {!insightDismissed && dailyInsight && (
                        <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500 border border-white" />
                        </span>
                      )}
                    </button>
                    <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-[10px] bg-[#1e293b] text-white px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                      AI Insight
                    </span>
                  </div>

                  {/* Schedule & Activity Drawer Toggle — available on dashboard */}
                  {activeView === 'dashboard' && (
                    <button
                      type="button"
                      data-tour="teacher-schedule-toggle"
                      onClick={() => setShowMobileCalendar((v) => !v)}
                      className={`relative w-9 h-9 sm:w-11 sm:h-11 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 flex items-center justify-center rounded-2xl backdrop-blur-xl border transition-all cursor-pointer active:scale-95 sm:hover:scale-[1.02] shrink-0 ${
                        showMobileCalendar
                          ? 'bg-violet-600 border-violet-600 text-white shadow-xs ring-2 ring-violet-500/20'
                          : 'bg-white/70 dark:bg-slate-900/60 border-white/80 dark:border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] hover:bg-white/95 text-slate-700 hover:text-violet-600'
                      }`}
                      aria-label={showMobileCalendar ? 'Close schedule and activity panel' : 'Open schedule and activity panel'}
                      title={showMobileCalendar ? 'Close schedule' : 'Schedule & Activity'}
                    >
                      <Calendar size={16} className="sm:w-[18px] sm:h-[18px]" />
                      {liveActivity.length > 0 && (
                        <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-2 h-2 bg-emerald-500 rounded-full border border-white" />
                      )}
                    </button>
                  )}

                  {/* Notification Bell (Portaled z-[250] with wiggle animation & unread badge) */}
                  <div data-tour="notifications" className="flex">
                    <NotificationBell onViewAll={() => setActiveView('notifications')} />
                  </div>

                  {/* Profile Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="w-9 h-9 sm:w-11 sm:h-11 pointer-coarse:w-11 pointer-coarse:h-11 rounded-full overflow-hidden backdrop-blur-xl bg-white/70 dark:bg-slate-900/60 border border-white/80 dark:border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] flex items-center justify-center hover:ring-2 hover:ring-purple-400 focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:outline-hidden transition-all active:scale-95 cursor-pointer data-[state=open]:ring-2 data-[state=open]:ring-purple-500 shrink-0 p-0"
                        data-tour-group="Profile"
                        aria-label={`Profile menu: ${teacherName || 'Teacher'}`}
                        title={teacherName || 'Teacher'}
                      >
                        <UserAvatar
                          src={userProfile?.photo}
                          name={teacherName || 'Teacher'}
                          gender={userProfile?.gender}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={8} className="w-56 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-1.5 shadow-xl z-50">
                      <DropdownMenuLabel className="px-3 py-2 font-normal">
                        <div className="flex flex-col space-y-0.5 min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate font-display">{teacherName || 'Teacher'}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{currentUser?.email || userProfile?.email || 'Teacher Account'}</p>
                        </div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator className="my-1 bg-slate-200/60 dark:bg-white/10" />
                      <DropdownMenuItem
                        onClick={handleNavigateToProfile}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-600 dark:hover:text-purple-300 transition-colors cursor-pointer"
                      >
                        <div className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <UserIcon size={14} />
                        </div>
                        <span>My Profile</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleNavigateToSettings}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-600 dark:hover:text-purple-300 transition-colors cursor-pointer"
                      >
                        <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <SettingsIcon size={14} />
                        </div>
                        <span>Settings</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="my-1 bg-slate-200/60 dark:bg-white/10" />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setShowLogoutConfirm(true)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <div className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <LogOutIcon size={14} />
                        </div>
                        <span>Sign Out</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </header>
          )}

          {/* View Content */}
          <main className={`@container flex-1 min-h-0 flex flex-col ${activeView === 'intervention' || activeView === 'analytics' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeView}
                data-tour-page={activeView}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="w-full min-h-full flex flex-col"
              >
                {activeView === 'dashboard' && (
                  <DashboardView
                    classes={managedClassesWithResolvedCounts}
                    liveActivity={liveActivity}
                    onViewClass={handleViewClass}
                    onDeleteClass={handleRequestDeleteClass}
                    deletingClassId={deletingClassId}
                    onViewAllClasses={() => setActiveView('analytics')}
                    onViewActivityStudent={(name) => {
                      const match = students.find(s => s.name === name);
                      if (match) handleViewStudent(match);
                    }}
                    dailyInsight={dailyInsight}
                    insightLoading={insightLoading}
                    isInsightDismissed={insightDismissed}
                    onDismissInsight={() => setInsightDismissed(true)}
                    onOpenInsightModal={() => { setInsightModalOpen(true); setInsightDismissed(true); }}
                    totalStudents={totalStudents}
                    totalAtRisk={totalAtRisk}
                    avgPerformance={avgPerformance}
                    onCreateClass={() => setShowCreateClassModal(true)}
                    unassignedStudentCount={unassignedStudents.length}
                  />
                )}
                {activeView === 'analytics' && effectiveAnalyticsClass && (
                  <AnalyticsView
                    selectedClass={effectiveAnalyticsClass}
                    students={filteredStudentsForAnalytics}
                    allStudents={students}
                    allClasses={availableClasses}
                    riskDistribution={riskDistribution}
                    topicPerformance={topicPerformance}
                    onViewStudent={handleViewStudent}
                    onCreateAccount={handleOpenCreateAccount}
                    onReassignSection={handleReassignSection}
                    reassignBusyId={reassignBusyId}
                    onBack={() => setActiveView('dashboard')}
                    onSelectClass={(classItem) => setSelectedClass(classItem)}
                    onCreateClass={() => setShowCreateClassModal(true)}
                    teacherOptions={teacherDirectory}
                    managerUpdating={managerUpdating}
                    onAssignManager={(manager) => handleAssignClassManager(effectiveAnalyticsClass, manager)}
                    onOpenProfile={handleNavigateToProfile}
                    classColor={effectiveClassColor}
                    insightDismissed={insightDismissed}
                    onOpenInsightModal={() => setInsightModalOpen(true)}
                    onAddStudents={() => setShowAddStudentsModal(true)}
                    onRemoveStudent={handleRemoveStudent}
                  />
                )}
                {activeView === 'analytics' && !effectiveAnalyticsClass && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="h-full overflow-y-auto p-6 pb-32 sm:pb-36 lg:pb-12"
                  >
                    <div data-tour="class-empty" className="bg-card border border-border rounded-2xl p-8 shadow-sm max-w-2xl">
                      <div className="w-12 h-12 rounded-xl bg-[#a855f7]/20 text-[#a855f7] flex items-center justify-center mb-4">
                        <BarChart3 size={24} />
                      </div>
                      <h2 className="text-2xl font-display font-semibold text-foreground mb-2">Class Analytics</h2>
                      <p className="text-sm text-muted-foreground font-body leading-relaxed mb-4">No classes available yet. Create a class or import class records to unlock analytics views.</p>
                      <Button onClick={() => setShowCreateClassModal(true)} className="bg-[#a855f7] hover:bg-[#9333ea] text-white">
                        <Plus size={16} className="mr-1.5" />Create Class
                      </Button>
                    </div>
                  </motion.div>
                )}
                {activeView === 'intervention' && !selectedStudent && (
                  totalAtRisk === 0 ? (
                    <ToolsPlaceholderView
                      icon={AlertTriangle}
                      title="No students at risk"
                      description="No students are currently at high risk. Open My Classes to review every student."
                    />
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 pb-32 sm:pb-36 lg:pb-12">
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {students
                          .filter((candidate) => candidate.riskLevel === 'high')
                          .map((candidate) => (
                            <StudentCard
                              key={buildStudentViewKey(candidate)}
                              student={candidate}
                              onViewStudent={handleViewStudent}
                              onCreateAccount={handleOpenCreateAccount}
                            />
                          ))}
                      </div>
                    </div>
                  )
                )}
                {activeView === 'intervention' && selectedStudent && (
                  <InterventionView
                    student={applyRiskOverride(selectedStudent, riskOverrides.get(selectedStudent.id))}
                    onRiskOverride={async (level) => {
                      if (!currentUser) return;
                      const studentId = selectedStudent.id;
                      await setRiskOverride(currentUser.uid, studentId, level);
                      setRiskOverrides((current) => {
                        const next = new Map(current);
                        if (level) next.set(studentId, level);
                        else next.delete(studentId);
                        return next;
                      });
                    }}
                    teacherId={currentUser?.uid || ''}
                    teacherName={teacherName}
                    initialCache={interventionCacheRef.current.get(selectedStudent.id)}
                    onCacheUpdate={(id, cache) => interventionCacheRef.current.set(id, cache)}
                    onStudentUpdated={(changedStudent) => {
                      const updatedStudent = applyRiskOverride(changedStudent, undefined);
                      const previousStudentKey = selectedStudent ? buildStudentViewKey(selectedStudent) : null;
                      setSelectedStudent(updatedStudent);
                      setStudents((prev) =>
                        prev.map((item) => {
                          const itemKey = buildStudentViewKey(item);
                          const matchesPreviousKey = previousStudentKey ? itemKey === previousStudentKey : false;
                          const matchesExactIdentity =
                            item.id === updatedStudent.id
                            && normalizeClassSectionId(item.classSectionId) === normalizeClassSectionId(updatedStudent.classSectionId);
                          return matchesPreviousKey || matchesExactIdentity ? updatedStudent : item;
                        })
                      );
                    }}
                    onBack={handleBackToAnalytics}
                    onNavigateToQuizMaker={(tab) => {
                      setActiveView('quiz_maker');
                      // pass tab hint via sessionStorage so QuizMaker can pick it up
                      if (tab) sessionStorage.setItem('quizMakerInitialTab', tab);
                    }}
                  />
                )}
                {activeView === 'topic_mastery' && (
                  <TopicMasteryView
                    classSectionId={selectedClassSectionId}
                    classOptions={availableClasses.flatMap((classItem) => {
                      const sectionId = classSectionIdFor(classItem);
                      return sectionId ? [{ sectionId, name: classItem.name }] : [];
                    })}
                    onClassSectionChange={(sectionId) => {
                      setSelectedClass(availableClasses.find((classItem) => classSectionIdFor(classItem) === sectionId) || null);
                    }}
                    onOpenProfile={handleNavigateToProfile}
                    activeTab={topicMasteryTab}
                    onTabChange={setTopicMasteryTab}
                    teacherId={currentUser?.uid || ''}
                  />
                )}
                {activeView === 'competency' && effectiveAnalyticsClass && !competencyPickerOpen && (
                  <StudentCompetencyTable
                    classSectionId={classSectionIdFor(effectiveAnalyticsClass)}
                    className={effectiveAnalyticsClass.name}
                    fallbackStudents={students}
                    onBack={() => {
                      setSelectedClass(null);
                      setCompetencyPickerOpen(true);
                    }}
                    onOpenProfile={handleNavigateToProfile}
                    insightDismissed={insightDismissed}
                    onOpenInsightModal={() => setInsightModalOpen(true)}
                  />
                )}
                {activeView === 'competency' && (!effectiveAnalyticsClass || competencyPickerOpen) && classes.length > 0 && (
                  <ClassesOverviewMenu
                    classes={managedClassesWithResolvedCounts}
                    totalStudentCount={totalStudents}
                    onSelectClass={(cls) => {
                      setSelectedClass(cls);
                      setCompetencyPickerOpen(false);
                    }}
                    onOpenProfile={handleNavigateToProfile}
                    insightDismissed={insightDismissed}
                    onOpenInsightModal={() => setInsightModalOpen(true)}
                    viewType="competency"
                  />
                )}
                {activeView === 'competency' && !effectiveAnalyticsClass && classes.length === 0 && (
                  <ToolsPlaceholderView
                    icon={Users}
                    title="Student Competency"
                    description="No classes available yet. Import class records to view competency breakdowns."
                  />
                )}
                {activeView === 'import' && (
                  <DataImportView
                    classSectionId={selectedClassSectionId}
                    className={selectedClass?.name}
                    classMetadata={selectedClass?.classMetadata}
                    students={students}
                    classes={managedClasses.map(c => ({ id: c.id, name: c.name, classSectionId: c.classSectionId }))}
                    teacherId={currentUser?.uid || ''}
                    teacherName={teacherName}
                    onStudentsUpdated={(updated) => setStudents(updated)}
                    onBackToClasses={() => setActiveView('dashboard')}
                    onSelectClass={(sectionId) => setSelectedClass(sectionId ? managedClasses.find((classItem) => classSectionIdFor(classItem) === sectionId || classItem.id === sectionId) || null : null)}
                    onOpenProfile={handleNavigateToProfile}
                    onOpenInsightModal={() => { setInsightModalOpen(true); setInsightDismissed(true); }}
                    userPhoto={userProfile?.photo}
                    onNavigateToModuleAvailability={() => {
                      setTopicMasteryTab('availability');
                      setActiveView('topic_mastery');
                    }}
                    onImportedClassRecords={(payload) => {
                      const uploadedStudents = payload.students.map((item) =>
                        toUploadedStudentView(item, payload.classSectionId, payload.className, payload.classMetadata),
                      );

                      const resolvedClassMetadata = resolveClassMetadata({
                        metadata: payload.classMetadata,
                        classSectionId: payload.classSectionId,
                        className: payload.className,
                      });
                      const classSection = resolvedClassMetadata.classSectionId || 'imported_class';
                      const resolvedClassName = resolvedClassMetadata.className || 'Imported Class';
                      const atRiskCount = uploadedStudents.filter((item) => item.riskLevel === 'high').length;
                      const avgScore = uploadedStudents.length > 0
                        ? Math.round(uploadedStudents.reduce((sum, item) => sum + item.avgScore, 0) / uploadedStudents.length)
                        : 0;

                      const uploadedClass: ClassView = {
                        id: classSection,
                        name: resolvedClassName,
                        classSectionId: classSection,
                        classMetadata: {
                          ...resolvedClassMetadata,
                          classSectionId: classSection,
                          className: resolvedClassName,
                        },
                        schedule: 'Mon-Fri',
                        studentCount: uploadedStudents.length,
                        avgScore,
                        atRiskCount,
                        riskLevel: atRiskCount >= 5 ? 'high' : atRiskCount >= 2 ? 'medium' : 'low',
                      };

                      setStudents((prev) => mergeStudentViews(prev, uploadedStudents));
                      setClasses((prev) => mergeClassViews(prev, [uploadedClass]));
                    }}
                    onDataChanged={() => setDataRefreshNonce((prev) => prev + 1)}
                  />
                )}
                {activeView === 'notifications' && (
                  <TeacherNotificationsView
                    liveActivity={liveActivity}
                    atRiskStudents={students
                      .filter(s => s.riskLevel === 'high')
                      .map(s => ({ name: s.name, riskLevel: s.riskLevel, weakestTopic: s.weakestTopic }))}
                    onOpenProfile={handleNavigateToProfile}
                    onOpenInsightModal={() => { setInsightModalOpen(true); setInsightDismissed(true); }}
                    userPhoto={userProfile?.photo}
                    teacherName={teacherName}
                  />
                )}
                {activeView === 'calendar' && (
                  <TeacherCalendarView
                    classes={classes}
                    teacherId={currentUser?.uid}
                  />
                )}
                {/* Edit records view is now handled internally by DataImportView */}
                {activeView === 'quiz_maker' && (
                  <QuizMaker
                    onBack={() => {
                      const returnTo = sessionStorage.getItem('quizMakerReturnTo');
                      sessionStorage.removeItem('quizMakerReturnTo');
                      sessionStorage.removeItem('quizMakerInitialTab');
                      // SAFETY: trusted internal value already conforms to the asserted type.
                      setActiveView((returnTo === 'intervention' ? 'intervention' : 'dashboard') as View);
                    }}
                    onOpenProfile={handleNavigateToProfile}
                    onOpenInsightModal={() => { setInsightModalOpen(true); setInsightDismissed(true); }}
                    userPhoto={userProfile?.photo}
                    teacherName={teacherName}
                  />
                )}
                {activeView === 'question_bank' && (
                  <QuestionBankPanel
                    onOpenProfile={handleNavigateToProfile}
                    onOpenInsightModal={() => { setInsightModalOpen(true); setInsightDismissed(true); }}
                    userPhoto={userProfile?.photo}
                    teacherName={teacherName}
                  />
                )}
                {activeView === 'profile' && (
                  <TeacherProfilePage
                    profileData={effectiveProfileData}
                    onSaveProfile={onSaveProfile ?? (() => {})}
                    onBack={() => setActiveView(previousView || 'dashboard')}
                    previousTabName="Dashboard"
                    onNavigateToSettings={handleNavigateToSettings}
                  />
                )}
                {activeView === 'settings' && (
                  <TeacherSettingsPage
                    settingsData={userSettings}
                    onSaveSettings={onSaveSettings ?? (async () => {})}
                    onApplySettingsPreview={onApplySettingsPreview}
                    onExportData={onExportData}
                    onClearCache={onClearCache}
                    onBack={() => setActiveView(previousView || 'dashboard')}
                    previousTabName="Dashboard"
                    onNavigateToProfile={handleNavigateToProfile}
                    onReplayTour={teacherTour.start}
                    tourPages={teacherTourPages}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

      </div>

      {/* Mobile Bottom Navigation Bar (Student-Aligned Grouped Popups) */}
      {isMobileViewport && (
        <nav
          ref={mobileNavRef}
          data-tour-sticky=""
          aria-label="Bottom Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 before:absolute before:inset-0 before:-z-10 before:pointer-events-none before:backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] px-2 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] lg:hidden touch-manipulation"
        >
          {/* Backdrop for open popup */}
          {openMobileMenu !== null && (
            <button
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 z-30 bg-black/10 backdrop-blur-[0.5px]"
              onClick={() => setOpenMobileMenu(null)}
            />
          )}

          {/* 1. TEACHING Popup (My Classes + Calendar) */}
          <AnimatePresence>
            {openMobileMenu === 'teaching' && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute bottom-[calc(100%+12px)] left-4 sm:left-8 z-40 bg-white/95 backdrop-blur-xl border border-violet-200 shadow-[0_12px_36px_rgba(124,58,237,0.18)] rounded-2xl p-1.5 flex flex-col gap-1 w-52"
              >
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 mb-0.5">
                  Teaching
                </div>

                <button
                  type="button"
                  data-tour-nav="analytics"
                  onClick={() => {
                    handleSidebarNav('analytics');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'analytics' || activeView === 'intervention'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'analytics' || activeView === 'intervention' ? 'bg-white/20' : 'bg-violet-100 text-violet-600'
                    }`}>
                      <BookOpen size={16} aria-hidden="true" />
                    </div>
                    <span>My Classes</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                <button
                  type="button"
                  data-tour-nav="calendar"
                  onClick={() => {
                    setActiveView('calendar');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'calendar'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'calendar' ? 'bg-white/20' : 'bg-blue-100 text-blue-600'
                    }`}>
                      <Calendar size={16} aria-hidden="true" />
                    </div>
                    <span>Schedule & Calendar</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                {/* Triangle pointer */}
                <div className="absolute -bottom-2 left-20 sm:left-24 w-4 h-4 bg-white border-r border-b border-violet-200 rotate-45" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* 2. AI & TOOLS Popup (AI Quiz Maker + Question Bank + Data Import) */}
          <AnimatePresence>
            {openMobileMenu === 'tools' && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute bottom-[calc(100%+12px)] right-16 sm:right-24 z-40 bg-white/95 backdrop-blur-xl border border-violet-200 shadow-[0_12px_36px_rgba(124,58,237,0.18)] rounded-2xl p-1.5 flex flex-col gap-1 w-52"
              >
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 mb-0.5">
                  AI & Tools
                </div>

                <button
                  type="button"
                  data-tour-nav="quiz_maker"
                  onClick={() => {
                    setActiveView('quiz_maker');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'quiz_maker'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'quiz_maker' ? 'bg-white/20' : 'bg-violet-100 text-violet-600'
                    }`}>
                      <ClipboardCheck size={16} aria-hidden="true" />
                    </div>
                    <span>AI Quiz Maker</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                <button
                  type="button"
                  data-tour-nav="question_bank"
                  onClick={() => {
                    setActiveView('question_bank');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'question_bank'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'question_bank' ? 'bg-white/20' : 'bg-indigo-100 text-indigo-600'
                    }`}>
                      <Database size={16} aria-hidden="true" />
                    </div>
                    <span>Question Bank</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                <button
                  type="button"
                  data-tour-nav="import"
                  onClick={() => {
                    setActiveView('import');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'import'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'import' ? 'bg-white/20' : 'bg-emerald-100 text-emerald-600'
                    }`}>
                      <FileSpreadsheet size={16} aria-hidden="true" />
                    </div>
                    <span>Data Import</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                {/* Triangle pointer */}
                <div className="absolute -bottom-2 right-20 sm:right-24 w-4 h-4 bg-white border-r border-b border-violet-200 rotate-45" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* 3. INSIGHTS Popup (Topic Mastery + Competency Matrix) */}
          <AnimatePresence>
            {openMobileMenu === 'insights' && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute bottom-[calc(100%+12px)] right-3 sm:right-6 z-40 bg-white/95 backdrop-blur-xl border border-violet-200 shadow-[0_12px_36px_rgba(124,58,237,0.18)] rounded-2xl p-1.5 flex flex-col gap-1 w-52"
              >
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 mb-0.5">
                  Insights
                </div>

                <button
                  type="button"
                  data-tour-nav="topic_mastery"
                  onClick={() => {
                    handleSidebarNav('topic_mastery');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'topic_mastery'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'topic_mastery' ? 'bg-white/20' : 'bg-purple-100 text-purple-600'
                    }`}>
                      <Target size={16} aria-hidden="true" />
                    </div>
                    <span>Topic Mastery</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                <button
                  type="button"
                  data-tour-nav="competency"
                  onClick={() => {
                    handleSidebarNav('competency');
                    setOpenMobileMenu(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-display font-bold transition-all active:scale-95 ${
                    activeView === 'competency'
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-violet-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      activeView === 'competency' ? 'bg-white/20' : 'bg-amber-100 text-amber-600'
                    }`}>
                      <Users size={16} aria-hidden="true" />
                    </div>
                    <span>Competency Matrix</span>
                  </div>
                  <ChevronRight size={14} className="opacity-70" />
                </button>

                {/* Triangle pointer */}
                <div className="absolute -bottom-2 right-8 sm:right-10 w-4 h-4 bg-white border-r border-b border-violet-200 rotate-45" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* 4 Primary Mobile Bottom Bar Buttons */}
          <div className="flex items-center justify-around max-w-md mx-auto relative z-30">
            {/* 1. Dashboard */}
            <button
              type="button"
              onClick={() => {
                setOpenMobileMenu(null);
                handleBackToDashboard();
              }}
              data-tour-nav="dashboard"
              aria-label="Dashboard"
              aria-current={activeView === 'dashboard' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center flex-1 min-w-[48px] min-h-[48px] py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 ${
                activeView === 'dashboard'
                  ? 'text-violet-600 font-bold bg-violet-50'
                  : 'text-slate-500 font-medium hover:text-slate-900'
              }`}
            >
              <LayoutDashboard size={20} className={activeView === 'dashboard' ? 'stroke-[2.4]' : 'stroke-[1.8]'} aria-hidden="true" />
              <span className="text-[10px] mt-1 leading-none truncate font-display">Dashboard</span>
            </button>

            {/* 2. Teaching (Expandable: My Classes & Calendar) */}
            <button
              type="button"
              onClick={() => setOpenMobileMenu(prev => prev === 'teaching' ? null : 'teaching')}
              aria-label="Teaching Options: My Classes and Calendar"
              aria-expanded={openMobileMenu === 'teaching'}
              aria-haspopup="true"
              className={`flex flex-col items-center justify-center flex-1 min-w-[48px] min-h-[48px] py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 ${
                activeView === 'analytics' || activeView === 'intervention' || activeView === 'calendar' || openMobileMenu === 'teaching'
                  ? 'text-violet-600 font-bold bg-violet-50'
                  : 'text-slate-500 font-medium hover:text-slate-900'
              }`}
            >
              <BookOpen size={20} className={activeView === 'analytics' || activeView === 'intervention' || activeView === 'calendar' || openMobileMenu === 'teaching' ? 'stroke-[2.4]' : 'stroke-[1.8]'} aria-hidden="true" />
              <span className="text-[10px] mt-1 leading-none truncate font-display">Teaching</span>
            </button>

            {/* 3. AI & Tools (Expandable: Quiz Maker, Question Bank, Data Import) */}
            <button
              type="button"
              onClick={() => setOpenMobileMenu(prev => prev === 'tools' ? null : 'tools')}
              aria-label="AI Tools: Quiz Maker, Question Bank, Data Import"
              aria-expanded={openMobileMenu === 'tools'}
              aria-haspopup="true"
              className={`flex flex-col items-center justify-center flex-1 min-w-[48px] min-h-[48px] py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 ${
                activeView === 'quiz_maker' || activeView === 'question_bank' || activeView === 'import' || openMobileMenu === 'tools'
                  ? 'text-violet-600 font-bold bg-violet-50'
                  : 'text-slate-500 font-medium hover:text-slate-900'
              }`}
            >
              <div className="relative">
                <Wand2 size={20} className={activeView === 'quiz_maker' || activeView === 'question_bank' || activeView === 'import' || openMobileMenu === 'tools' ? 'stroke-[2.4]' : 'stroke-[1.8]'} aria-hidden="true" />
                <Sparkles size={10} className="absolute -top-1 -right-1.5 text-amber-500" aria-hidden="true" />
              </div>
              <span className="text-[10px] mt-1 leading-none truncate font-display">AI Tools</span>
            </button>

            {/* 4. Insights (Expandable: Topic Mastery & Competency Matrix) */}
            <button
              type="button"
              onClick={() => setOpenMobileMenu(prev => prev === 'insights' ? null : 'insights')}
              aria-label="Insights Options: Topic Mastery and Competency Matrix"
              aria-expanded={openMobileMenu === 'insights'}
              aria-haspopup="true"
              className={`flex flex-col items-center justify-center flex-1 min-w-[48px] min-h-[48px] py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 ${
                activeView === 'topic_mastery' || activeView === 'competency' || openMobileMenu === 'insights'
                  ? 'text-violet-600 font-bold bg-violet-50'
                  : 'text-slate-500 font-medium hover:text-slate-900'
              }`}
            >
              <Target size={20} className={activeView === 'topic_mastery' || activeView === 'competency' || openMobileMenu === 'insights' ? 'stroke-[2.4]' : 'stroke-[1.8]'} aria-hidden="true" />
              <span className="text-[10px] mt-1 leading-none truncate font-display">Insights</span>
            </button>
          </div>
        </nav>
      )}

      {/* Universal slide-over drawer for Calendar & Activity (Desktop, Tablet, & Mobile) */}
      <AnimatePresence>
        {activeView === 'dashboard' && showMobileCalendar && (
          <>
            {/* Backdrop */}
            <motion.button
              key="cal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px]"
              aria-label="Close activity and schedule panel"
              onClick={() => setShowMobileCalendar(false)}
            />
            {/* Drawer panel */}
            <motion.div
              key="cal-drawer"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 34 }}
              className="fixed top-0 right-0 bottom-0 z-50 w-[340px] max-w-[88vw] shadow-2xl bg-white overflow-hidden flex flex-col rounded-l-3xl border-l border-slate-200 pt-safe pb-safe pr-safe"
            >
              <DashboardRightSidebar
                onViewCalendar={() => { setActiveView('calendar'); setShowMobileCalendar(false); }}
                onOpenProfile={() => { handleNavigateToProfile(); setShowMobileCalendar(false); }}
                onClose={() => setShowMobileCalendar(false)}
                userProfile={userProfile}
                teacherName={teacherName}
                liveActivity={liveActivity}
                isMobile={true}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Insight Modal */}
      <AnimatePresence>
        {insightModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden border border-slate-200"
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
                    <Sparkles size={16} />
                  </div>
                  <h3 className="font-semibold text-slate-800">Detailed AI Insight</h3>
                </div>
                <button
                  onClick={() => { setInsightModalOpen(false); }}
                  aria-label="Close insight dialog"
                  className="relative shrink-0 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-6 min-h-0 overflow-y-auto">
                <div className="text-sm text-slate-600 leading-relaxed">
                  <ChatMarkdown>
                    {(dailyInsight?.replace(/[*_]*\s*\(?Word\s*count\s*:\s*[*_]*\s*\d+\)?\s*[*_]*/gi, '').trim()) || `**${totalAtRisk} students (${totalStudents > 0 ? Math.round((totalAtRisk / totalStudents) * 100) : 0}%)** are currently at high risk of falling behind in recent topics. Review their progress in the analytics view to plan interventions.`}
                  </ChatMarkdown>
                </div>
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2 shrink-0">
                <button
                  onClick={() => { setInsightModalOpen(false); }}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Minimize to Menu
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Logout Confirmation */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={onLogout}
        title="Logout"
        message="Are you sure you want to logout?"
        confirmText="Logout"
        cancelText="Cancel"
      />

      {/* Remove Student Confirmation */}
      <ConfirmModal
        isOpen={pendingRemoveStudent !== null}
        onClose={() => setPendingRemoveStudent(null)}
        onConfirm={confirmRemoveStudent}
        title="Remove student"
        message={pendingRemoveStudent ? `Remove ${pendingRemoveStudent.name} from this class? This cannot be undone.` : 'Remove this student from this class? This cannot be undone.'}
        confirmText="Remove"
        cancelText="Cancel"
        type="danger"
        icon="delete"
      />

      <DeleteClassConfirmModal
        classItem={pendingDeleteClass}
        busy={deleteClassBusy}
        error={deleteClassError}
        onClose={closeDeleteClassDialog}
        onConfirm={confirmDeleteClass}
      />

      <CreateClassModal
        open={showCreateClassModal}
        onClose={() => setShowCreateClassModal(false)}
        onCreated={() => setDataRefreshNonce((n) => n + 1)}
        teacherName={teacherName}
      />

      <AddStudentsModal
        open={showAddStudentsModal}
        onClose={() => setShowAddStudentsModal(false)}
        onAdded={() => setDataRefreshNonce((n) => n + 1)}
        grade={effectiveAnalyticsClass?.gradeLevel || effectiveAnalyticsClass?.classMetadata?.grade || 'Grade 11'}
        section={effectiveAnalyticsClass?.classMetadata?.section || effectiveAnalyticsClass?.name?.split(' - ')[1] || ''}
        teacherName={teacherName}
        existingStudentUids={filteredStudentsForAnalytics.map((s) => s.id)}
      />

      {/* Provision system account for a roster-only student */}
      <CreateStudentAccountModal
        isOpen={!!createAccountSeed}
        onClose={() => setCreateAccountSeed(null)}
        seed={createAccountSeed}
        adviserTeacherId={currentUser?.uid || ''}
        adviserTeacherName={teacherName}
        schoolYear={
          createAccountSeed
            ? students.find((entry) => entry.id === createAccountSeed.rosterId)?.classMetadata?.schoolYear
            || String(new Date().getFullYear())
            : undefined
        }
        onCreated={handleAccountCreated}
      />

      {teacherTour.isOpen && (
        <GuidedTour
          key={teacherTour.page ?? 'full'}
          label={teacherTourPage ? `${teacherTourPage.label} guide` : 'Teacher guide'}
          steps={teacherTourPage?.steps ?? teacherTourSteps}
          onNavigate={handleTourNavigate}
          onStepChange={setTourStep}
          onDismiss={handleDismissTour}
        />
      )}
      <FirstUseGuidePrompt open={teacherTour.offerOpen} onPlay={teacherTour.acceptOffer} onSkip={teacherTour.declineOffer} />
    </div>
  );
};

// Navigation Item Component
const NavItem: React.FC<{
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  label: string;
  active: boolean;
  collapsed: boolean;
  forceExpanded?: boolean;
  /** Guide anchor: the view this item opens. */
  tourNav: string;
  onClick: () => void;
}> = ({ icon: Icon, label, active, collapsed, forceExpanded = false, tourNav, onClick }) => (
  <motion.button
    data-tour-nav={tourNav}
    onClick={onClick}
    whileHover={{ x: 2 }}
    whileTap={{ scale: 0.98 }}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl cursor-pointer transition-all duration-200 border whitespace-nowrap ${
      collapsed && !forceExpanded ? 'justify-center' : ''
    } ${
      active
        ? 'bg-violet-50/90 border-violet-200/90 shadow-sm text-violet-700 font-bold'
        : 'bg-transparent border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
    }`}
  >
    <Icon size={18} strokeWidth={active ? 2.5 : 2} className="flex-shrink-0" />
    {(!collapsed || forceExpanded) && <span className="font-body text-xs">{label}</span>}
    {active && !collapsed && (
      <motion.div
        layoutId="sidebar-active-indicator"
        className="ml-auto w-2 h-2 rounded-full bg-violet-600"
        transition={{ type: 'spring', duration: 0.4 }}
      />
    )}
  </motion.button>
);

const ToolsPlaceholderView: React.FC<{
  icon: React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  description: string;
}> = ({ icon: Icon, title, description }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -20 }}
    className="p-6"
  >
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm max-w-2xl">
      <div className="w-12 h-12 rounded-xl bg-[#a855f7]/20 text-[#a855f7] flex items-center justify-center mb-4">
        <Icon size={24} />
      </div>
      <h2 className="text-2xl font-display font-semibold text-foreground mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground font-body leading-relaxed">{description}</p>
    </div>
  </motion.div>
);


// Dashboard View
const DashboardView: React.FC<{
  classes: ClassView[];
  liveActivity: { id: string; student: string; action: string; topic: string; time: string; type: string }[];
  onViewClass: (classItem: ClassView) => void;
  onDeleteClass?: (classItem: ClassView) => void;
  deletingClassId?: string | null;
  onViewAllClasses: () => void;
  onViewActivityStudent?: (studentName: string) => void;
  dailyInsight: string;
  insightLoading: boolean;
  isInsightDismissed: boolean;
  onDismissInsight: () => void;
  onOpenInsightModal: () => void;
  totalStudents: number;
  totalAtRisk: number;
  avgPerformance: number;
  onCreateClass?: () => void;
  unassignedStudentCount?: number;
}> = ({ classes, liveActivity, onViewClass, onDeleteClass, deletingClassId, onViewAllClasses, onViewActivityStudent, dailyInsight, insightLoading, isInsightDismissed, onDismissInsight, onOpenInsightModal, totalStudents, totalAtRisk, avgPerformance, onCreateClass, unassignedStudentCount = 0 }) => {
  const riskPercentage = totalStudents > 0 ? Math.round((totalAtRisk / totalStudents) * 100) : 0;
  const engagementRate = totalStudents > 0 ? Math.round(((totalStudents - totalAtRisk) / totalStudents) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="p-3 sm:p-6 space-y-4 pb-32 sm:pb-36 lg:pb-12"
    >
      {/* AI Banner */}
      {!isInsightDismissed && dailyInsight && (
        <div
          data-tour="teacher-insight"
          onClick={onOpenInsightModal}
          className="bg-white/85 dark:bg-slate-800/90 backdrop-blur-[12px] rounded-2xl sm:rounded-[18px] border border-white/80 dark:border-slate-700/80 p-3 sm:p-4.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-4 shadow-xs hover:shadow-md transition-all group cursor-pointer"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 w-full sm:w-auto flex-1">
            <div className="relative shrink-0">
              <div className="absolute -inset-1 rounded-full border border-[#d8b4fe] opacity-50 animate-pulse" />
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#f3e8ff] border-2 border-[#d8b4fe] flex items-center justify-center text-[#a855f7] relative overflow-hidden group-hover:scale-105 transition-transform">
                <img src="/avatar/avatar_icon.png" alt="AI Mascot" className="w-[85%] h-[85%] object-contain" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-[13.5px] font-bold text-[#1e1b4b] dark:text-white flex items-center gap-1.5 truncate">
                <Sparkles size={13} className="text-[#a855f7] shrink-0" />
                <span className="truncate">MathPulse AI Insight</span>
                <span className="bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 rounded-full border border-rose-200 dark:border-rose-800 shrink-0">Action</span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#475569] dark:text-slate-400 mt-0.5 line-clamp-1 sm:line-clamp-2">
                Students may be at risk of falling behind. Tap to view detailed analysis.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              onClick={(e) => { e.stopPropagation(); onDismissInsight(); }}
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors active:scale-95 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onViewAllClasses(); }}
              className="px-3 sm:px-4 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border border-violet-500 bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs shadow-purple-500/20 hover:brightness-105 transition-all active:scale-95 cursor-pointer"
            >
              Review
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* STAT CARDS (4 Unified Cards in 2x2 Mobile / 4x1 Desktop Bento Grid)*/}
      {/* Styled with student-side vibrant gradients and frosted glass badges*/}
      {/* ------------------------------------------------------------------ */}
      <div data-tour="teacher-stats" className="grid grid-cols-2 @4xl:grid-cols-4 gap-2.5 sm:gap-4">
        {/* CARD 1: Total Students */}
        <TeacherStatCard
          color="green"
          title="Total Students"
          badgeText="Active"
          icon={Users}
          value={totalStudents}
          subtitle="Enrolled Students"
          footerLabel="Enrolled Students"
          footerBadge="Active"
          onClick={onViewAllClasses}
        />

        {/* CARD 2: Class Average */}
        <TeacherStatCard
          color="purple"
          title="Class Average"
          badgeText={avgPerformance >= 75 ? 'Passing' : avgPerformance > 0 ? 'Needs Boost' : 'Pending'}
          icon={Target}
          value={`${avgPerformance}%`}
          subtitle="Cohort Score"
          scorePercent={avgPerformance}
          footerLabel="Cohort Score"
          footerBadge="+2.5%"
          onClick={onViewAllClasses}
        />

        {/* CARD 3: Engagement */}
        <TeacherStatCard
          color="cyan"
          title="Engagement"
          badgeText="Active"
          icon={Activity}
          value={`${engagementRate}%`}
          subtitle="Participation"
          scorePercent={engagementRate}
          footerLabel="Participation"
          footerBadge={`${Math.round((engagementRate / 100) * totalStudents)} active`}
          onClick={() => {
            const el = document.getElementById('teacher-classes-section');
            el?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* CARD 4: Needs Attention */}
        <TeacherStatCard
          color="amber"
          title="Needs Attention"
          badgeText={totalAtRisk > 0 ? 'Priority' : 'Clear'}
          icon={AlertCircle}
          value={totalAtRisk}
          subtitle="At-Risk Students"
          scorePercent={riskPercentage}
          footerLabel="At-Risk Students"
          footerBadge={`${riskPercentage}%`}
          onClick={onViewAllClasses}
        />
      </div>

      {/* Classes Container */}
      <div id="teacher-classes-section" data-tour="teacher-classes" className="relative overflow-hidden bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-white/10 p-4 sm:p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        {/* Subtle Top Gradient Accent Strip */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#9956DE] via-[#38BDF8] to-[#75D06A] pointer-events-none" />

        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-1.5 h-6 rounded-full bg-gradient-to-b from-[#9956DE] to-[#7274ED] shrink-0" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">My Classes</h2>
              <p className="font-body text-xs text-slate-500 mt-0.5 hidden sm:block">Select any class to manage students and class analytics</p>
            </div>
          </div>
          <button onClick={onViewAllClasses} className="relative font-body text-xs text-violet-600 hover:text-indigo-600 font-extrabold cursor-pointer hover:underline flex items-center gap-1 shrink-0 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3.5">
            <span>View all ({classes.length})</span>
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="space-y-3">
          {unassignedStudentCount > 0 && <UnassignedStudentsNotice count={unassignedStudentCount} />}
          {classes.length === 0 && (
            <div className="text-center py-8 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
              <p className="font-body text-sm text-slate-500 mb-3">No classes available yet.</p>
              {onCreateClass && (
                <button onClick={onCreateClass} className="font-body text-sm text-violet-600 font-bold hover:underline">
                  + Create your first class
                </button>
              )}
            </div>
          )}
          {classes.map((classItem, idx) => {
            const classGradients = [
              {
                iconBg: 'from-[#9956DE] via-[#8643C8] to-[#7274ED]',
                accentBar: 'from-[#9956DE] to-[#7274ED]',
                cardBorder: 'hover:border-purple-300 dark:hover:border-purple-500',
                cardGlow: 'hover:shadow-[0_8px_24px_-6px_rgba(153,86,222,0.18)]',
                cardBg: 'bg-gradient-to-r from-purple-50/40 via-white to-white dark:from-purple-950/20 dark:via-slate-800/90 dark:to-slate-800/90',
                iconShadow: 'shadow-purple-500/25',
              },
              {
                iconBg: 'from-[#38BDF8] via-[#0284C7] to-[#0369A1]',
                accentBar: 'from-[#38BDF8] to-[#0284C7]',
                cardBorder: 'hover:border-sky-300 dark:hover:border-sky-500',
                cardGlow: 'hover:shadow-[0_8px_24px_-6px_rgba(2,132,199,0.18)]',
                cardBg: 'bg-gradient-to-r from-sky-50/40 via-white to-white dark:from-sky-950/20 dark:via-slate-800/90 dark:to-slate-800/90',
                iconShadow: 'shadow-sky-500/25',
              },
              {
                iconBg: 'from-[#FFB356] via-[#F29424] to-[#D97706]',
                accentBar: 'from-[#FFB356] to-[#D97706]',
                cardBorder: 'hover:border-amber-300 dark:hover:border-amber-500',
                cardGlow: 'hover:shadow-[0_8px_24px_-6px_rgba(242,148,36,0.18)]',
                cardBg: 'bg-gradient-to-r from-amber-50/40 via-white to-white dark:from-amber-950/20 dark:via-slate-800/90 dark:to-slate-800/90',
                iconShadow: 'shadow-amber-500/25',
              },
              {
                iconBg: 'from-[#75D06A] via-[#52B847] to-[#36962C]',
                accentBar: 'from-[#75D06A] to-[#36962C]',
                cardBorder: 'hover:border-emerald-300 dark:hover:border-emerald-500',
                cardGlow: 'hover:shadow-[0_8px_24px_-6px_rgba(82,184,71,0.18)]',
                cardBg: 'bg-gradient-to-r from-emerald-50/40 via-white to-white dark:from-emerald-950/20 dark:via-slate-800/90 dark:to-slate-800/90',
                iconShadow: 'shadow-emerald-500/25',
              },
            ];
            const gradient = classGradients[idx % classGradients.length];

            return (
              <div
                key={classItem.id}
                onClick={() => onViewClass(classItem)}
                className={`relative overflow-hidden ${gradient.cardBg} border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-3 sm:p-4 shadow-xs hover:shadow-md ${gradient.cardGlow} ${gradient.cardBorder} hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200 cursor-pointer flex items-center justify-between gap-2.5 sm:gap-4 group ${deletingClassId === classItem.id ? 'opacity-60 pointer-events-none' : ''}`}
              >
                {/* Left Accent Gradient Bar */}
                <div className={`absolute top-0 left-0 bottom-0 w-1.5 bg-gradient-to-b ${gradient.accentBar} opacity-80 group-hover:opacity-100 group-hover:w-2 transition-all`} />

                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 pl-1">
                  <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br ${gradient.iconBg} text-white flex items-center justify-center shrink-0 shadow-md ${gradient.iconShadow} group-hover:scale-105 transition-transform`}>
                    <BookOpen size={17} className="drop-shadow-xs" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-[13.5px] sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors line-clamp-2 break-words">
                      {classItem.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-600 dark:text-slate-300">{classItem.classification || 'Senior High'}</span>
                      <span>•</span>
                      <span className="tabular-nums font-semibold shrink-0">{classItem.studentCount} students</span>
                      {classItem.schedule && (
                        <>
                          <span className="hidden sm:inline">•</span>
                          <span className="hidden sm:inline">{classItem.schedule}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`hidden xs:inline-flex text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full shrink-0 shadow-2xs ${
                    classItem.riskLevel === 'high'
                      ? 'bg-gradient-to-r from-rose-50 to-red-50 dark:from-rose-950/50 dark:to-red-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      : classItem.riskLevel === 'medium'
                      ? 'bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/50 dark:to-orange-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                      : 'bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/50 dark:to-teal-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  }`}>
                    {classItem.riskLevel === 'high' ? 'High Risk' : classItem.riskLevel === 'medium' ? 'Attention' : 'On Track'}
                  </span>

                  <span className="px-3 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] group-hover:from-violet-700 group-hover:to-indigo-700 text-white font-bold text-xs shadow-sm shadow-purple-500/20 group-hover:shadow-md transition-all flex items-center gap-1 shrink-0 group-hover:scale-[1.02] active:scale-[0.98]">
                    <span className="hidden sm:inline">Manage Class</span>
                    <span className="hidden min-[360px]:inline sm:hidden">Manage</span>
                    <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                  </span>

                  {onDeleteClass && (
                    <button
                      type="button"
                      aria-label={`Delete ${classItem.name}`}
                      title="Delete class"
                      disabled={deletingClassId === classItem.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteClass(classItem);
                      }}
                      className="relative w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-xl pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:-left-2 pointer-coarse:after:-right-3 flex items-center justify-center border bg-white/80 dark:bg-slate-800/80 border-rose-200 dark:border-rose-800/70 text-rose-500 dark:text-rose-400 hover:bg-gradient-to-r hover:from-rose-500 hover:to-red-500 hover:text-white hover:border-rose-500 hover:shadow-sm hover:shadow-rose-500/25 active:scale-95 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {deletingClassId === classItem.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};

// Delete Class confirmation dialog — matches ConfirmModal's design language
// (danger gradient badge styling, spring motion, portal) with class-specific
// details, inline error display, and Escape/focus-trap support.
const DeleteClassConfirmModal: React.FC<{
  classItem: ClassView | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}> = ({ classItem, busy, error, onClose, onConfirm }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!classItem) return;
    deleteButtonRef.current?.focus();
  }, [classItem]);

  useEffect(() => {
    if (!classItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [classItem, onClose]);

  const open = classItem !== null;

  const modalElement = (
    <AnimatePresence>
      {open && classItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            ref={panelRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-class-title"
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-slate-900 rounded-[28px] sm:rounded-3xl shadow-2xl w-full max-w-[340px] sm:max-w-md border border-slate-200/80 dark:border-slate-800 overflow-hidden"
          >
            {/* Danger gradient accent strip, mirroring the classes container */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 via-red-500 to-rose-600 pointer-events-none" />

            <div className="p-5 sm:p-7 text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.08, type: 'spring', damping: 15 }}
                className="w-14 h-14 sm:w-16 sm:h-16 bg-rose-100 dark:bg-rose-950/50 rounded-2xl flex items-center justify-center mx-auto mb-3.5 sm:mb-4 text-rose-600 dark:text-rose-400 shadow-inner"
              >
                <Trash2 className="w-6 h-6 sm:w-7 sm:h-7" />
              </motion.div>

              <h2 id="delete-class-title" className="text-lg sm:text-xl font-display font-black text-slate-900 dark:text-white mb-1.5 sm:mb-2 tracking-tight">
                Delete this class?
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
                <span className="font-bold text-slate-900 dark:text-white">{classItem.name}</span>
                {' — '}
                {classItem.studentCount} student{classItem.studentCount === 1 ? '' : 's'} enrolled.
              </p>

              <div className="mb-5 sm:mb-6 text-left bg-gradient-to-r from-rose-50 to-red-50 dark:from-rose-950/50 dark:to-red-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2.5 flex items-start gap-2">
                <AlertTriangle size={14} className="text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                <p className="text-[11px] sm:text-xs text-rose-700 dark:text-rose-300 font-medium leading-snug">
                  This removes the class and all its student records, imports, and analytics. It cannot be undone.
                </p>
              </div>

              {error && (
                <p className="text-xs sm:text-sm text-rose-600 dark:text-rose-400 font-semibold mb-3" role="alert">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <Button
                  onClick={onClose}
                  disabled={busy}
                  variant="outline"
                  className="flex-1 h-10 sm:h-11 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-bold text-xs sm:text-sm active:scale-95 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Cancel
                </Button>
                <Button
                  ref={deleteButtonRef}
                  onClick={onConfirm}
                  disabled={busy}
                  className="flex-1 h-10 sm:h-11 rounded-xl font-black text-xs sm:text-sm text-white bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 active:scale-95 shadow-md shadow-rose-500/25 transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {busy ? (
                    <span className="flex items-center justify-center gap-1.5">
                      <Loader2 size={14} className="animate-spin" />
                      Deleting...
                    </span>
                  ) : (
                    'Delete'
                  )}
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return ReactDOM.createPortal(modalElement, document.body);
  }
  return modalElement;
};

const StudentCard = React.memo(({
  student,
  onViewStudent,
  onCreateAccount,
  onRemoveStudent,
}: {
  student: StudentView;
  onViewStudent: (s: StudentView) => void;
  onCreateAccount?: (s: StudentView) => void;
  onRemoveStudent?: (s: StudentView) => void;
}) => {
  const getTheme = () => {
    if (student.riskLevel === 'high') {
      return { borderLeft: 'border-l-rose-500', bgAvatar: 'bg-rose-50 text-rose-600 border-rose-100', badge: 'text-rose-700 bg-rose-50 border border-rose-200', progress: 'bg-rose-500' };
    }
    if (student.riskLevel === 'medium') {
      return { borderLeft: 'border-l-amber-500', bgAvatar: 'bg-amber-50 text-amber-600 border-amber-100', badge: 'text-amber-700 bg-amber-50 border border-amber-200', progress: 'bg-amber-500' };
    }
    return { borderLeft: 'border-l-emerald-500', bgAvatar: 'bg-emerald-50 text-emerald-600 border-emerald-100', badge: 'text-emerald-700 bg-emerald-50 border border-emerald-200', progress: 'bg-emerald-500' };
  };

  const theme = getTheme();
  const isRosterOnly = student.hasRegisteredAccount === false && student.source === 'import';
  const hasActiveAccount = student.hasRegisteredAccount === true;

  return (
    <div
      onClick={() => onViewStudent(student)}
      title="Click to view student diagnostic & intervention plan"
      className={`p-3.5 bg-white dark:bg-slate-800/80 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-700/80 border-l-4 ${theme.borderLeft} hover:border-violet-300 dark:hover:border-violet-500 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] transition-all cursor-pointer group flex flex-col justify-between`}
    >
      <div className="flex justify-between items-start mb-2.5">
        <div className="flex gap-2.5 items-center min-w-0 pr-2">
          {student.avatar ? (
            <img src={student.avatar} alt={student.name} className={`w-9 h-9 rounded-full border ${theme.bgAvatar.split(' ')[2]} object-cover shrink-0 shadow-sm`} />
          ) : (
            <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${theme.bgAvatar} shadow-sm`}>
              {student.name.substring(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-body text-sm font-bold text-slate-900 dark:text-white leading-tight truncate group-hover:text-violet-600 transition-colors">{student.name}</p>
              {hasActiveAccount && (
                <span
                  title="Registered student account"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                />
              )}
            </div>
            <p className="font-body text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
              <Clock className="w-3 h-3 shrink-0 text-slate-400" /> {student.lastActive || 'recently'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`font-display font-bold text-[11px] px-2 py-0.5 rounded-full tabular-nums ${theme.badge}`}>{student.avgScore}%</span>
          <ChevronRight size={15} className="text-slate-300 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all" />
          {onRemoveStudent && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemoveStudent(student); }}
              className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 focus-visible:opacity-100 transition-colors shrink-0"
              aria-label={`Remove ${student.name} from class`}
              title="Remove from class"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>
      {isRosterOnly && (
        <div className="flex items-center justify-between gap-2 mb-2 px-2.5 py-1 rounded-xl bg-amber-50/80 border border-amber-100">
          <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">No Account</span>
          {onCreateAccount && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onCreateAccount(student);
              }}
              className="flex items-center gap-0.5 px-2.5 py-0.5 rounded-full bg-white text-amber-700 border border-amber-200 hover:bg-amber-100 text-[10px] font-bold uppercase tracking-wider transition-colors shadow-xs"
              aria-label={`Create system account for ${student.name}`}
            >
              <span aria-hidden>+</span>
              Create
            </button>
          )}
        </div>
      )}
      <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden mt-auto">
        <div className={`h-full rounded-full ${theme.progress} transition-all duration-300`} style={{ width: `${student.avgScore}%` }}></div>
      </div>
    </div>
  );
});

// Section Management Panel — moves students between class sections.
// Renders as a collapsible card below the analytics summary.
const SectionManagementPanel: React.FC<{
  students: StudentView[];
  allClasses: ClassView[];
  currentClass: ClassView;
  onReassignSection: (
    student: StudentView,
    target: { classSectionId: string; grade: string; section: string },
  ) => void | Promise<void>;
  reassignBusyId: string | null;
}> = ({ students, allClasses, currentClass, onReassignSection, reassignBusyId }) => {
  const [expanded, setExpanded] = useState(false);

  const sectionTargets = useMemo(() => {
    const seen = new Map<
      string,
      { classSectionId: string; grade: string; section: string; label: string }
    >();
    allClasses.forEach((classView) => {
      const sectionId = (classView.classSectionId || classView.id || '').trim();
      if (!sectionId) return;
      const parsed = parseClassName(classView.name || '');
      const grade = (classView.classMetadata?.grade || parsed.grade || 'Grade 11').trim();
      const section = (classView.classMetadata?.section || parsed.section || classView.name || sectionId).trim();
      const label = classView.name || `${grade} - ${section}`;
      seen.set(sectionId, { classSectionId: sectionId, grade, section, label });
    });
    return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [allClasses]);

  const grouped = useMemo(() => {
    const buckets = new Map<string, { label: string; students: StudentView[] }>();
    const unassigned: StudentView[] = [];
    students.forEach((student) => {
      const sectionId = (student.classSectionId || '').trim();
      if (!sectionId) {
        unassigned.push(student);
        return;
      }
      const label = student.section || student.className || sectionId;
      const bucket = buckets.get(sectionId) || { label, students: [] };
      bucket.students = [...bucket.students, student];
      buckets.set(sectionId, bucket);
    });
    return {
      assigned: Array.from(buckets.entries())
        .map(([sectionId, value]) => ({ sectionId, ...value }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      unassigned,
    };
  }, [students]);

  return (
    <div data-tour="class-sections" className="relative rounded-2xl sm:rounded-3xl border border-indigo-200/90 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-50/90 via-purple-50/60 to-white shadow-[0_4px_20px_-4px_rgba(99,102,241,0.18)] hover:shadow-[0_8px_28px_-6px_rgba(99,102,241,0.28)] transition-all duration-300 overflow-hidden">
      {/* Ambient top specular border gradient */}
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />
      {/* Ambient glow blur bubble */}
      <div className="absolute -right-6 -top-6 w-36 h-36 bg-gradient-to-br from-indigo-400/20 to-purple-400/20 rounded-full blur-2xl pointer-events-none" />

      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="w-full flex items-center justify-between gap-3 sm:gap-4 p-4 sm:p-5 text-left transition-all group"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {/* Vibrant gradient icon badge with ambient glow */}
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-600 to-indigo-700 shadow-[0_4px_14px_rgba(99,102,241,0.38)] flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
          </div>

          <div className="min-w-0">
            <h3 className="text-[15px] sm:text-[16px] font-bold text-slate-900 tracking-tight">
              Section Management
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-1">
              Move students between sections. Showing <strong className="text-slate-900 font-semibold tabular-nums">{students.length}</strong> student{students.length === 1 ? '' : 's'} across <strong className="text-slate-900 font-semibold tabular-nums">{grouped.assigned.length}</strong> section{grouped.assigned.length === 1 ? '' : 's'}
              {grouped.unassigned.length > 0 ? <> · <span className="text-amber-700 font-semibold tabular-nums">{grouped.unassigned.length} unassigned</span></> : ''}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:inline-flex text-xs font-semibold text-indigo-700 bg-indigo-100/80 hover:bg-indigo-200/80 border border-indigo-200 rounded-xl px-3 py-1.5 transition-colors shadow-xs">
            {expanded ? 'Hide Sections' : 'Reassign Students'}
          </span>
          <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center transition-all ${
            expanded
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white/90 text-indigo-600 border-indigo-200/90 shadow-xs group-hover:bg-indigo-50'
          }`}>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            />
          </div>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-indigo-100/90 bg-white/70 backdrop-blur-md divide-y divide-indigo-50">
          {grouped.assigned.length === 0 && grouped.unassigned.length === 0 && (
            <p className="text-[12px] sm:text-[13px] text-slate-600 px-4 sm:px-6 py-5 text-center">
              No students yet. Add students to this teacher to manage section assignments.
            </p>
          )}

          {grouped.assigned.map((bucket) => (
            <div key={bucket.sectionId} className="px-4 sm:px-6 py-3.5 sm:py-4">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="text-[11px] sm:text-[12px] font-bold uppercase tracking-wider text-indigo-900 bg-indigo-50/90 border border-indigo-100 px-2.5 py-0.5 rounded-lg">
                  {bucket.label}
                </span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {bucket.students.length} student{bucket.students.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="space-y-1.5">
                {bucket.students.map((student) => (
                  <SectionAssignmentRow
                    key={`section-row-${student.id}`}
                    student={student}
                    sectionTargets={sectionTargets}
                    currentSectionId={currentClass.classSectionId}
                    onReassign={onReassignSection}
                    isBusy={reassignBusyId === student.id}
                  />
                ))}
              </div>
            </div>
          ))}

          {grouped.unassigned.length > 0 && (
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-amber-50/50">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="text-[11px] sm:text-[12px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/80 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                  Unassigned
                </span>
                <span className="text-[11px] font-medium text-amber-700/90 tabular-nums">
                  {grouped.unassigned.length} student{grouped.unassigned.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="space-y-1.5">
                {grouped.unassigned.map((student) => (
                  <SectionAssignmentRow
                    key={`section-row-${student.id}`}
                    student={student}
                    sectionTargets={sectionTargets}
                    currentSectionId={currentClass.classSectionId}
                    onReassign={onReassignSection}
                    isBusy={reassignBusyId === student.id}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SectionAssignmentRow: React.FC<{
  student: StudentView;
  sectionTargets: { classSectionId: string; grade: string; section: string; label: string }[];
  currentSectionId?: string;
  onReassign: (
    student: StudentView,
    target: { classSectionId: string; grade: string; section: string },
  ) => void | Promise<void>;
  isBusy: boolean;
}> = ({ student, sectionTargets, currentSectionId: _currentSectionId, onReassign, isBusy }) => {
  const [draftSectionId, setDraftSectionId] = useState<string>(student.classSectionId || '');

  useEffect(() => {
    setDraftSectionId(student.classSectionId || '');
  }, [student.classSectionId]);

  const handleApply = () => {
    const target = sectionTargets.find((entry) => entry.classSectionId === draftSectionId);
    if (!target) return;
    if (target.classSectionId === student.classSectionId) return;
    void onReassign(student, target);
  };

  const isUnchanged = draftSectionId === (student.classSectionId || '');

  return (
    <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50/80 border border-slate-100 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors">
      <div className="flex-1 min-w-0 pr-2">
        <p className="text-[12.5px] sm:text-[13px] font-semibold text-[#1e293b] truncate leading-snug">{student.name}</p>
        <p className="text-[10.5px] sm:text-[11px] text-[#64748b] truncate mt-0.5">
          {student.lrn ? `LRN ${student.lrn} · ` : ''}
          {student.classMetadata?.className || student.className || 'Current Section'}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {sectionTargets.length > 1 ? (
          <div className="relative inline-flex items-center">
            <select
              value={draftSectionId}
              onChange={(event) => setDraftSectionId(event.target.value)}
              disabled={isBusy}
              aria-label={`Reassign section for ${student.name}`}
              className="appearance-none text-[11.5px] sm:text-[12px] font-medium rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2.5 py-1.5 pr-6 text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer disabled:opacity-60 max-w-[130px] sm:max-w-[180px] truncate"
            >
              {sectionTargets.map((target) => (
                <option key={target.classSectionId} value={target.classSectionId}>
                  {target.label} {target.classSectionId === student.classSectionId ? '(Current)' : ''}
                </option>
              ))}
            </select>
            <ChevronDown size={13} className="text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        ) : (
          <span className="text-[11px] text-slate-500 font-medium px-2 py-1 rounded-md bg-slate-100">
            {student.classMetadata?.className || student.className || 'Current'}
          </span>
        )}

        {!isUnchanged && (
          <button
            type="button"
            onClick={handleApply}
            disabled={isBusy}
            className="text-[11.5px] font-semibold rounded-lg px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all active:scale-95 disabled:opacity-50"
          >
            {isBusy ? 'Saving…' : 'Move'}
          </button>
        )}
      </div>
    </div>
  );
};

// Analytics View
const AnalyticsView: React.FC<{
  selectedClass: ClassView;
  students: StudentView[];
  allStudents: StudentView[];
  allClasses: ClassView[];
  riskDistribution: { name: string; value: number; color: string }[];
  topicPerformance: { topic: string; score: number }[];
  onViewStudent: (student: StudentView) => void;
  onCreateAccount: (student: StudentView) => void;
  onReassignSection: (
    student: StudentView,
    target: { classSectionId: string; grade: string; section: string },
  ) => void | Promise<void>;
  reassignBusyId: string | null;
  onBack: () => void;
  onSelectClass?: (classItem: ClassView) => void;
  onCreateClass?: () => void;
  teacherOptions: TeacherDirectoryOption[];
  managerUpdating: boolean;
  onAssignManager: (manager: TeacherDirectoryOption) => void | Promise<void>;
  onOpenProfile?: () => void;
  classColor?: { hex: string; bg: string; border: string; borderLeft: string; text: string; groupHover: string };
  insightDismissed?: boolean;
  onOpenInsightModal?: () => void;
  onAddStudents?: () => void;
  onRemoveStudent?: (student: StudentView) => void;
}> = ({
  selectedClass,
  students,
  allStudents,
  allClasses,
  riskDistribution: _parentRiskDist,
  topicPerformance,
  onViewStudent,
  onCreateAccount,
  onReassignSection,
  reassignBusyId,
  onBack,
  onSelectClass,
  onCreateClass,
  teacherOptions,
  managerUpdating,
  onAssignManager,
  onOpenProfile,
  classColor,
  insightDismissed,
  onOpenInsightModal,
  onAddStudents,
  onRemoveStudent,
}) => {
    const { currentUser, userProfile } = useAuth();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedManagerId, setSelectedManagerId] = useState('');
    const [filterType, setFilterType] = useState('All');
    const [aiReport, setBackendReport] = useState<ClassAnalyticsReport | null>(null);
    const backendReport = useMemo(() => applyRiskOverridesToReport(aiReport, students), [aiReport, students]);
    const [backendLoading, setBackendLoading] = useState(true);
    const [backendError, setBackendError] = useState<string | null>(null);
    const [insightsRefreshing, setInsightsRefreshing] = useState(false);
    const [showInsights, setShowInsights] = useState(true);

    // Fetch real analytics from backend
    useEffect(() => {
      let cancelled = false;
      setBackendLoading(true);
      setBackendReport(null);
      setBackendError(null);
      getClassAnalytics(selectedClass.id)
        .then((report) => { if (!cancelled) setBackendReport(report); })
        .catch((err) => {
          console.warn('[AnalyticsView] Backend fetch failed, using local data:', err);
          if (!cancelled) setBackendError('Unable to load class analytics. Try again.');
        })
        .finally(() => { if (!cancelled) setBackendLoading(false); });
      return () => { cancelled = true; };
    }, [selectedClass.id]);

    // Real-time listener: refetch when student_summaries change (debounced)
    useEffect(() => {
      let unsubscribe: (() => void) | undefined;
      let debounceTimer: ReturnType<typeof setTimeout> | undefined;
      (async () => {
        try {
          const { collection: firestoreCollection, onSnapshot: firestoreOnSnapshot } = await import('firebase/firestore');
          const { db: firestoreDb } = await import('../lib/firebase');
          const summariesRef = firestoreCollection(firestoreDb, 'classes', selectedClass.id, 'student_summaries');
          let firstSnapshot = true;
          unsubscribe = firestoreOnSnapshot(summariesRef, () => {
            // Skip the initial snapshot (we already fetched above)
            if (firstSnapshot) { firstSnapshot = false; return; }
            // Debounce: coalesce rapid writes into a single refetch
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
              getClassAnalytics(selectedClass.id)
                .then(setBackendReport)
                .catch(() => { });
            }, 2000);
          });
        } catch { /* Firestore listener non-critical */ }
      })();
      return () => { unsubscribe?.(); if (debounceTimer) clearTimeout(debounceTimer); };
    }, [selectedClass.id]);

    // Fetch real scores from progress/{accountUid} for registered students
    const [progressScores, setProgressScores] = useState<Map<string, number>>(new Map());
    useEffect(() => {
      let cancelled = false;
      const unsubscribes: (() => void)[] = [];
      let refreshTimer: ReturnType<typeof setTimeout> | undefined;
      const registeredStudents = students.filter(s => s.accountUid || s.hasRegisteredAccount);
      if (registeredStudents.length === 0) {
        setProgressScores(new Map());
        return;
      }
      (async () => {
        try {
          const { doc: firestoreDoc, onSnapshot: firestoreOnSnapshot } = await import('firebase/firestore');
          const { db: firestoreDb } = await import('../lib/firebase');
          if (cancelled) return;
          const scores = new Map<string, number>();
          const refreshAnalytics = () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => {
              getClassAnalytics(selectedClass.id, true).then((report) => {
                if (!cancelled) setBackendReport(report);
              }).catch(() => { });
            }, 500);
          };
          // Keep live score and class risk summaries aligned with quiz retakes.
          registeredStudents.slice(0, 50).forEach((student) => {
            const uid = student.accountUid || student.id;
            unsubscribes.push(firestoreOnSnapshot(firestoreDoc(firestoreDb, 'progress', uid), (progressSnap) => {
              if (progressSnap.exists()) {
                const progress = progressSnap.data();
                const avgScore = z.number().finite().safeParse(progress.averageScore);
                // A new record starts at 0; that is not a score until a quiz is taken.
                if (avgScore.success && (avgScore.data > 0 || progress.totalQuizzesCompleted > 0)) {
                  scores.set(student.id, avgScore.data);
                } else {
                  scores.delete(student.id);
                }
                if (!cancelled) {
                  setProgressScores(new Map(scores));
                  refreshAnalytics();
                }
              } else {
                scores.delete(student.id);
                if (!cancelled) setProgressScores(new Map(scores));
              }
            }, () => { /* skip individual progress listener failures */ }));
          });
        } catch { /* non-critical */ }
      })();
      return () => {
        cancelled = true;
        if (refreshTimer) clearTimeout(refreshTimer);
        unsubscribes.forEach((unsubscribe) => unsubscribe());
      };
    }, [students, selectedClass.id]);

    // Use backend data only when it has assessed students; otherwise compute locally.
    // The ?? operator won't help here because backend returns 0 (not null) when no
    // progress data is found — we need to check if the report is actually meaningful.
    const backendHasData = backendReport != null
      && backendReport.students.some(s => s.quiz_attempt_count > 0);

    const classAverage = (() => {
      if (backendHasData) return backendReport!.class_average;
      if (selectedClass.avgScore > 0) return selectedClass.avgScore;
      if (students.length === 0) return 0;
      // Use progress collection scores (fetched from progress/{uid})
      const scores = students.map(s => progressScores.get(s.id) || s.avgScore).filter(s => s > 0);
      return scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    })();
    const completionRate = (() => {
      if (backendHasData) return backendReport!.completion_rate;
      if (students.length === 0) return 0;
      // Completion = % of students who have progress data
      const withProgress = students.filter(s => progressScores.has(s.id) || s.assignmentCompletion > 0).length;
      return Math.round((withProgress / students.length) * 100);
    })();
    const participationRate = (() => {
      if (backendHasData) return backendReport!.participation_rate;
      if (students.length === 0) return 0;
      // Participation = % of students with any activity (progress data or engagement)
      const withActivity = students.filter(s => progressScores.has(s.id) || s.engagementScore > 0 || s.avgScore > 0).length;
      return students.length > 0 ? Math.round((withActivity / students.length) * 100) : 0;
    })();

    // Compute risk distribution with Unassessed + Critical categories
    const riskDistribution = backendReport?.insights?.risk_distribution
      ? getRiskDistribution(backendReport.insights.risk_distribution)
      : getRiskDistribution({
        'High Risk': students.filter((s) => s.riskLevel === 'high').length,
        'Medium Risk': students.filter((s) => s.riskLevel === 'medium').length,
        'Low Risk': students.filter((s) => s.riskLevel === 'low').length,
      });

    useEffect(() => {
      setSelectedManagerId(selectedClass.classMetadata?.managerId || selectedClass.managerId || '');
    }, [selectedClass]);

    const visibleStudents = useMemo(() => {
      const query = searchTerm.trim().toLowerCase();
      let filtered = students;
      if (query) {
        filtered = filtered.filter((student) => {
          return (
            student.name.toLowerCase().includes(query)
            || (student.lrn || '').toLowerCase().includes(query)
            || (student.weakestTopic || '').toLowerCase().includes(query)
          );
        });
      }

      if (filterType === 'Good') {
        // Use backend data for accurate filtering
        if (backendReport) {
          const topIds = new Set(
            backendReport.students
              .filter(s => s.quiz_attempt_count > 0 && s.avg_score >= 75)
              .map(s => findRosterStudent(s.student_id, students)?.id)
              .filter((studentId): studentId is string => studentId !== undefined)
          );
          filtered = filtered.filter(s => topIds.has(s.id));
        } else {
          filtered = filtered.filter(s => (progressScores.get(s.id) || s.avgScore) >= 75 && s.riskLevel !== 'high');
        }
      } else if (filterType === 'Risk') {
        if (backendReport) {
          const riskIds = new Set(
            backendReport.students
              .filter(s => ['High Risk', 'Medium Risk', 'Critical', 'Unassessed'].includes(normalizeAnalyticsRisk(s.risk_level)))
              .map(s => findRosterStudent(s.student_id, students)?.id)
              .filter((studentId): studentId is string => studentId !== undefined)
          );
          filtered = filtered.filter(s => riskIds.has(s.id));
        } else {
          filtered = filtered.filter(s => s.riskLevel === 'high' || s.riskLevel === 'medium' || s.avgScore < 75);
        }
      }
      return filtered;
    }, [searchTerm, students, filterType, backendReport]);

    const topPerformers = useMemo(() => {
      if (backendHasData) {
        // SAFETY: trusted internal value already conforms to the asserted type.
        return backendReport!.students
          .filter(s => s.quiz_attempt_count > 0)
          .sort((a, b) => b.avg_score - a.avg_score)
          .slice(0, 5)
          .map(bs => {
            const match = findRosterStudent(bs.student_id, students);
            return match ? { ...match, avgScore: bs.avg_score } : null;
          })
          .filter(Boolean) as StudentView[];
      }
      return [...students]
        .map(s => ({ ...s, avgScore: progressScores.get(s.id) || s.avgScore }))
        .sort((a, b) => b.avgScore - a.avgScore)
        .slice(0, 5);
    }, [students, backendReport, backendHasData, progressScores]);

    const attentionStudents = useMemo(() => {
      if (backendHasData) {
        // SAFETY: trusted internal value already conforms to the asserted type.
        const matchedStudents = backendReport!.students
          .filter(s => ['High Risk', 'Medium Risk', 'Critical'].includes(normalizeAnalyticsRisk(s.risk_level)))
          .sort((a, b) => a.avg_score - b.avg_score)
          .flatMap(bs => {
            const match = findRosterStudent(bs.student_id, students);
            return match ? [{ ...match, avgScore: bs.avg_score, _backendRisk: bs.risk_level }] : [];
          });
        const matchedIds = new Set(
          backendReport!.students
            .map(student => findRosterStudent(student.student_id, students)?.id)
            .filter((studentId): studentId is string => studentId !== undefined)
        );
        const localFallback = students
          .filter(student => !matchedIds.has(student.id))
          .filter((student) => {
            const hasHighRiskSignal = student.riskLevel === 'high'
              || student.riskLevel === 'medium'
              || ['intervene', 'critical', 'at_risk', 'watch'].includes(student.riskStatus || '');
            const isAssessed = progressScores.has(student.id) || student.avgScore > 0;
            return hasHighRiskSignal || (isAssessed && student.avgScore < 75);
          });
        return [...matchedStudents, ...localFallback];
      }
      return [...students].filter((student) => student.riskLevel !== 'low' || (progressScores.get(student.id) || student.avgScore) < 70 || student.assignmentCompletion < 65);
    }, [students, backendReport, backendHasData, progressScores]);

    // Helper to get backend score for a student
    const getStudentScore = (studentId: string): number | null => {
      if (backendHasData) {
        const bs = backendReport!.students.find(s => s.student_id === studentId);
        if (bs && bs.avg_score > 0) return bs.avg_score;
      }
      if (progressScores.has(studentId)) return progressScores.get(studentId)!;
      return null;
    };

    // Helper to get backend risk level for a student
    const getStudentRisk = (studentId: string): string | null => {
      if (!backendReport) return null;
      const bs = backendReport.students.find(s => s.student_id === studentId);
      return bs ? normalizeAnalyticsRisk(bs.risk_level) : null;
    };

    // Topic performance comes only from completed assessment analytics.
    const effectiveTopicPerformance = useMemo(() => {
      return deriveTopicPerformance(backendReport?.insights?.topic_performance);
    }, [backendReport]);

    const handleExportReport = async () => {
      try {
        const { createClassReportPdf, downloadBlob } = await import('../utils/pdfExport');
        const exportDate = new Date().toLocaleDateString('en-CA');
        const pdf = await createClassReportPdf({
          className: selectedClass.name,
          teacherName: userProfile?.name || 'Teacher',
          exportDate,
          classAverage: classAverage > 0 ? classAverage : null,
          students: students.map((student) => ({
            name: student.name,
            lrn: student.lrn,
            score: getStudentScore(student.id) ?? (student.avgScore > 0 ? student.avgScore : null),
            risk: student.aiRisk
              ? `${RISK_LABELS[student.riskLevel]} (set by teacher)`
              : getStudentRisk(student.id) ?? RISK_LABELS[student.riskLevel],
            weakestTopic: student.weakestTopic,
          })),
          topics: effectiveTopicPerformance.map((topic) => ({ name: topic.topic, average: topic.score })),
        });
        downloadBlob(pdf, `class-report-${selectedClass.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${exportDate}.pdf`);
      } catch (error) {
        console.error('[AnalyticsView] class report export failed:', error);
        toast.error('Failed to create the class report. Please try again.');
      }
    };

    const handleRefreshInsights = async () => {
      setInsightsRefreshing(true);
      try {
        const newInsights = await refreshClassInsights(selectedClass.id);
        const report = await getClassAnalytics(selectedClass.id);
        setBackendReport({ ...report, insights: newInsights });
        setBackendError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to generate class insights.';
        console.warn('[AnalyticsView] Refresh insights failed:', message);
        setBackendError(message);
      } finally {
        setInsightsRefreshing(false);
      }
    };

    const selectedManager = useMemo(
      () => teacherOptions.find((teacher) => teacher.uid === selectedManagerId),
      [teacherOptions, selectedManagerId],
    );

    const handleAssignManager = () => {
      if (!selectedManager) {
        toast.error('Select a teacher manager first.');
        return;
      }
      void onAssignManager(selectedManager);
    };

    // SAFETY: trusted internal value already conforms to the asserted type.
    const classBadges = [
      selectedClass.classMetadata?.gradeLevel || selectedClass.gradeLevel,
      selectedClass.classMetadata?.classification || selectedClass.classification,
      selectedClass.classMetadata?.strand || selectedClass.strand,
    ].filter(Boolean) as string[];

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="p-3 sm:p-[24px] xl:p-[32px] space-y-3 sm:space-y-[24px] h-full overflow-y-auto pb-32 sm:pb-36 lg:pb-12"
      >
        {/* Analytics Sub-Header Toolbar with Class Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 mb-3 sm:mb-5">
          <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0 w-full sm:w-auto">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-slate-700 hover:text-indigo-600 bg-white/90 hover:bg-white px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-slate-200/80 shadow-xs backdrop-blur-md transition-all active:scale-95 shrink-0"
            >
              <ChevronLeft size={15} />
              <span>Dashboard</span>
            </button>

            {/* Class Switcher Pill on desktop */}
            <div data-tour="class-switcher" className="hidden sm:flex items-center min-w-0">
              {allClasses.length > 1 ? (
                <div className="relative flex items-center bg-white/90 backdrop-blur-md border border-slate-200/80 hover:border-indigo-300 rounded-xl px-3 shadow-xs transition-all focus-within:ring-2 focus-within:ring-indigo-500/20 max-w-[260px] sm:max-w-xs min-w-0">
                  <BookOpen size={14} className="text-indigo-600 mr-2 shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1.5 hidden md:inline shrink-0">Class:</span>
                  <select
                    value={selectedClass.id}
                    onChange={(e) => {
                      const match = allClasses.find((c) => c.id === e.target.value);
                      if (match && onSelectClass) {
                        onSelectClass(match);
                      }
                    }}
                    aria-label="Select class to view analytics"
                    className="appearance-none bg-transparent text-xs sm:text-[13px] font-bold text-slate-800 border-none focus:outline-none cursor-pointer py-1.5 sm:py-2 pointer-coarse:min-h-11 pr-6 truncate w-full min-w-0"
                  >
                    {allClasses.map((c) => (
                      <option key={c.id} value={c.id} className="text-slate-800 font-medium">
                        {c.name} ({countResolvedStudentsForClass(c, allStudents)} students)
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-xl px-3 py-1.5 sm:py-2 shadow-xs">
                  <BookOpen size={14} className="text-indigo-600 shrink-0" />
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-800 truncate max-w-[200px]">{selectedClass.name}</span>
                </div>
              )}
            </div>

            {/* New Class on mobile: right aligned on top row */}
            {onCreateClass && (
              <button
                onClick={onCreateClass}
                className="sm:hidden flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-white bg-indigo-50 hover:bg-indigo-600 px-3 py-1.5 rounded-xl border border-indigo-200/60 shadow-xs transition-all active:scale-95 shrink-0"
              >
                <Plus size={14} />
                <span>New Class</span>
              </button>
            )}
          </div>

          {/* Class Switcher Pill on mobile: full width second row without overlapping */}
          <div data-tour="class-switcher" className="sm:hidden w-full min-w-0">
            {allClasses.length > 1 ? (
              <div className="relative flex items-center bg-white/90 backdrop-blur-md border border-slate-200/80 hover:border-indigo-300 rounded-xl px-3 shadow-xs transition-all focus-within:ring-2 focus-within:ring-indigo-500/20 w-full min-w-0">
                <BookOpen size={14} className="text-indigo-600 mr-2 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1.5 shrink-0">Class:</span>
                <select
                  value={selectedClass.id}
                  onChange={(e) => {
                    const match = allClasses.find((c) => c.id === e.target.value);
                    if (match && onSelectClass) {
                      onSelectClass(match);
                    }
                  }}
                  aria-label="Select class to view analytics"
                  className="appearance-none bg-transparent text-xs font-bold text-slate-800 border-none focus:outline-none cursor-pointer py-2 pointer-coarse:min-h-11 pr-6 truncate w-full min-w-0"
                >
                  {allClasses.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-800 font-medium">
                      {c.name} ({countResolvedStudentsForClass(c, allStudents)} students)
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-xl px-3 py-2 shadow-xs w-full">
                <BookOpen size={14} className="text-indigo-600 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 truncate">{selectedClass.name}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleExportReport()}
            className="flex items-center justify-center gap-1.5 text-xs sm:text-[13px] font-semibold text-slate-700 hover:text-indigo-600 bg-white/90 hover:bg-white px-3 sm:px-3.5 py-1.5 sm:py-2 pointer-coarse:min-h-11 rounded-xl border border-slate-200/80 shadow-xs transition-all active:scale-95 sm:ml-auto shrink-0"
          >
            <Printer size={14} />
            <span>Class report (PDF)</span>
          </button>

          {/* New Class on desktop */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {onCreateClass && (
              <button
                onClick={onCreateClass}
                className="flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-indigo-600 hover:text-white bg-indigo-50 hover:bg-indigo-600 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-indigo-200/60 shadow-xs transition-all active:scale-95"
              >
                <Plus size={14} />
                <span>New Class</span>
              </button>
            )}
          </div>
        </div>

        {/* Header Card */}
        <header
          data-tour="class-header"
          style={{
            backgroundColor: classColor?.hex || '#6366f1'
          }}
          className="rounded-2xl sm:rounded-[24px] p-2.5 sm:p-5 lg:p-6 shadow-[0_4px_20px_rgba(0,0,0,0.06)] flex flex-col lg:flex-row lg:items-center justify-between gap-1.5 sm:gap-6 relative overflow-hidden group text-white"
        >
          {/* Decorative Circles */}
          <div className="absolute -right-10 -bottom-10 w-32 sm:w-48 h-32 sm:h-48 rounded-full bg-white/10 group-hover:scale-[1.3] transition-transform duration-700 ease-out pointer-events-none" />
          <div className="absolute -left-10 -top-10 w-24 sm:w-32 h-24 sm:h-32 rounded-full bg-white/10 group-hover:scale-[1.2] transition-transform duration-700 delay-75 ease-out pointer-events-none" />

          {/* Left Side Info */}
          <div className="shrink-0 relative z-10 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
              <h1 className="font-display text-sm sm:text-xl lg:text-[26px] font-black tracking-tight text-balance text-white leading-tight">
                {selectedClass.name}
              </h1>
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                {classBadges.map((badge) => (
                  <span
                    key={badge}
                    className="px-1.5 sm:px-2.5 py-0.2 sm:py-0.5 bg-white/20 backdrop-blur-md text-white text-[9px] sm:text-[11px] font-bold uppercase tracking-wider rounded-full shadow-2xs border border-white/20"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>
            <p className="font-body text-[10.5px] sm:text-[13px] text-white/80 font-medium leading-tight">
              Manager: {selectedClass.classMetadata?.managerName || selectedClass.managerName || 'Not assigned'}
            </p>
          </div>

        </header>

        <div data-tour="class-kpis" className="grid grid-cols-2 @4xl:grid-cols-4 gap-2.5 sm:gap-4 w-full">
          {/* Card 1: Class Average */}
          <TeacherStatCard
            color="purple"
            title="Class Average"
            badgeText={classAverage >= 75 ? 'Passing' : classAverage > 0 ? 'Needs Boost' : 'Pending'}
            icon={Target}
            value={`${Math.round(classAverage)}%`}
            subtitle="Cohort Score"
            scorePercent={Math.round(classAverage)}
            footerLabel="Cohort Score"
            footerBadge={classAverage >= 75 ? 'Passing' : 'Needs Boost'}
          />

          {/* Card 2: Completion */}
          <TeacherStatCard
            color="cyan"
            title="Completion"
            badgeText={completionRate >= 75 ? 'On Track' : 'In Progress'}
            icon={CheckCircle}
            value={`${Math.round(completionRate)}%`}
            subtitle="Module Completion"
            scorePercent={Math.round(completionRate)}
            footerLabel="Completion"
            footerBadge={`${Math.round(completionRate)}%`}
          />

          {/* Card 3: Participation */}
          <TeacherStatCard
            color="green"
            title="Participation"
            badgeText="Active"
            icon={Users}
            value={`${Math.round(participationRate)}%`}
            subtitle="Active Engagement"
            scorePercent={Math.round(participationRate)}
            footerLabel="Participation"
            footerBadge={`${Math.round((participationRate / 100) * students.length)} active`}
          />

          {/* Card 4: Needs Attention */}
          <TeacherStatCard
            color="rose"
            title="Needs Attention"
            badgeText={attentionStudents.length > 0 ? 'Priority' : 'Clear'}
            icon={AlertTriangle}
            value={attentionStudents.length}
            subtitle="At-Risk Students"
            scorePercent={students.length > 0 ? Math.round((attentionStudents.length / students.length) * 100) : 0}
            footerLabel="At-Risk Rate"
            footerBadge={students.length > 0 ? `${Math.round((attentionStudents.length / students.length) * 100)}%` : '0%'}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 sm:gap-6 h-auto xl:h-[600px]">
          {/* Left Column - Student List */}
          <div data-tour="class-students" className="xl:col-span-1 bg-white/80 backdrop-blur-[12px] rounded-[18px] shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white flex flex-col overflow-hidden h-[min(440px,65dvh)] sm:h-[min(480px,65dvh)] xl:h-full">
            <div className="p-3.5 sm:p-5 border-b border-[#f1f5f9] shrink-0">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="font-display text-[15px] sm:text-base font-bold text-[#1e293b] text-balance">Students <span className="font-display text-[#64748b] text-[13px] font-bold tabular-nums">({visibleStudents.length})</span></h2>
                  <p className="font-body text-[11px] text-[#64748b] mt-0.5 hidden sm:block">Click any student to view diagnosis & intervention</p>
                </div>
                <button
                  onClick={() => onAddStudents?.()}
                  aria-label="Add students to class"
                  className="font-body text-[11px] font-bold uppercase tracking-wider text-[#a855f7] hover:text-[#9333ea] bg-[#a855f7]/10 hover:bg-[#a855f7]/20 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>
              <label className="flex items-center bg-white px-3 sm:px-4 py-1.5 sm:py-2 pointer-coarse:min-h-11 rounded-[12px] sm:rounded-[14px] shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-[#f1f5f9] group cursor-text">
                <Search className="w-4 h-4 text-[#64748b] shrink-0 group-focus-within:text-[#a855f7] transition-colors" />
                <input
                  type="text"
                  placeholder="Search students..."
                  aria-label="Search students"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-transparent border-none focus:outline-none ml-2 text-[13px] w-full text-[#475569] placeholder:text-[#64748b]"
                />
              </label>
              <div className="flex items-center gap-1.5 sm:gap-2 mt-3 sm:mt-4 overflow-x-auto no-scrollbar pb-1">
                <button
                  onClick={() => setFilterType('All')}
                  aria-label="Filter all students"
                  className={`px-3 py-1.5 pointer-coarse:min-h-11 text-[11px] font-semibold rounded-[14px] whitespace-nowrap transition-all hover:scale-[1.02] ${filterType === 'All' ? 'bg-[#a855f7] text-white shadow-[0_1px_4px_rgba(168,85,247,0.15)]' : 'bg-[#f8fafc] text-[#64748b] hover:bg-[#f1f5f9]'}`}
                >All Students</button>
                <button
                  onClick={() => setFilterType('Good')}
                  aria-label="Filter top performers"
                  className={`px-3 py-1.5 pointer-coarse:min-h-11 text-[11px] font-semibold rounded-[14px] whitespace-nowrap transition-all hover:scale-[1.02] ${filterType === 'Good' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100/50 shadow-[0_1px_4px_rgba(0,0,0,0.04)]' : 'bg-emerald-50/40 text-emerald-600 border border-emerald-50 hover:bg-emerald-50'}`}
                >Top Performers</button>
                <button
                  onClick={() => setFilterType('Risk')}
                  aria-label="Filter students needing attention"
                  className={`px-3 py-1.5 pointer-coarse:min-h-11 text-[11px] font-semibold rounded-[14px] whitespace-nowrap transition-all hover:scale-[1.02] ${filterType === 'Risk' ? 'bg-rose-50 text-rose-600 border border-rose-100/50 shadow-[0_1px_4px_rgba(0,0,0,0.04)]' : 'bg-rose-50/40 text-rose-600 border border-rose-50 hover:bg-rose-50'}`}
                >Needs Attention</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4 flex flex-col no-scrollbar">
              <Virtuoso
                style={{ height: '100%' }}
                data={visibleStudents}
                className="no-scrollbar"
                itemContent={(_, student) => {
                  const backendScore = getStudentScore(student.id);
                  const enrichedStudent = backendScore !== null ? { ...student, avgScore: backendScore } : student;
                  return (
                    <div className="py-[6px] px-[8px]">
                      <StudentCard student={enrichedStudent} onViewStudent={onViewStudent} onCreateAccount={onCreateAccount} onRemoveStudent={onRemoveStudent} />
                    </div>
                  );
                }}
                computeItemKey={(index, student) => buildStudentViewKey(student)}
              />
            </div>
          </div>

          {/* Right Column - Charts & Lists */}
          <div className="xl:col-span-2 flex flex-col gap-4 sm:gap-6 h-auto xl:h-full xl:overflow-y-auto no-scrollbar pb-10 xl:pb-0">
            {/* Top Row Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {/* Visual Chart 1: Risk Distribution */}
              <div data-tour="class-risk-chart" className="bg-white/80 backdrop-blur-[12px] rounded-[18px] p-4 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white flex flex-col group h-[290px] sm:h-[340px]">
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <div>
                    <h3 className="font-display font-bold text-[15px] text-[#1e293b] text-balance">Risk Distribution</h3>
                    <p className="font-body text-[11px] text-[#64748b] mt-0.5">Cohort Support Status</p>
                  </div>
                </div>
                {riskDistribution.length === 0 ? (
                  <p className="flex flex-1 items-center justify-center text-sm text-slate-500">
                    {students.length === 0 ? 'No students in this class yet.' : 'Risk assessment data is not available yet.'}
                  </p>
                ) : <div className="relative w-full flex-1 min-h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={riskDistribution}>
                      <CartesianGrid strokeDasharray="4 4" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" axisLine={{ stroke: '#cbd5e1', strokeWidth: 2 }} tickLine={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 700, fontFamily: 'var(--font-body)' }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-body)' }} />
                      <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontFamily: 'var(--font-body)' }} />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={55}>
                        {riskDistribution.map((entry, index) => {
                          const mapping = { 'Critical': '#dc2626', 'High Risk': '#f43f5e', 'Medium Risk': '#f59e0b', 'Low Risk': '#10b981', 'Unassessed': '#94a3b8' };
                          return <Cell key={`cell-${index}`} fill={recordGet(mapping, entry.name) ?? entry.color} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>}
              </div>

              {/* Visual Chart 2: Topic Performance */}
              <div data-tour="class-topic-chart" className="bg-white/80 backdrop-blur-[12px] rounded-[18px] p-4 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white flex flex-col group h-[320px] sm:h-[340px]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-3 sm:mb-4">
                  <div>
                    <h3 className="font-display font-bold text-[15px] text-[#1e293b] text-balance">Topic Performance</h3>
                    <p className="font-body text-[11px] text-[#64748b] mt-0.5">Grade 11 General Mathematics</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] font-bold text-[#64748b] font-body">
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> ≥75%</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> 60–74%</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> &lt;60%</span>
                  </div>
                </div>
                <div className="relative w-full flex-1 min-h-[220px]">
                  {effectiveTopicPerformance.length === 0 ? (
                    <p className="flex h-full items-center justify-center text-sm text-slate-500">
                      No topic assessment data is available yet.
                    </p>
                  ) : <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={effectiveTopicPerformance} layout="vertical" margin={{ top: 0, right: 15, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="4 4" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-body)' }} tickFormatter={(val) => `${val}%`} />
                      <YAxis dataKey="topic" type="category" width={120} axisLine={{ stroke: '#cbd5e1', strokeWidth: 1.5 }} tickLine={false} tick={{ fill: '#1e293b', fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-body)' }} />
                      <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(val: number) => [`${val}%`, 'Accuracy']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontFamily: 'var(--font-body)' }} />
                      <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={15}>
                        {effectiveTopicPerformance.map((entry, index) => {
                          const color = entry.score >= 75 ? '#10b981' : entry.score >= 60 ? '#f59e0b' : '#f43f5e';
                          return <Cell key={`cell-${index}`} fill={color} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>}
                </div>
              </div>
            </div>

            {/* Bottom Row Lists */}
            <div data-tour="class-highlights" className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {/* Top Performers List */}
              <div className="bg-white/80 backdrop-blur-[12px] rounded-[18px] p-4 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-display font-bold text-[15px] text-[#1e293b] flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-500" />
                      Top Performers
                    </h3>
                    <p className="font-body text-[11px] text-[#64748b] mt-0.5 hidden sm:block">Click student to view intervention profile</p>
                  </div>
                </div>
                <div className="space-y-[8px]">
                  {topPerformers.map((student) => (
                    <div
                      key={`top-${student.id}`}
                      onClick={() => onViewStudent(student)}
                      className="flex justify-between items-center p-3 bg-emerald-50/40 hover:bg-emerald-50/80 rounded-[14px] border border-emerald-100/70 group hover:scale-[1.01] hover:shadow-sm transition-all cursor-pointer"
                    >
                      <span className="font-body text-[13px] font-bold text-[#1e293b] group-hover:text-emerald-800 transition-colors">{student.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-[13px] font-bold text-emerald-600 tabular-nums">{getStudentScore(student.id) ?? student.avgScore}%</span>
                        <ChevronRight size={15} className="text-emerald-400 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  ))}
                  {topPerformers.length === 0 && <p className="font-body text-xs text-muted-foreground">No students available yet.</p>}
                </div>
              </div>

              {/* Needs Attention List */}
              <div className="bg-white/80 backdrop-blur-[12px] rounded-[18px] p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-display font-bold text-[15px] text-[#1e293b] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500" />
                      Needs Attention
                    </h3>
                    <p className="font-body text-[11px] text-[#64748b] mt-0.5 hidden sm:block">Click student to launch targeted support</p>
                  </div>
                </div>
                <div className="space-y-[8px]">
                  {attentionStudents.slice(0, 4).map((student) => {
                    const backendRisk = getStudentRisk(student.id);
                    const riskLabel = backendRisk === 'PENDING_ASSESSMENT' ? 'Unassessed' : backendRisk || (student.riskLevel === 'high' ? 'HIGH RISK' : 'MEDIUM RISK');
                    const isCritical = backendRisk === 'Critical' || (student.avgScore === 0 && student.riskLevel === 'high');
                    const isHigh = backendRisk === 'High Risk' || student.riskLevel === 'high';
                    const theme = isCritical ? 'bg-red-50/60 border-red-100' : isHigh ? 'bg-rose-50/40 border-rose-50' : 'bg-amber-50/40 border-amber-50';
                    const labelColor = isCritical ? 'text-red-700' : isHigh ? 'text-rose-600' : 'text-amber-600';
                    return (
                      <div
                        key={`attn-${student.id}`}
                        onClick={() => onViewStudent(student)}
                        className={`flex justify-between items-center p-3 rounded-[14px] border group hover:scale-[1.01] hover:shadow-sm transition-all cursor-pointer ${theme}`}
                      >
                        <span className="font-body text-[13px] font-bold text-[#1e293b]">{student.name}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider bg-white px-2 py-0.5 rounded-[14px] shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-[#f1f5f9] ${labelColor}`}>
                            {riskLabel.toUpperCase()}
                          </span>
                          <ChevronRight size={15} className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </div>
                    );
                  })}
                  {attentionStudents.length === 0 && <p className="font-body text-xs text-muted-foreground">No urgent students.</p>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* AI Class Insights Panel */}
        <>
          <div data-tour="class-ai-insights" className="bg-gradient-to-br from-indigo-50/80 to-purple-50/60 backdrop-blur-[12px] rounded-[18px] p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-indigo-100/50">
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setShowInsights(!showInsights)}
                className="relative flex items-center gap-2 text-[15px] font-semibold text-[#1e293b] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3"
              >
                <Sparkles className="w-4 h-4 text-indigo-500" />
                AI Class Insights
                <ChevronDown className={`w-4 h-4 text-[#64748b] transition-transform ${showInsights ? '' : '-rotate-90'}`} />
              </button>
              <button
                onClick={handleRefreshInsights}
                disabled={insightsRefreshing}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 bg-white/70 hover:bg-white px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${insightsRefreshing ? 'animate-spin' : ''}`} />
                {insightsRefreshing ? 'Refreshing...' : backendReport?.insights ? 'Refresh AI Analysis' : 'Generate AI Analysis'}
              </button>
            </div>
            {showInsights && (
              backendLoading && !backendReport?.insights ? (
                <p className="text-[12px] text-[#475569] leading-relaxed" role="status">Loading class insights...</p>
              ) : backendError && !backendReport?.insights ? (
                <p className="text-[12px] text-rose-700 leading-relaxed" role="alert">{backendError}</p>
              ) : !backendReport?.insights ? (
                <p className="text-[12px] text-[#475569] leading-relaxed">
                  {backendReport && backendReport.students.every((student) => student.quiz_attempt_count === 0)
                    ? 'No assessments yet. Generate insights after students complete an assessment.'
                    : 'Class insights are not available yet.'}
                </p>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white/70 rounded-[14px] p-4 border border-white">
                  <div className="flex items-center gap-2 mb-2">
                    <BarChart3 size={18} className="text-indigo-600" />
                    <h4 className="text-[13px] font-semibold text-[#1e293b]">Class Overview</h4>
                  </div>
                  <p className="text-[12px] text-[#475569] leading-relaxed"><AiText inline>{backendReport.insights.class_summary}</AiText></p>
                </div>
                <div className="bg-white/70 rounded-[14px] p-4 border border-white">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp size={18} className="text-emerald-600" />
                    <h4 className="text-[13px] font-semibold text-[#1e293b]">What's Working</h4>
                  </div>
                  <p className="text-[12px] text-[#475569] leading-relaxed"><AiText inline>{backendReport.insights.class_strengths}</AiText></p>
                </div>
                <div className="bg-white/70 rounded-[14px] p-4 border border-white">
                  <div className="flex items-center gap-2 mb-2">
                    <Target size={18} className="text-amber-600" />
                    <h4 className="text-[13px] font-semibold text-[#1e293b]">Recommended Actions</h4>
                  </div>
                  <ul className="space-y-1.5">
                    {backendReport.insights.recommended_actions.map((action, i) => (
                      <li key={i} className="text-[12px] text-[#475569] leading-relaxed flex items-start gap-1.5">
                        <span className="text-indigo-500 mt-0.5 shrink-0">•</span>
                        <AiText inline>{action}</AiText>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              )
            )}
          </div>
        </>

        <SectionManagementPanel
          students={students}
          allClasses={allClasses}
          currentClass={selectedClass}
          onReassignSection={onReassignSection}
          reassignBusyId={reassignBusyId}
        />
      </motion.div>
    );
  };

// Intervention View
const LEARNING_PATH_ERROR = 'Unable to generate learning path. Please try again later.';

const InterventionView: React.FC<{
  student: StudentView;
  onRiskOverride: (level: RiskLevel | null) => Promise<void>;
  teacherId: string;
  teacherName: string;
  onStudentUpdated: (student: StudentView) => void;
  onBack: () => void;
  onNavigateToQuizMaker?: (tab?: 'create' | 'bank') => void;
  initialCache?: { lessonPlan: LessonPlanResponse | null; learningPath: string; gradeDraft: string; sectionDraft: string };
  onCacheUpdate?: (studentId: string, cache: { lessonPlan: LessonPlanResponse | null; learningPath: string; gradeDraft: string; sectionDraft: string }) => void;
}> = ({ student, onRiskOverride, teacherId, teacherName, onStudentUpdated, onBack, onNavigateToQuizMaker, initialCache, onCacheUpdate }) => {
  // SAFETY: trusted internal value already conforms to the asserted type.
  const normalizedRiskLevel = (student.riskLevel || 'low').toLowerCase() as 'high' | 'medium' | 'low';
  const isUrgentBarrier = normalizedRiskLevel === 'high' || normalizedRiskLevel === 'medium';
  const analysisTone = isUrgentBarrier
    ? {
      card: 'bg-[#FF8B8B]/14 border-[#FF8B8B]/35',
      icon: 'bg-red-600',
      bullet: 'text-[#FF8B8B]',
    }
    : {
      card: 'bg-[#a855f7]/12 border-[#a855f7]/30',
      icon: 'bg-[#a855f7]',
      bullet: 'text-[#a855f7]',
    };
  const rolloutFlags = useMemo(() => apiService.getImportGroundedRolloutFlags(), []);
  const effectiveWeakestTopic = useMemo(() => {
    if (student.weakestTopic && student.weakestTopic !== 'N/A' && student.weakestTopic.trim()) {
      return student.weakestTopic.trim();
    }
    const fromStruggles = student.struggles?.find((s) => s && s !== 'N/A' && s.trim());
    if (fromStruggles) return fromStruggles.trim();
    return 'Foundational Mathematics';
  }, [student.weakestTopic, student.struggles]);

  // Keyed on content, not the array reference: roster merges hand us a new `student` object with the same
  // struggles, which would otherwise refire the AI learning-path request below.
  const strugglesKey = (student.struggles || []).join('\u0000');
  const effectiveStruggles = useMemo(() => {
    const valid = (student.struggles || []).filter((s) => s && s !== 'N/A' && s.trim());
    return valid.length > 0 ? valid : [effectiveWeakestTopic];
  }, [strugglesKey, effectiveWeakestTopic]);

  const [interventionPlan, setInterventionPlan] = useState<InterventionPlan | null>(null);
  const [savingRisk, setSavingRisk] = useState(false);
  // The teacher's label wins over the plan's AI label.
  const planRisk = student.aiRisk ? '' : interventionPlan?.risk_level || '';
  const riskText = planRisk || RISK_LABELS[student.riskLevel];

  const handleRiskChange = async (choice: string) => {
    const level = (['high', 'medium', 'low'] as const).find((option) => option === choice) ?? null;
    setSavingRisk(true);
    try {
      await onRiskOverride(level);
      toast.success(level ? `${student.name} is now marked ${RISK_LABELS[level]}.` : `${student.name} uses the AI risk label again.`);
    } catch (error) {
      console.error('[InterventionView] risk override failed:', error);
      toast.error('Could not save the risk label. Please try again.');
    } finally {
      setSavingRisk(false);
    }
  };
  const [interventionTab, setInterventionTab] = useState<'overview' | 'path' | 'lesson'>('overview');
  const [interventionLoading, setInterventionLoading] = useState(true);
  const [isPathAssigned, setIsPathAssigned] = useState(false);
  const [selectedStep, setSelectedStep] = useState<import('../services/interventionService').LearningStep | null>(null);
  const [learningPath, setLearningPath] = useState<string>(initialCache?.learningPath || '');
  const hasCachedLearningPath = Boolean(initialCache?.learningPath) && initialCache?.learningPath !== LEARNING_PATH_ERROR;
  const [pathLoading, setPathLoading] = useState(!hasCachedLearningPath);
  const [gradeDraft, setGradeDraft] = useState(initialCache?.gradeDraft || 'Grade 11');
  const [sectionDraft, setSectionDraft] = useState(initialCache?.sectionDraft || student.section || 'Section A');
  const [savingSection, setSavingSection] = useState(false);
  const [lessonPlan, setLessonPlan] = useState<LessonPlanResponse | null>(initialCache?.lessonPlan ?? null);
  const [lessonCurriculumSources, setLessonCurriculumSources] = useState<CurriculumSource[]>([]);
  const [analysisCurriculumContext, setAnalysisCurriculumContext] = useState('');
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState('');
  const [lessonSourceFilter, setLessonSourceFilter] = useState<string>('all');
  const [lessonMaterialFilter, setLessonMaterialFilter] = useState<string>('all');
  const [allowReviewSources, setAllowReviewSources] = useState(false);
  const [allowUnverifiedLesson, setAllowUnverifiedLesson] = useState(false);
  const [savedLessonPlanId, setSavedLessonPlanId] = useState<string | null>(null);
  const [savingLessonDraft, setSavingLessonDraft] = useState(false);
  const [publishingLesson, setPublishingLesson] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportModalStep, setExportModalStep] = useState<'choose' | 'bank'>('choose');
  const [bankQuizzes, setBankQuizzes] = useState<GeneratedQuiz[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [assigningQuizId, setAssigningQuizId] = useState<string | null>(null);
  // Drawer state
  const [showQuizDrawer, setShowQuizDrawer] = useState(false);
  const [drawerDirty, setDrawerDirty] = useState(false);  // true once quiz generation starts
  const [showDrawerCloseConfirm, setShowDrawerCloseConfirm] = useState(false);
  const [mobileStudentExpanded, setMobileStudentExpanded] = useState(false);

  useEffect(() => {
    setGradeDraft(student.grade || 'Grade 11');
    setSectionDraft(student.section || 'Section A');
  }, [student.grade, student.section]);

  // Fetch intervention plan from backend
  const assignedUid = student.accountUid || student.id;
  const distinctIds = [...new Set([student.id, assignedUid])];

  const handleAssignBankQuiz = async (quiz: GeneratedQuiz) => {
    if (!teacherId) {
      toast.error('Sign in to assign quizzes.');
      return;
    }
    if (student.hasRegisteredAccount !== true) {
      toast.error(`${student.name} has no account yet. Create one before assigning a quiz.`);
      return;
    }
    setAssigningQuizId(quiz.id);
    try {
      await assignQuizToStudent(quiz.id, assignedUid, teacherId);
      setShowExportModal(false);
      toast.success(`"${quiz.title}" assigned to ${student.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign quiz');
    } finally {
      setAssigningQuizId(null);
    }
  };
  useEffect(() => {
    let cancelled = false;
    setInterventionLoading(true);
    getInterventionPlan(student.id)
      .then((plan) => { if (!cancelled) setInterventionPlan(plan); })
      .catch((err) => console.warn('[InterventionView] Backend fetch failed:', err))
      .finally(() => { if (!cancelled) setInterventionLoading(false); });
    // Check if already assigned
    Promise.all(distinctIds.map((id) => getAssignedModuleIds(id)))
      .then((assignedModules) => {
        if (!cancelled) setIsPathAssigned(assignedModules.some((modules) => modules.length > 0));
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [student.id, assignedUid]);

  // Fetch real progress data for this student (progress/{accountUid || id})
  const [studentProgressScore, setStudentProgressScore] = useState<number | null>(null);
  const [studentModulesCompleted, setStudentModulesCompleted] = useState<{ completed: number; total: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const uid = student.accountUid || student.id;
    getUserProgress(uid)
      .then((progress) => {
        if (cancelled) return;
        if (progress?.averageScore) {
          setStudentProgressScore(Math.round(progress.averageScore));
        }
        // Count modules where all lessons+quizzes are completed
        if (progress?.subjects) {
          let completed = 0;
          let total = 0;
          for (const subj of Object.values(progress.subjects)) {
            for (const mod of Object.values(subj.modulesProgress || {})) {
              total++;
              if (mod.progress >= 100) completed++;
            }
          }
          setStudentModulesCompleted({ completed, total });
        }
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [student.id, student.accountUid]);

  // Escape key closes drawer (with confirm if dirty), Escape also closes export modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showDrawerCloseConfirm) { setShowDrawerCloseConfirm(false); return; }
      if (showQuizDrawer) {
        if (drawerDirty) { setShowDrawerCloseConfirm(true); } else { setShowQuizDrawer(false); }
        return;
      }
      if (showExportModal) { setShowExportModal(false); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showQuizDrawer, showExportModal, drawerDirty, showDrawerCloseConfirm]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (showQuizDrawer) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = prev; };
    }
  }, [showQuizDrawer]);

  useEffect(() => {
    onCacheUpdate?.(student.id, { lessonPlan, learningPath, gradeDraft, sectionDraft });
  }, [lessonPlan, learningPath, gradeDraft, sectionDraft, student.id, onCacheUpdate]);

  // Reopening a student reuses the cached path; it is refetched only when the student or struggles change.
  const learningPathKey = [student.id, ...effectiveStruggles].join('\u0000');
  const fetchedPathKeyRef = useRef(hasCachedLearningPath ? learningPathKey : null);
  useEffect(() => {
    if (fetchedPathKeyRef.current === learningPathKey) return;
    let active = true;
    const fetchPath = async () => {
      setPathLoading(true);
      try {
        let curriculumContext = '';
        try {
          curriculumContext = await fetchAnalysisCurriculumContext(
            effectiveStruggles,
            'general_math',
          );
          if (active) setAnalysisCurriculumContext(curriculumContext);
        } catch {
          if (active) setAnalysisCurriculumContext('');
        }

        const response = await apiService.getLearningPath({
          weaknesses: effectiveStruggles,
          gradeLevel: 'High School',
          subject: 'general_math',
        });
        if (!active) return;
        const enrichedLearningPath = curriculumContext
          ? `${response.learningPath}\n\n${curriculumContext}`
          : response.learningPath;
        fetchedPathKeyRef.current = learningPathKey;
        setLearningPath(enrichedLearningPath);
      } catch {
        if (!active) return;
        setLearningPath(LEARNING_PATH_ERROR);
        setAnalysisCurriculumContext('');
      } finally {
        if (active) setPathLoading(false);
      }
    };
    void fetchPath();
    return () => {
      active = false;
    };
  }, [learningPathKey]);

  const generateTargetedLessonPlan = useCallback(async () => {
    setLessonLoading(true);
    setLessonError('');
    try {
      const classSectionId = student.classSectionId || buildClassSectionId(gradeDraft || 'Grade 11', sectionDraft || 'Section A');
      const selectedCompetency = effectiveStruggles[0];
      const response = await generateLessonPlanWithCurriculumGrounding({
        gradeLevel: gradeDraft || student.grade || 'Grade 11',
        subject: 'general_math',
        quarter: 1,
        moduleUnit: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
        lessonTitle: `Grounded Lesson: ${selectedCompetency}`,
        learningCompetency: selectedCompetency,
        learnerLevel: student.avgScore < 60 ? 'support' : student.avgScore < 80 ? 'developing' : 'advanced',
        classSectionId,
        className: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
        focusTopics: effectiveStruggles,
        topicCount: 5,
        preferImportedTopics: rolloutFlags.lessonEnabled,
        allowReviewSources,
        allowUnverifiedLesson,
      }, true);
      setLessonPlan(response);
      setLessonCurriculumSources(response.curriculumSources || []);
      setSavedLessonPlanId(null);
      void apiService.reportImportGroundedFeedback({
        flow: 'lesson',
        status: 'success',
        classSectionId,
        className: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
        metadata: {
          usedImportedTopics: response.usedImportedTopics,
          importedTopicCount: response.importedTopicCount,
          blockCount: response.blocks.length,
          publishReady: response.publishReady,
          sourceLegitimacyStatus: response.sourceLegitimacy.status,
          selfValidationPassed: response.selfValidation.passed,
          importGroundingEnabled: rolloutFlags.lessonEnabled,
        },
      });
    } catch (err) {
      let errorMessage = err instanceof Error ? err.message : 'Unable to generate lesson plan at this time.';
      if (err instanceof ApiError && err.status === 422) {
        try {
          // SAFETY: trusted internal value already conforms to the asserted type.
          const parsed = JSON.parse(err.responseBody) as {
            detail?: {
              message?: string;
              sourceLegitimacy?: { status?: string; issues?: string[] };
              selfValidation?: { issues?: string[] };
            };
          };
          const detail = parsed?.detail;

          // Auto-retry with allowUnverifiedLesson if self-validation was the only blocker
          if (detail?.selfValidation && !allowUnverifiedLesson) {
            try {
              const classSectionId = student.classSectionId || buildClassSectionId(gradeDraft || 'Grade 11', sectionDraft || 'Section A');
              const selectedCompetency = effectiveStruggles[0];
              const retryResponse = await generateLessonPlanWithCurriculumGrounding({
                gradeLevel: gradeDraft || student.grade || 'Grade 11',
                subject: 'general_math',
                quarter: 1,
                moduleUnit: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
                lessonTitle: `Grounded Lesson: ${selectedCompetency}`,
                learningCompetency: selectedCompetency,
                learnerLevel: student.avgScore < 60 ? 'support' : student.avgScore < 80 ? 'developing' : 'advanced',
                classSectionId,
                className: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
                focusTopics: effectiveStruggles,
                topicCount: 5,
                preferImportedTopics: rolloutFlags.lessonEnabled,
                allowReviewSources,
                allowUnverifiedLesson: true,
              }, true);
              setLessonPlan(retryResponse);
              setLessonCurriculumSources(retryResponse.curriculumSources || []);
              setSavedLessonPlanId(null);
              setLessonError('');
              return;
            } catch {
              // Retry also failed — fall through to show original error
            }
          }

          if (detail?.message) {
            errorMessage = detail.message;
          }
          const sourceIssues = detail?.sourceLegitimacy?.issues || [];
          const validationIssues = detail?.selfValidation?.issues || [];
          const issuePreview = [...sourceIssues, ...validationIssues].filter(Boolean).slice(0, 3);
          if (issuePreview.length > 0) {
            errorMessage = `${errorMessage} ${issuePreview.join(' ')}`;
          }
        } catch {
          // Keep original ApiError message when body is not JSON.
        }
      }
      setLessonError(errorMessage);
      setLessonPlan(null);
      setLessonCurriculumSources([]);
      void apiService.reportImportGroundedFeedback({
        flow: 'lesson',
        status: 'failed',
        classSectionId: student.classSectionId || buildClassSectionId(gradeDraft || 'Grade 11', sectionDraft || 'Section A'),
        className: [gradeDraft, sectionDraft].filter(Boolean).join(' - ') || student.className,
        metadata: {
          error: errorMessage,
          allowReviewSources,
          allowUnverifiedLesson,
          importGroundingEnabled: rolloutFlags.lessonEnabled,
        },
      });
    } finally {
      setLessonLoading(false);
    }
  }, [student, gradeDraft, sectionDraft, rolloutFlags.lessonEnabled, allowReviewSources, allowUnverifiedLesson]);

  const saveLessonDraft = useCallback(async (): Promise<string | null> => {
    if (!lessonPlan) {
      toast.error('Generate a lesson plan first.');
      return null;
    }

    setSavingLessonDraft(true);
    try {
      const lessonId = await saveGeneratedLessonPlan(lessonPlan, teacherId, {
        teacherName,
        studentId: student.id,
        studentName: student.name,
      });
      setSavedLessonPlanId(lessonId);
      toast.success('Lesson plan saved as draft.');
      return lessonId;
    } catch (error) {
      console.error('Failed to save lesson draft:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save lesson draft.');
      return null;
    } finally {
      setSavingLessonDraft(false);
    }
  }, [lessonPlan, teacherId, teacherName, student.id, student.name]);

  const publishCurrentLessonPlan = useCallback(async () => {
    if (!lessonPlan) {
      toast.error('Generate a lesson plan first.');
      return;
    }

    if (!lessonPlan.publishReady) {
      const issues = [...lessonPlan.sourceLegitimacy.issues, ...lessonPlan.selfValidation.issues]
        .filter(Boolean)
        .slice(0, 2)
        .join(' ');
      toast.error(issues || 'Lesson is not publish-ready. Resolve legitimacy and validation checks first.');
      return;
    }

    setPublishingLesson(true);
    try {
      let lessonId = savedLessonPlanId;
      if (!lessonId) {
        lessonId = await saveLessonDraft();
      }
      if (!lessonId) {
        return;
      }

      await publishLessonPlan(lessonId);
      toast.success('Lesson plan published to class content.');
      void apiService.reportImportGroundedFeedback({
        flow: 'lesson',
        status: 'success',
        classSectionId: lessonPlan.classSectionId || student.classSectionId,
        className: lessonPlan.className || student.className,
        metadata: {
          action: 'publish_lesson_plan',
          lessonPlanId: lessonId,
          publishReady: lessonPlan.publishReady,
          sourceLegitimacyStatus: lessonPlan.sourceLegitimacy.status,
          selfValidationPassed: lessonPlan.selfValidation.passed,
        },
      });
    } catch (error) {
      console.error('Failed to publish lesson plan:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to publish lesson plan.');
      void apiService.reportImportGroundedFeedback({
        flow: 'lesson',
        status: 'failed',
        classSectionId: lessonPlan.classSectionId || student.classSectionId,
        className: lessonPlan.className || student.className,
        metadata: {
          action: 'publish_lesson_plan',
          error: error instanceof Error ? error.message : 'Failed to publish lesson plan.',
        },
      });
    } finally {
      setPublishingLesson(false);
    }
  }, [lessonPlan, savedLessonPlanId, saveLessonDraft, student.className, student.classSectionId]);

  // The lesson plan is an AI call: generate it the first time the teacher opens the lesson tab for a student
  // (a cached plan counts), then only on Regenerate.
  const lessonRequestedForRef = useRef<string | null>(initialCache?.lessonPlan ? student.id : null);
  useEffect(() => {
    if (interventionTab !== 'lesson' || !rolloutFlags.lessonEnabled || lessonRequestedForRef.current === student.id) return;
    lessonRequestedForRef.current = student.id;
    void generateTargetedLessonPlan();
  }, [interventionTab, student.id, rolloutFlags.lessonEnabled, generateTargetedLessonPlan]);

  useEffect(() => {
    setLessonSourceFilter('all');
    setLessonMaterialFilter('all');
  }, [lessonPlan]);

  const lessonProvenanceSources = useMemo(() => {
    if (!lessonPlan) return [];
    return Array.from(
      new Set(
        lessonPlan.blocks
          .map((block) => block.provenance?.sourceFile?.trim())
          .filter((source): source is string => Boolean(source))
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [lessonPlan]);

  const lessonProvenanceMaterials = useMemo(() => {
    if (!lessonPlan) return [];
    return Array.from(
      new Set(
        lessonPlan.blocks
          .map((block) => block.provenance?.materialId?.trim())
          .filter((material): material is string => Boolean(material))
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [lessonPlan]);

  const filteredLessonBlocks = useMemo(() => {
    if (!lessonPlan) return [];
    return lessonPlan.blocks.filter((block) => {
      const matchesSource =
        lessonSourceFilter === 'all' ||
        (block.provenance?.sourceFile || '').trim() === lessonSourceFilter;
      const matchesMaterial =
        lessonMaterialFilter === 'all' ||
        (block.provenance?.materialId || '').trim() === lessonMaterialFilter;
      return matchesSource && matchesMaterial;
    });
  }, [lessonPlan, lessonSourceFilter, lessonMaterialFilter]);

  const remedialSteps = useMemo(() => {
    if (interventionPlan?.learning_path?.steps?.length) {
      return interventionPlan.learning_path.steps.map((s) => ({
        id: s.step_number,
        type: s.type === 'video_lesson' ? 'video' : s.type === 'assessment' ? 'assessment' : 'quiz',
        title: s.title,
        duration: `${s.duration_minutes} mins`,
        questions: s.num_items || undefined,
        icon: s.type === 'video_lesson' ? Video : s.type === 'assessment' ? CheckCircle2 : s.type === 'review' ? RefreshCw : ClipboardCheck,
        competency: s.competency_tag,
        difficulty: s.difficulty,
        is_completed: s.is_completed,
      }));
    }
    return [
      { id: 1, type: 'video', title: `${effectiveWeakestTopic} Fundamentals`, duration: '8 mins', questions: undefined, icon: Video, competency: '', difficulty: 'easy' as const, is_completed: false },
      { id: 2, type: 'quiz', title: `${effectiveWeakestTopic} Practice`, duration: '12 mins', questions: 10, icon: ClipboardCheck, competency: '', difficulty: 'easy' as const, is_completed: false },
      { id: 3, type: 'assessment', title: 'Final Check', duration: '10 mins', questions: 5, icon: CheckCircle2, competency: '', difficulty: 'medium' as const, is_completed: false },
    ];
  }, [interventionPlan, effectiveWeakestTopic]);

  const handleSaveSectionAssignment = async () => {
    if (!teacherId) {
      toast.error('Unable to update section: teacher context missing');
      return;
    }

    setSavingSection(true);
    try {
      await assignStudentToClassSection(
        student.id,
        gradeDraft,
        sectionDraft,
        teacherId,
        new Date().getFullYear().toString(),
        teacherName,
        { notifyStudent: true }
      );
      await updateManagedStudentSectionAssignment(student.id, gradeDraft, sectionDraft);

      const updatedStudent: StudentView = {
        ...student,
        grade: gradeDraft,
        section: sectionDraft,
        className: [gradeDraft, sectionDraft].filter(Boolean).join(' - '),
        classSectionId: buildClassSectionId(gradeDraft, sectionDraft),
      };

      onStudentUpdated(updatedStudent);
      toast.success('Student section assignment updated');
    } catch (error) {
      console.error('Failed to update student section assignment:', error);
      toast.error('Failed to update section assignment');
    } finally {
      setSavingSection(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full h-full flex flex-col xl:flex-row overflow-y-auto xl:overflow-hidden relative"
    >
      {/* Center Scrollable Content: Insights & Tools */}
      <div className="flex-1 overflow-y-visible xl:overflow-y-auto p-3.5 sm:p-6 xl:p-8 pb-28 sm:pb-32 lg:pb-8 no-scrollbar">
        <div className="max-w-[1000px] mx-auto space-y-4 sm:space-y-6">

          {/* Top Navigation Row: Back Button + Segmented Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2 sm:mb-4">
            <button onClick={onBack} className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-violet-600 transition-colors bg-white/80 hover:bg-white px-4 py-2 rounded-xl backdrop-blur-md shadow-sm border border-slate-200/80 w-max cursor-pointer active:scale-95">
              <ArrowLeft className="w-4 h-4" />
              Back to Classes
            </button>

            {/* Clean Segmented Tabs (Desktop & Tablet) */}
            <div className="hidden sm:inline-flex p-1 bg-slate-100/90 dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-inner">
              <button
                type="button"
                onClick={() => setInterventionTab('overview')}
                className={`px-2.5 sm:px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  interventionTab === 'overview'
                    ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Overview & Diagnosis
              </button>
              <button
                type="button"
                onClick={() => setInterventionTab('path')}
                className={`px-2.5 sm:px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  interventionTab === 'path'
                    ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Learning Path
              </button>
              <button
                type="button"
                onClick={() => setInterventionTab('lesson')}
                className={`px-2.5 sm:px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  interventionTab === 'lesson'
                    ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                AI Lesson Plan
              </button>
            </div>
          </div>

          {/* Mobile Student Profile Card (Replaces the bottom column on mobile) */}
          <div className="xl:hidden bg-white/95 dark:bg-slate-900/90 backdrop-blur-[16px] rounded-2xl p-3.5 border border-slate-200/90 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={student.avatar}
                  alt={student.name}
                  className="w-11 h-11 rounded-full object-cover shadow-xs border-2 border-white dark:border-slate-800 ring-2 ring-violet-200 dark:ring-violet-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{student.name}</h2>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      planRisk.includes('Critical')
                        ? 'text-red-700 bg-red-50 border-red-200 animate-pulse'
                        : student.riskLevel === 'high' || planRisk.includes('High')
                          ? 'text-rose-600 bg-rose-50 border-rose-100'
                          : student.riskLevel === 'medium' || planRisk.includes('Medium')
                            ? 'text-amber-600 bg-amber-50 border-amber-100'
                            : 'text-emerald-600 bg-emerald-50 border-emerald-100'
                    }`}>
                      {riskText}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                    ID: {student.id.substring(0, 8)}
                  </p>
                </div>
              </div>

              {/* Action buttons on mobile header */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    setExportModalStep('choose');
                    setShowExportModal(true);
                  }}
                  className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 text-slate-600 dark:text-slate-300 hover:text-violet-600 flex items-center justify-center transition-colors border border-slate-200/80 dark:border-slate-700 active:scale-95"
                  title="Export Materials"
                  aria-label="Export materials"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileStudentExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 text-violet-700 dark:text-violet-300 font-bold text-xs transition-colors border border-violet-200/60 dark:border-violet-800/60 active:scale-95 cursor-pointer"
                  aria-expanded={mobileStudentExpanded}
                >
                  <span>{mobileStudentExpanded ? 'Close' : 'Details'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${mobileStudentExpanded ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="flex items-center gap-2 mt-2.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-bold shrink-0">
                Score: {interventionPlan?.avg_score || studentProgressScore || student.avgScore}%
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-bold shrink-0">
                Eng: {interventionPlan?.engagement_level || ((studentProgressScore || student.avgScore) > 80 ? 'High' : (studentProgressScore || student.avgScore) > 50 ? 'Medium' : 'Low')}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold shrink-0 truncate max-w-[200px]" title={interventionPlan?.weakest_topic || effectiveWeakestTopic}>
                Weakest: {normalizeTopicDisplay(interventionPlan?.weakest_topic || effectiveWeakestTopic)}
              </span>
            </div>

            {/* Expandable Full Profile & Tools on Mobile */}
            <AnimatePresence>
              {mobileStudentExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden pt-3.5 mt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3"
                >
                  {/* 4 Stats Grid */}
                  <div className="w-full grid grid-cols-2 gap-2.5">
                    <div className="relative overflow-hidden bg-gradient-to-br from-[#9956DE] via-[#8643C8] to-[#7274ED] rounded-xl p-3 text-white shadow-sm border border-white/20">
                      <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-0.5">Avg Score</p>
                      <p className="text-lg font-display font-black text-white tabular-nums">{interventionPlan?.avg_score || studentProgressScore || student.avgScore}%</p>
                    </div>
                    <div className="relative overflow-hidden bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#0369A1] rounded-xl p-3 text-white shadow-sm border border-white/20">
                      <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-0.5">Engagement</p>
                      <p className="text-lg font-display font-black text-white">{interventionPlan?.engagement_level || ((studentProgressScore || student.avgScore) > 80 ? 'High' : (studentProgressScore || student.avgScore) > 50 ? 'Medium' : 'Low')}</p>
                    </div>
                    <div className="relative overflow-hidden bg-gradient-to-br from-[#75D06A] via-[#52B847] to-[#36962C] rounded-xl p-3 text-white shadow-sm border border-white/20">
                      <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-0.5">Last Active</p>
                      <p className="text-xs font-bold text-white mt-0.5 truncate">{interventionPlan?.last_active ? new Date(interventionPlan.last_active).toLocaleDateString() : student.lastActive}</p>
                    </div>
                    <div className="relative overflow-hidden bg-gradient-to-br from-[#FB7185] via-[#F43F5E] to-[#E11D48] rounded-xl p-3 text-white shadow-sm border border-white/20">
                      <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-0.5">Weakest Topic</p>
                      <p className="text-xs font-bold text-white mt-0.5 leading-snug truncate" title={interventionPlan?.weakest_topic || effectiveWeakestTopic}>{normalizeTopicDisplay(interventionPlan?.weakest_topic || effectiveWeakestTopic)}</p>
                    </div>
                  </div>

                  {/* Modules Completed */}
                  {studentModulesCompleted && studentModulesCompleted.total > 0 && (
                    <div className="w-full bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200/60 dark:border-slate-700 flex items-center gap-3">
                      <BadgeCheck size={18} className={studentModulesCompleted.completed === studentModulesCompleted.total ? 'text-emerald-500' : 'text-slate-400'} />
                      <div>
                        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Modules Completed</p>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">{studentModulesCompleted.completed}/{studentModulesCompleted.total}</p>
                      </div>
                    </div>
                  )}

                  {/* Export Materials Full Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      setExportModalStep('choose');
                      setShowExportModal(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl py-2.5 shadow-2xs active:scale-[0.99] transition-transform"
                  >
                    <Printer className="w-4 h-4 text-violet-600" /> Export Materials for {student.name}
                  </button>

                  {/* Section Assignment */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200/60 dark:border-slate-700">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-2.5">Section Assignment</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Grade</label>
                        <Input
                          value={gradeDraft}
                          disabled
                          placeholder="Grade"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-xs h-9 rounded-lg px-3"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Section</label>
                        <Input
                          value={sectionDraft}
                          onChange={(e) => setSectionDraft(e.target.value)}
                          placeholder="Section"
                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-xs h-9 rounded-lg px-3"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveSectionAssignment}
                      disabled={savingSection || (!gradeDraft.trim() || !sectionDraft.trim())}
                      className="w-full mt-2.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg py-2 transition-colors shadow-2xs active:scale-[0.99]"
                    >
                      {savingSection ? 'Updating...' : 'Update Assignment'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Clean Segmented Tabs (Mobile only, placed directly below student card) */}
          <div className="sm:hidden flex w-full p-1 bg-slate-100/90 dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-inner">
            <button
              type="button"
              onClick={() => setInterventionTab('overview')}
              className={`flex-1 py-1.5 pointer-coarse:min-h-11 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${
                interventionTab === 'overview'
                  ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setInterventionTab('path')}
              className={`flex-1 py-1.5 pointer-coarse:min-h-11 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${
                interventionTab === 'path'
                  ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              Path
            </button>
            <button
              type="button"
              onClick={() => setInterventionTab('lesson')}
              className={`flex-1 py-1.5 pointer-coarse:min-h-11 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${
                interventionTab === 'lesson'
                  ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              AI Lesson
            </button>
          </div>

          {/* TAB 1: OVERVIEW & DIAGNOSIS */}
          {interventionTab === 'overview' && (
            <>
              <section aria-label="Risk label" className="bg-white rounded-[20px] p-4 sm:p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <h3 className="text-[15px] font-bold text-[#1e293b]">Risk label: {riskText}</h3>
                  <p className="text-xs text-slate-500">
                    {student.aiRisk
                      ? `You set this label. The AI says ${RISK_LABELS[student.aiRisk.riskLevel]}.`
                      : 'Set by the AI from grades and activity. You can replace it with your own judgment.'}
                  </p>
                </div>
                <select
                  aria-label="Override risk label"
                  value={student.aiRisk ? student.riskLevel : ''}
                  disabled={savingRisk}
                  onChange={(event) => void handleRiskChange(event.target.value)}
                  className="h-10 pointer-coarse:min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                >
                  <option value="">Use AI label</option>
                  <option value="high">High Risk</option>
                  <option value="medium">Medium Risk</option>
                  <option value="low">Low Risk</option>
                </select>
              </section>

              <InterventionChecklistPanel studentId={student.id} accountUid={assignedUid} studentName={student.name} teacherId={teacherId} />

              <AssignTaskPanel
                studentUid={assignedUid}
                studentName={student.name}
                hasAccount={student.hasRegisteredAccount === true}
                teacherId={teacherId}
                teacherName={teacherName}
              />

              {/* AI Analysis Banner — light mint green */}
              <div className="bg-gradient-to-br from-[#ecfdf5] via-[#f0fdf4] to-[#f7fdf9] backdrop-blur-[12px] rounded-[20px] p-[24px] border border-emerald-100 shadow-[0_4px_16px_rgba(16,185,129,0.08)] relative overflow-hidden">
            <div className="absolute right-[-20px] bottom-[-20px] opacity-[0.06] pointer-events-none">
              <Bot className="w-48 h-48 text-emerald-600" />
            </div>

            {/* Header row */}
            <div className="flex items-center gap-3 mb-5 relative z-10">
              <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-[#059669] to-[#10b981] flex items-center justify-center shrink-0 shadow-[0_4px_10px_rgba(5,150,105,0.3)]">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-bold text-[#1e293b] text-balance">AI Analysis</h3>
                <span className="flex items-center gap-1 px-2.5 py-0.5 bg-emerald-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  Insights Active
                </span>
              </div>
            </div>

            {analysisCurriculumContext && (
              <CurriculumSourceBadge
                sources={lessonCurriculumSources}
                className="mb-4 relative z-10"
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full relative z-10">
              {/* Learning Strengths */}
              <div className="bg-white/70 backdrop-blur-sm rounded-[14px] p-4 border border-emerald-100/60 shadow-[0_1px_4px_rgba(0,0,0,0.04)] relative overflow-hidden">
                <div className="absolute left-0 top-0 w-1 h-full bg-emerald-400 rounded-l-[14px]" />
                <h4 className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider mb-2.5 flex items-center gap-1.5 pl-2">
                  <TrendingUp className="w-3.5 h-3.5" /> Learning Strengths
                </h4>
                <p className="text-[13px] text-[#475569] leading-relaxed pl-2">
                  {interventionPlan?.learning_strengths ? <AiText inline>{interventionPlan.learning_strengths}</AiText> : (
                    !isUrgentBarrier
                      ? <>Excels in <span className="font-semibold text-[#1e293b]">{effectiveWeakestTopic}</span>. Demonstrates high engagement during interactive tests.</>
                      : <>Demonstrates engagement but faces challenges. Needs support with foundational topics.</>
                  )}
                </p>
              </div>

              {/* Next Steps */}
              <div className="bg-white/70 backdrop-blur-sm rounded-[14px] p-4 border border-rose-100/60 shadow-[0_1px_4px_rgba(0,0,0,0.04)] relative overflow-hidden">
                <div className="absolute left-0 top-0 w-1 h-full bg-rose-400 rounded-l-[14px]" />
                <h4 className="text-[11px] font-bold text-rose-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5 pl-2">
                  <Target className="w-3.5 h-3.5" /> Next Steps
                </h4>
                <ul className="text-[13px] text-[#475569] leading-relaxed list-none p-0 m-0 space-y-1 pl-2">
                  {interventionPlan?.next_steps_summary ? (
                    <li><AiText inline>{interventionPlan.next_steps_summary}</AiText></li>
                  ) : effectiveStruggles.length > 0 && effectiveStruggles[0] !== 'Foundational Mathematics' ? (
                    effectiveStruggles.map((s, i) => (
                      <li key={i}>Must continue strengthening <span className="font-semibold text-[#1e293b]">{s}</span>.</li>
                    ))
                  ) : (
                    <li>Focus on repetitive practice modules for <span className="font-semibold text-[#1e293b]">{effectiveWeakestTopic}</span>.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
          </>
        )}

        {/* TAB 2: LEARNING PATH */}
        {interventionTab === 'path' && (
          <div className="bg-white/80 backdrop-blur-[12px] rounded-[18px] p-[24px] shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6 border-b border-[#f1f5f9] pb-4">
              <h3 className="text-[15px] font-semibold text-[#1e293b] text-balance">Generated Learning Path</h3>
              <div className="flex items-center gap-2">
                <button disabled={!interventionPlan?.learning_path} onClick={async () => {
                  if (!interventionPlan) return;
                  try {
                    if (isPathAssigned) {
                      const revokedCounts = await Promise.all(distinctIds.map((id) => revokeAssignedModules(id)));
                      const count = revokedCounts.reduce((total, revokedCount) => total + revokedCount, 0);
                      setIsPathAssigned(false);
                      toast.success(`Revoked ${count} assigned module(s) from ${student.name}.`);
                    } else {
                      await assignLearningPathAsModule({ ...interventionPlan, student_id: assignedUid }, teacherId);
                      setIsPathAssigned(true);
                      toast.success(`Learning path assigned to ${student.name}'s modules.`);
                    }
                  } catch (err) {
                    console.error('[InterventionView] Action failed:', err);
                    toast.error(isPathAssigned ? 'Failed to revoke.' : 'Failed to assign learning path.');
                  }
                }} className={`${isPathAssigned ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'} border text-[11px] font-semibold rounded-full px-4 py-1.5 transition-colors shadow-[0_1px_4px_rgba(0,0,0,0.02)] flex items-center gap-1.5 disabled:opacity-50`}>
                  {isPathAssigned ? <><X className="w-3 h-3" /> Revoke</> : <><Send className="w-3 h-3" /> Assign to Student</>}
                </button>
                <button disabled={pathLoading || interventionLoading} onClick={async () => {
                  setInterventionLoading(true);
                  try {
                    const plan = await generateInterventionPlan(student.id);
                    setInterventionPlan(plan);
                  } catch (err) {
                    console.warn('[InterventionView] Regenerate failed:', err);
                  } finally {
                    setInterventionLoading(false);
                  }
                  if (lessonRequestedForRef.current === student.id) {
                    void generateTargetedLessonPlan();
                  }
                }} className="bg-[#f8fafc] hover:bg-white text-[#a855f7] border border-[#f3e8ff] text-[11px] font-semibold rounded-full px-4 py-1.5 transition-colors shadow-[0_1px_4px_rgba(0,0,0,0.02)] flex items-center gap-1.5 disabled:opacity-50">
                  <RefreshCw className={`w-3 h-3 ${interventionLoading ? 'animate-spin' : ''}`} /> {interventionLoading ? 'Analyzing...' : 'Regenerate'}
                </button>
              </div>
            </div>

            <BoneSkeleton
              name="teacher-intervention-learning-path"
              loading={false}
              fixture={null}
              fallback={null}
            >
              {/* Raw markdown text removed as requested, using only visual steps below */}
              <div className="mb-8 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#64748b] uppercase tracking-wider mr-2">Methodology:</span>
                {(interventionPlan?.learning_path?.methodology_tags || ['Interactive', 'Video', 'Practice', 'Quiz']).map((tag) => (
                  <span key={tag} className="px-3 py-1 bg-[#f8fafc] text-[#475569] text-[11px] font-semibold rounded-full border border-[#e2e8f0]">{tag}</span>
                ))}
              </div>

              <div className="relative border-l-2 border-[#e2e8f0] ml-[20px] space-y-[28px] pb-4">
                {remedialSteps.map((step, index) => {
                  let stepIcon = <Video className="w-4 h-4" />;
                  let bgClass = "bg-[#8b5cf6] shadow-[0_4px_10px_rgba(139,92,246,0.3)]";
                  let tagClass = "text-purple-600";
                  let cardHover = "group-hover:border-purple-200";
                  let actionBg = "hover:bg-[#a855f7]";
                  let actionIcon = <Play className="w-4 h-4 ml-0.5" />;

                  if (step.type === 'quiz') {
                    stepIcon = <PenTool className="w-4 h-4" />;
                    bgClass = "bg-sky-500 shadow-[0_4px_10px_rgba(14,165,233,0.3)]";
                    tagClass = "text-sky-600";
                    cardHover = "group-hover:border-sky-200";
                    actionBg = "hover:bg-sky-500";
                    actionIcon = <ChevronRight className="w-4 h-4" />;
                  } else if (step.type === 'assessment') {
                    stepIcon = <CheckCircle2 className="w-4 h-4" />;
                    bgClass = "bg-emerald-500 shadow-[0_4px_10px_rgba(16,185,129,0.3)]";
                    tagClass = "text-emerald-600";
                    cardHover = "group-hover:bg-emerald-50";
                  }

                  return (
                    <motion.div
                      key={step.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className="relative pl-[32px] group"
                    >
                      {/* Step Number Circle */}
                      <div className={`absolute -left-[17px] top-1 w-8 h-8 rounded-full ${bgClass} text-white flex items-center justify-center ring-4 ring-white group-hover:scale-110 transition-transform`}>
                        {stepIcon}
                      </div>

                      {/* Step Content */}
                      <div onClick={() => {
                        if (interventionPlan?.learning_path?.steps?.[index]) {
                          setSelectedStep(interventionPlan.learning_path.steps[index]);
                        }
                      }} className={`${step.type === 'assessment' ? 'bg-emerald-50/50 border-emerald-100' : 'bg-white border-[#f1f5f9]'} rounded-[14px] p-[18px] border shadow-[0_1px_4px_rgba(0,0,0,0.04)] flex justify-between items-center transition-colors cursor-pointer ${cardHover}`}>
                        <div>
                          <span className={`text-[10px] font-semibold uppercase tracking-wider mb-1 block ${tagClass}`}>
                            Step {index + 1} • {step.type === 'video' ? 'Video Lesson' : step.type === 'quiz' ? 'Practice' : 'Assessment'}
                          </span>
                          <p className="font-semibold text-[#1e293b] text-[13px] mb-0.5">{normalizeTopicDisplay(step.title)}</p>
                          <p className="text-[#64748b] text-[11px] flex items-center gap-1.5">
                            {step.type === 'video' && <><Clock className="w-3 h-3" /> {step.duration}</>}
                            {step.type === 'quiz' && <><ListChecks className="w-3 h-3" /> {step.questions ? `${step.questions} questions` : step.duration}</>}
                            {step.type === 'assessment' && <><Target className="w-3 h-3" /> {step.questions ? `${step.questions} assessment questions` : step.duration}</>}
                            {step.competency && <span className="ml-2 px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-mono rounded">{step.competency}</span>}
                          </p>
                        </div>
                        {step.type === 'assessment' ? (
                          <Award className="w-6 h-6 text-emerald-400" />
                        ) : (
                          <button className={`w-8 h-8 rounded-full bg-[#f8fafc] flex items-center justify-center text-[#64748b] ${actionBg} hover:text-white transition-colors border border-[#e2e8f0]`}>
                            {actionIcon}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </BoneSkeleton>
          </div>
        )}

        {/* TAB 3: AI LESSON PLAN */}
        {interventionTab === 'lesson' && (
          <div className="relative bg-white/80 backdrop-blur-[12px] rounded-[18px] p-[24px] shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-white overflow-hidden">
            {/* Locked overlay */}
            {!rolloutFlags.lessonEnabled && (
              <div className="absolute inset-0 z-10 bg-white/70 backdrop-blur-[2px] flex items-center justify-center rounded-[18px]">
                <div className="text-center">
                  <span className="inline-block px-4 py-2 bg-slate-100 border border-slate-200 rounded-full text-[13px] font-semibold text-slate-500">Coming Soon</span>
                  <p className="text-[11px] text-slate-400 mt-2">This feature is temporarily locked.</p>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[15px] font-semibold text-[#1e293b] text-balance">Targeted Lesson Generation</h3>
              <Button
                onClick={() => {
                  lessonRequestedForRef.current = student.id;
                  void generateTargetedLessonPlan();
                }}
                disabled={lessonLoading}
                className="bg-[#a855f7] hover:bg-[#9333ea] text-white h-8 text-[11px] rounded-full px-4"
              >
                {lessonLoading ? 'Loading...' : 'Regenerate'}
              </Button>
            </div>
            <p className="text-[13px] text-[#64748b] mb-6">Configure inputs and requirements for AI lesson generation.</p>

            <div className="bg-[#f8fafc]/80 rounded-[14px] p-[20px] border border-[#f1f5f9] mb-6">
              <div className="flex items-start gap-3 mb-4">
                <Info className="w-4 h-4 text-[#a855f7] shrink-0 mt-0.5" />
                <p className="text-[13px] text-[#475569] leading-relaxed">
                  Class records alone are not enough for import-grounded lesson plans. Ensure course materials are uploaded via <span className="text-[#a855f7] font-semibold">Data Import</span>.
                </p>
              </div>

              <div className="space-y-4 border-t border-[#e2e8f0] pt-5 mt-5">
                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="text-[13px] font-medium text-[#1e293b] group-hover:text-[#a855f7] transition-colors">Allow sources requiring manual review</span>
                  <div className="relative">
                    <input type="checkbox" className="sr-only peer" checked={allowReviewSources} onChange={(e) => setAllowReviewSources(e.target.checked)} />
                    <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#a855f7]"></div>
                  </div>
                </label>
                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="text-[13px] font-medium text-[#1e293b] group-hover:text-[#a855f7] transition-colors">Allow unverified lesson draft</span>
                  <div className="relative">
                    <input type="checkbox" className="sr-only peer" checked={allowUnverifiedLesson} onChange={(e) => setAllowUnverifiedLesson(e.target.checked)} />
                    <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#a855f7]"></div>
                  </div>
                </label>
              </div>
            </div>

            <BoneSkeleton
              name="teacher-intervention-lesson-plan"
              loading={false}
              fixture={null}
              fallback={null}
            >
              {lessonError && (
                <div className="bg-[#FF8B8B]/14 border border-[#FF8B8B]/35 rounded-xl p-3 text-sm text-[#D66A6A] mb-4">
                  {lessonError}
                </div>
              )}

              {lessonPlan && (
                <div className="space-y-4">
                  <div className="bg-[#f8fafc] border border-[#f1f5f9] rounded-[14px] p-5 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
                    <div className="mb-3">
                      <CurriculumSourceBadge sources={lessonCurriculumSources} />
                    </div>
                    <p className="text-[14px] font-semibold text-[#1e293b]">{lessonPlan.lessonTitle}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2">
                      <p className="text-[11px] text-[#64748b]">
                        <span className="font-semibold text-[#475569]">Imported topics:</span> {lessonPlan.usedImportedTopics ? 'Yes' : 'No'} ({lessonPlan.importedTopicCount})
                      </p>
                      <p className="text-[11px] text-[#64748b]">
                        <span className="font-semibold text-[#475569]">Subject:</span> {lessonPlan.subject || 'General Math'} (Q{lessonPlan.quarter || 1})
                      </p>
                    </div>
                    {lessonPlan.curriculumCompetency && (
                      <p className="text-[11px] text-[#a855f7] font-semibold mt-2 bg-[#f3e8ff]/50 px-2 py-1 rounded inline-block">
                        Competency: {lessonPlan.curriculumCompetency}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      <p className="text-[11px] text-[#64748b]">
                        Publish readiness: <span className={`font-semibold ${lessonPlan.publishReady ? 'text-emerald-600' : 'text-rose-500'}`}>{lessonPlan.publishReady ? 'Ready' : 'Blocked'}</span>
                      </p>
                    </div>
                    {lessonPlan.warnings.length > 0 && (
                      <p className="text-[11px] text-amber-600 mt-2 bg-amber-50 px-2 py-1.5 rounded">{lessonPlan.warnings.join(' ')}</p>
                    )}
                  </div>

                  {lessonPlan.lessonObjective && (
                    <div className="bg-white border border-[#e2e8f0] rounded-[14px] p-4 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
                      <p className="text-[10px] font-semibold text-[#64748b] uppercase tracking-wider mb-1.5">Lesson objective</p>
                      <p className="text-[13px] text-[#1e293b]"><AiText inline>{lessonPlan.lessonObjective}</AiText></p>
                    </div>
                  )}

                  {lessonPlan.realWorldHook && (
                    <div className="bg-[#f3e8ff]/50 border border-[#f3e8ff] rounded-[14px] p-4 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
                      <p className="text-[10px] font-semibold text-[#a855f7] uppercase tracking-wider mb-1.5">Real-life application</p>
                      <p className="text-[13px] text-[#1e293b]"><AiText inline>{lessonPlan.realWorldHook}</AiText></p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                    {filteredLessonBlocks.map((block) => (
                      <div key={block.blockId} className="border border-[#e2e8f0] rounded-[14px] p-4 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
                        <h3 className="text-[13px] font-semibold text-[#1e293b]">{block.title}</h3>
                        <p className="text-[11px] text-[#64748b] mt-1">{block.estimatedMinutes} mins {' \u2022 '} {block.strategy}</p>
                        <p className="text-[12px] text-[#475569] mt-2 bg-[#f8fafc] p-2 rounded-lg">{block.objective}</p>
                        <div className="mt-3">
                          <p className="text-[10px] font-semibold text-[#64748b] uppercase tracking-wider mb-1.5">Activities</p>
                          {block.activities.slice(0, 2).map((activity, idx) => (
                            <p key={idx} className="text-[11px] text-[#475569] mb-1 flex items-start gap-1">
                              <span className="text-[#94a3b8] mt-0.5">•</span> <span>{activity}</span>
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-4">
                    <Button
                      variant="outline"
                      onClick={() => void saveLessonDraft()}
                      disabled={savingLessonDraft || !lessonPlan}
                      className="border-[#cbd5e1] text-[#475569] hover:bg-[#f8fafc] text-[12px] h-9 rounded-full px-5"
                    >
                      {savingLessonDraft ? <Skeleton className="h-4 w-16" /> : 'Save Draft'}
                    </Button>
                    <Button
                      onClick={() => void publishCurrentLessonPlan()}
                      disabled={publishingLesson || !lessonPlan || !lessonPlan.publishReady}
                      className="bg-[#10b981] hover:bg-[#059669] text-white text-[12px] h-9 rounded-full px-5"
                    >
                      {publishingLesson ? <Skeleton className="h-4 w-24 bg-white/35" /> : 'Publish Lesson Plan'}
                    </Button>
                  </div>
                </div>
              )}
            </BoneSkeleton>
          </div>
        )}
        </div>
      </div>

      {/* RIGHT SIDEBAR: Student Profile & Actions (Desktop only — Mobile uses dedicated top card) */}
      <aside className="hidden xl:flex xl:w-[320px] 2xl:w-[340px] bg-white/70 backdrop-blur-[24px] border-l border-white shadow-[-4px_0_24px_rgba(0,0,0,0.02)] flex-col shrink-0 xl:h-full xl:overflow-y-auto z-10 no-scrollbar relative">
        <div className="p-4 sm:p-[24px] space-y-4 sm:space-y-[24px] flex flex-col items-center">

          {/* Profile Block */}
          <div className="flex flex-col items-center text-center w-full">
            <img src={student.avatar} alt={student.name} className="w-[96px] h-[96px] rounded-full object-cover shadow-[0_8px_16px_rgba(0,0,0,0.1)] mb-4 border-4 border-white z-10 relative" />
            <h2 className="text-[20px] font-semibold text-[#1e293b] mb-1">{student.name}</h2>
            <p className="text-[11px] font-semibold text-[#64748b] mb-3 uppercase tracking-wider">ID: {student.id.substring(0, 8)}</p>
            <span className={`text-[11px] font-semibold px-3 py-1 rounded-[14px] border ${planRisk.includes('Critical') ? 'text-red-700 bg-red-50 border-red-200 animate-pulse' : student.riskLevel === 'high' || planRisk.includes('High') ? 'text-rose-600 bg-rose-50 border-rose-100' : student.riskLevel === 'medium' || planRisk.includes('Medium') ? 'text-amber-600 bg-amber-50 border-amber-100' : 'text-emerald-600 bg-emerald-50 border-emerald-100'}`}>
              {riskText}
            </span>
          </div>

          {/* 4 Stats Grid */}
          <div className="w-full grid grid-cols-2 gap-[10px]">
            <div className="relative overflow-hidden bg-gradient-to-br from-[#9956DE] via-[#8643C8] to-[#7274ED] rounded-2xl p-3 text-white shadow-[0_4px_16px_-4px_rgba(153,86,222,0.4)] border border-white/20">
              <div className="absolute -right-4 -bottom-4 w-16 h-16 bg-white/10 rounded-full blur-md pointer-events-none" />
              <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-1">Avg Score</p>
              <p className="text-xl font-display font-black text-white tabular-nums">{interventionPlan?.avg_score || studentProgressScore || student.avgScore}%</p>
            </div>
            <div className="relative overflow-hidden bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#0369A1] rounded-2xl p-3 text-white shadow-[0_4px_16px_-4px_rgba(2,132,199,0.4)] border border-white/20">
              <div className="absolute -right-4 -bottom-4 w-16 h-16 bg-white/10 rounded-full blur-md pointer-events-none" />
              <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-1">Engagement</p>
              <p className="text-xl font-display font-black text-white">{interventionPlan?.engagement_level || ((studentProgressScore || student.avgScore) > 80 ? 'High' : (studentProgressScore || student.avgScore) > 50 ? 'Medium' : 'Low')}</p>
            </div>
            <div className="relative overflow-hidden bg-gradient-to-br from-[#75D06A] via-[#52B847] to-[#36962C] rounded-2xl p-3 text-white shadow-[0_4px_16px_-4px_rgba(82,184,71,0.4)] border border-white/20">
              <div className="absolute -right-4 -bottom-4 w-16 h-16 bg-white/10 rounded-full blur-md pointer-events-none" />
              <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-1">Last Active</p>
              <p className="text-xs font-bold text-white mt-1 truncate">{interventionPlan?.last_active ? new Date(interventionPlan.last_active).toLocaleDateString() : student.lastActive}</p>
            </div>
            <div className="relative overflow-hidden bg-gradient-to-br from-[#FB7185] via-[#F43F5E] to-[#E11D48] rounded-2xl p-3 text-white shadow-[0_4px_16px_-4px_rgba(244,63,94,0.4)] border border-white/20">
              <div className="absolute -right-4 -bottom-4 w-16 h-16 bg-white/10 rounded-full blur-md pointer-events-none" />
              <p className="text-[10px] font-black uppercase tracking-wider text-white/90 mb-1">Weakest Topic</p>
              <p className="text-xs font-bold text-white mt-1 leading-snug truncate" title={interventionPlan?.weakest_topic || effectiveWeakestTopic}>{normalizeTopicDisplay(interventionPlan?.weakest_topic || effectiveWeakestTopic)}</p>
            </div>
          </div>

          {/* Module Completion */}
          {studentModulesCompleted && studentModulesCompleted.total > 0 && (
            <div className="w-full bg-white/80 rounded-[14px] p-4 border border-white shadow-[0_1px_4px_rgba(0,0,0,0.02)] flex items-center gap-3">
              <BadgeCheck size={18} className={studentModulesCompleted.completed === studentModulesCompleted.total ? 'text-emerald-500' : 'text-slate-400'} />
              <div>
                <p className="text-[11px] font-semibold text-[#64748b] uppercase tracking-wider">Modules Completed</p>
                <p className="text-[16px] font-bold text-[#1e293b] tabular-nums">{studentModulesCompleted.completed}/{studentModulesCompleted.total}</p>
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="w-full flex flex-col gap-[10px]">
            <button
              onClick={async () => {
                setExportModalStep('choose');
                setShowExportModal(true);
              }}
              aria-label="Export materials for student"
              className="w-full flex items-center justify-center gap-2 bg-white hover:bg-[#f8fafc] text-[#475569] border border-[#cbd5e1] hover:border-[#94a3b8] text-[13px] font-semibold rounded-full px-4 py-3 shadow-[0_1px_4px_rgba(0,0,0,0.04)] transition-transform hover:scale-[1.02]"
            >
              <Printer className="w-4 h-4" /> Export Materials
            </button>
          </div>

          {/* Export Materials Portal Modal */}
          {showExportModal && ReactDOM.createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
              onClick={() => setShowExportModal(false)}
            >
              {/* Backdrop */}
              <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

              {/* Modal card */}
              <div
                className="relative bg-white rounded-[24px] shadow-[0_24px_64px_rgba(0,0,0,0.18)] w-full max-w-[460px] z-10 max-h-[calc(100dvh-2rem)] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Purple top bar */}
                <div className="bg-gradient-to-r from-[#a855f7] to-[#9333ea] px-6 pt-5 pb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {exportModalStep === 'bank' && (
                        <button
                          onClick={() => setExportModalStep('choose')}
                          aria-label="Back to material choices"
                          className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors mr-1"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      )}
                      <div className="w-8 h-8 rounded-[8px] bg-white/20 flex items-center justify-center">
                        <Wand2 className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <h2 className="text-[15px] font-bold text-white leading-tight">
                          {exportModalStep === 'choose' ? 'Export Materials' : 'Choose a Quiz'}
                        </h2>
                        <p className="text-[11px] text-white/70 font-medium">
                          {exportModalStep === 'choose'
                            ? `For ${student.name}`
                            : 'Select a quiz from your bank'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowExportModal(false)}
                      aria-label="Close export dialog"
                      className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Body */}
                <div className="p-6">
                  {exportModalStep === 'choose' ? (
                    <>
                      <p className="text-[13px] text-[#64748b] mb-5 font-medium">How would you like to proceed?</p>

                      {/* Option 0 — PDF Report */}
                      <button
                        onClick={async () => {
                          setShowExportModal(false);
                          toast.info('Generating PDF report...');
                          try {
                            const { getExportPDFData } = await import('../services/interventionService');
                            const data = await getExportPDFData(student.id);
                            const { default: jsPDF } = await import('jspdf');
                            const doc = new jsPDF();
                            const pageW = doc.internal.pageSize.getWidth();
                            const margin = 20;
                            const contentW = pageW - margin * 2;
                            let y = 20;

                            const checkPage = (needed: number) => {
                              if (y + needed > 275) { doc.addPage(); y = 20; }
                            };

                            const drawLine = () => {
                              doc.setDrawColor(200, 200, 200);
                              doc.line(margin, y, pageW - margin, y);
                              y += 6;
                            };

                            const writeWrapped = (text: string, indent = 0) => {
                              const lines = doc.splitTextToSize(latexToPlainText(text), contentW - indent);
                              for (const line of lines) {
                                checkPage(5);
                                doc.text(line, margin + indent, y); y += 5;
                              }
                            };

                            const sectionHeader = (title: string) => {
                              checkPage(16);
                              y += 4;
                              doc.setFillColor(99, 102, 241);
                              doc.roundedRect(margin, y - 4, contentW, 10, 2, 2, 'F');
                              doc.setTextColor(255, 255, 255);
                              doc.setFontSize(11);
                              doc.setFont('helvetica', 'bold');
                              doc.text(title, margin + 4, y + 3);
                              doc.setTextColor(0, 0, 0);
                              y += 12;
                            };

                            // ─── Header ───
                            doc.setFillColor(79, 70, 229);
                            doc.rect(0, 0, pageW, 38, 'F');
                            doc.setTextColor(255, 255, 255);
                            doc.setFontSize(20);
                            doc.setFont('helvetica', 'bold');
                            doc.text('MathPulse AI', margin, 16);
                            doc.setFontSize(11);
                            doc.setFont('helvetica', 'normal');
                            doc.text('Student Intervention Report', margin, 24);
                            doc.setFontSize(9);
                            doc.text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, margin, 32);
                            doc.setTextColor(0, 0, 0);
                            y = 48;

                            // ─── Student Profile ───
                            sectionHeader('Student Profile');
                            doc.setFontSize(10);
                            doc.setFont('helvetica', 'normal');
                            const profileRows = [
                              ['Name', data.student_name],
                              ['Grade Level', data.grade_level || 'N/A'],
                              ['Section', data.section || 'N/A'],
                              ['Risk Level', data.risk_level],
                              ['Average Score', `${data.avg_score}%`],
                              ['Engagement', data.engagement_level],
                              ['Weakest Topic', normalizeTopicDisplay(data.weakest_topic || 'N/A')],
                              ['Last Active', data.last_active ? new Date(data.last_active).toLocaleDateString() : 'Unknown'],
                            ];
                            for (const [label, value] of profileRows) {
                              checkPage(6);
                              doc.setFont('helvetica', 'bold');
                              doc.text(`${label}:`, margin + 2, y);
                              doc.setFont('helvetica', 'normal');
                              doc.text(String(value), margin + 45, y);
                              y += 6;
                            }
                            y += 4;

                            // ─── Risk Assessment ───
                            if (data.weak_topics?.length || Object.keys(data.accuracy_by_topic || {}).length) {
                              sectionHeader('Risk Assessment & Topic Analysis');
                              doc.setFontSize(10);
                              if (data.weak_topics?.length) {
                                doc.setFont('helvetica', 'bold');
                                doc.text('Weak Topics:', margin + 2, y); y += 6;
                                doc.setFont('helvetica', 'normal');
                                for (const topic of data.weak_topics) {
                                  checkPage(6);
                                  doc.text(`  •  ${normalizeTopicDisplay(topic)}`, margin + 4, y); y += 5;
                                }
                                y += 3;
                              }
                              const topicEntries = Object.entries(data.accuracy_by_topic || {});
                              if (topicEntries.length > 0) {
                                doc.setFont('helvetica', 'bold');
                                doc.text('Topic Accuracy Breakdown:', margin + 2, y); y += 7;
                                doc.setFontSize(9);
                                doc.setFont('helvetica', 'normal');
                                for (const [topic, accuracy] of topicEntries.sort(([, a], [, b]) => a - b)) {
                                  checkPage(7);
                                  const barW = 60;
                                  const fillW = (accuracy / 100) * barW;
                                  doc.text(topic, margin + 4, y);
                                  doc.setFillColor(226, 232, 240);
                                  doc.roundedRect(margin + 70, y - 3, barW, 4, 1, 1, 'F');
                                  doc.setFillColor(accuracy >= 70 ? 34 : accuracy >= 50 ? 245 : 239, accuracy >= 70 ? 197 : accuracy >= 50 ? 158 : 68, accuracy >= 70 ? 94 : accuracy >= 50 ? 11 : 68);
                                  if (fillW > 0) doc.roundedRect(margin + 70, y - 3, fillW, 4, 1, 1, 'F');
                                  doc.text(`${Math.round(accuracy)}%`, margin + 70 + barW + 3, y);
                                  y += 7;
                                }
                                y += 3;
                              }
                            }

                            // ─── AI Analysis ───
                            sectionHeader('AI Analysis & Insights');
                            doc.setFontSize(10);
                            if (data.learning_strengths) {
                              doc.setFont('helvetica', 'bold');
                              doc.text('Learning Strengths:', margin + 2, y); y += 6;
                              doc.setFont('helvetica', 'normal');
                              writeWrapped(data.learning_strengths, 4);
                              y += 4;
                            }
                            if (data.next_steps_summary) {
                              doc.setFont('helvetica', 'bold');
                              checkPage(8);
                              doc.text('Recommended Next Steps:', margin + 2, y); y += 6;
                              doc.setFont('helvetica', 'normal');
                              writeWrapped(data.next_steps_summary, 4);
                              y += 4;
                            }

                            // ─── Learning Path ───
                            if (data.learning_path?.steps?.length) {
                              sectionHeader('Personalized Learning Path');
                              doc.setFontSize(9);
                              doc.setFont('helvetica', 'italic');
                              doc.text(`Estimated Duration: ${data.learning_path.estimated_duration_days} days | Primary Focus: ${normalizeTopicDisplay(data.learning_path.primary_weak_topic)}`, margin + 2, y);
                              y += 8;
                              doc.setFont('helvetica', 'normal');
                              doc.setFontSize(10);
                              for (const step of data.learning_path.steps) {
                                checkPage(18);
                                // Step number badge
                                doc.setFillColor(99, 102, 241);
                                doc.circle(margin + 6, y, 3, 'F');
                                doc.setTextColor(255, 255, 255);
                                doc.setFontSize(8);
                                doc.text(String(step.step_number), margin + 4.5, y + 1.5);
                                doc.setTextColor(0, 0, 0);
                                doc.setFontSize(10);
                                doc.setFont('helvetica', 'bold');
                                doc.text(latexToPlainText(normalizeTopicDisplay(step.title)), margin + 14, y + 1);
                                doc.setFont('helvetica', 'normal');
                                doc.setFontSize(9);
                                const meta = `${step.type.replace('_', ' ')} • ${step.duration_minutes} min • ${step.difficulty}${step.competency_tag ? ` • ${step.competency_tag}` : ''}`;
                                doc.setTextColor(100, 116, 139);
                                doc.text(meta, margin + 14, y + 6);
                                doc.setTextColor(0, 0, 0);
                                y += 8;
                                if (step.description) {
                                  doc.setFontSize(9);
                                  const descLines = doc.splitTextToSize(latexToPlainText(step.description), contentW - 16);
                                  for (const line of descLines.slice(0, 2)) {
                                    y += 5;
                                    checkPage(5);
                                    doc.text(line, margin + 14, y);
                                  }
                                }
                                y += 10;
                              }
                            }

                            // ─── Teacher Recommendations ───
                            if (data.teacher_recommendations?.length) {
                              sectionHeader('Teacher Recommendations');
                              doc.setFontSize(10);
                              doc.setFont('helvetica', 'normal');
                              for (let i = 0; i < data.teacher_recommendations.length; i++) {
                                checkPage(8);
                                doc.setFont('helvetica', 'bold');
                                doc.text(`${i + 1}.`, margin + 2, y);
                                doc.setFont('helvetica', 'normal');
                                writeWrapped(data.teacher_recommendations[i], 10);
                                y += 3;
                              }
                            }

                            // ─── Footer ───
                            const totalPages = doc.getNumberOfPages();
                            for (let i = 1; i <= totalPages; i++) {
                              doc.setPage(i);
                              doc.setFontSize(8);
                              doc.setTextColor(148, 163, 184);
                              doc.text('Generated by MathPulse AI | Confidential — For Teacher Use Only', margin, 290);
                              doc.text(`Page ${i} of ${totalPages}`, pageW - margin - 20, 290);
                            }

                            doc.save(`intervention-report-${data.student_name.replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`);
                            toast.success('PDF report downloaded!');
                          } catch (err) {
                            console.error('PDF export failed:', err);
                            toast.error('Failed to generate PDF report.');
                          }
                        }}
                        className="w-full flex items-start gap-4 p-4 rounded-[16px] border border-slate-200 hover:border-[#a855f7] hover:shadow-[0_4px_12px_rgba(168,85,247,0.08)] hover:bg-purple-50/30 transition-all group mb-3 text-left"
                      >
                        <div className="w-10 h-10 rounded-[10px] bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0 group-hover:bg-purple-100 transition-colors">
                          <Printer className="w-5 h-5 text-[#a855f7]" />
                        </div>
                        <div>
                          <p className="text-[14px] font-bold text-[#1e293b] mb-0.5">Download PDF Report</p>
                          <p className="text-[12px] text-[#64748b] font-medium">Full intervention report with AI insights and learning path.</p>
                        </div>
                      </button>

                      {/* Option 1 — Quiz Bank */}
                      <button
                        onClick={async () => {
                          setBankLoading(true);
                          setExportModalStep('bank');
                          try {
                            const quizzes = await fetchQuizzesByTeacher(teacherId);
                            setBankQuizzes(quizzes);
                          } catch {
                            setBankQuizzes([]);
                          } finally {
                            setBankLoading(false);
                          }
                        }}
                        className="w-full flex items-start gap-4 p-4 rounded-[16px] border border-slate-200 hover:border-[#a855f7] hover:shadow-[0_4px_12px_rgba(168,85,247,0.08)] hover:bg-purple-50/30 transition-all group mb-3 text-left"
                      >
                        <div className="w-10 h-10 rounded-[10px] bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0 group-hover:bg-purple-100 transition-colors">
                          <Library className="w-5 h-5 text-[#a855f7]" />
                        </div>
                        <div>
                          <p className="text-[14px] font-bold text-[#1e293b] mb-0.5">Choose from existing quizzes</p>
                          <p className="text-[12px] text-[#64748b] font-medium">Pick a quiz already in your Quiz Bank.</p>
                        </div>
                      </button>

                      {/* Option 2 — Create new */}
                      <button
                        onClick={() => {
                          setShowExportModal(false);
                          setDrawerDirty(false);
                          setShowQuizDrawer(true);
                        }}
                        className="w-full flex items-start gap-4 p-4 rounded-[16px] border border-slate-200 hover:border-[#a855f7] hover:shadow-[0_4px_12px_rgba(168,85,247,0.08)] hover:bg-purple-50/30 transition-all group text-left"
                      >
                        <div className="w-10 h-10 rounded-[10px] bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0 group-hover:bg-purple-100 transition-colors">
                          <Sparkles className="w-5 h-5 text-[#a855f7]" />
                        </div>
                        <div>
                          <p className="text-[14px] font-bold text-[#1e293b] mb-0.5">Create a new quiz</p>
                          <p className="text-[12px] text-[#64748b] font-medium">Use AI Quiz Maker. You can return here when done.</p>
                        </div>
                      </button>
                    </>
                  ) : (
                    /* Quiz Bank Step */
                    <div>
                      {bankLoading ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-3">
                          <div className="w-8 h-8 border-2 border-[#a855f7] border-t-transparent rounded-full animate-spin" />
                          <p className="text-[13px] text-[#64748b] font-medium">Loading quizzes...</p>
                        </div>
                      ) : bankQuizzes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
                          <div className="w-12 h-12 rounded-full bg-purple-50 flex items-center justify-center">
                            <Library className="w-6 h-6 text-[#a855f7]" />
                          </div>
                          <p className="text-[14px] font-semibold text-[#1e293b]">No quizzes yet</p>
                          <p className="text-[12px] text-[#64748b]">Create your first quiz using the AI Quiz Maker.</p>
                        </div>
                      ) : (
                        <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                          {bankQuizzes.map((quiz) => (
                            <div
                              key={quiz.id}
                              className="flex items-center justify-between gap-3 p-4 rounded-[14px] border border-slate-200 hover:border-[#a855f7] hover:shadow-[0_2px_8px_rgba(168,85,247,0.08)] transition-all group"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-bold text-[#1e293b] truncate">{quiz.title}</p>
                                <p className="text-[11px] text-[#64748b] font-medium mt-0.5">
                                  <span className="tabular-nums">{quiz.questions?.length ?? 0}</span> questions
                                  {quiz.gradeLevel ? ` · ${quiz.gradeLevel}` : ''}
                                  {quiz.metadata?.topicsCovered?.[0] ? ` · ${quiz.metadata.topicsCovered[0]}` : ''}
                                </p>
                              </div>
                              <button
                                onClick={() => void handleAssignBankQuiz(quiz)}
                                disabled={assigningQuizId !== null}
                                className="shrink-0 px-3 py-1.5 rounded-full bg-[#a855f7] text-white text-[11px] font-bold hover:bg-[#9333ea] transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                {assigningQuizId === quiz.id ? 'Assigning...' : 'Assign'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}

          {/* ─── Quiz Maker Slide-Over Drawer ─── */}
          {showQuizDrawer && ReactDOM.createPortal(
            <>
              {/* Backdrop */}
              <div
                className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm"
                onClick={() => {
                  if (drawerDirty) { setShowDrawerCloseConfirm(true); } else { setShowQuizDrawer(false); }
                }}
              />

              {/* Slide-over panel — 88vw wide, full height */}
              <div
                className="fixed top-0 right-0 z-[9999] h-full w-full max-w-[88vw] xl:max-w-[1080px] bg-white shadow-[-8px_0_40px_rgba(0,0,0,0.15)] flex flex-col"
                style={{ animation: 'slideInFromRight 0.3s cubic-bezier(0.16,1,0.3,1)' }}
              >
                {/* Drawer header */}
                <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100 bg-white shrink-0">
                  <button
                    onClick={() => {
                      if (drawerDirty) { setShowDrawerCloseConfirm(true); } else { setShowQuizDrawer(false); }
                    }}
                    className="flex items-center gap-2 text-[13px] font-semibold text-[#a855f7] hover:text-[#9333ea] transition-colors bg-[#f3e8ff] hover:bg-[#ede9fe] px-4 py-2 rounded-full"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to {student.name}
                  </button>
                  <div className="h-5 w-px bg-slate-200" />
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-[8px] bg-gradient-to-br from-[#a855f7] to-[#9333ea] flex items-center justify-center">
                      <Wand2 className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="text-[14px] font-bold text-[#1e293b]">AI Quiz Maker</span>
                  </div>
                  {drawerDirty && (
                    <span className="ml-auto text-[11px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      Quiz in progress
                    </span>
                  )}
                </div>

                {/* QuizMaker fills the rest */}
                <div className="flex-1 overflow-hidden">
                  <QuizMaker
                    onBack={() => setShowQuizDrawer(false)}
                    drawerMode={true}
                    gradeLevel={student.grade}
                    onQuizGenerating={() => setDrawerDirty(true)}
                    onQuizSaved={(_id) => {
                      setDrawerDirty(false);
                      toast.success('Quiz saved! Close this panel or create another.', {
                        action: { label: 'Close Panel', onClick: () => setShowQuizDrawer(false) },
                      });
                    }}
                  />
                </div>
              </div>

              {/* Close-confirmation dialog */}
              {showDrawerCloseConfirm && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
                  <div className="absolute inset-0 bg-black/60" onClick={() => setShowDrawerCloseConfirm(false)} />
                  <div className="relative bg-white rounded-[20px] shadow-[0_24px_60px_rgba(0,0,0,0.2)] w-full max-w-[380px] p-7 z-10">
                    <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mb-4">
                      <AlertCircle className="w-5 h-5 text-amber-500" />
                    </div>
                    <h3 className="text-[16px] font-bold text-[#1e293b] mb-2">Discard quiz progress?</h3>
                    <p className="text-[13px] text-[#64748b] font-medium mb-6">
                      Your current quiz session will be lost if you close this panel. This cannot be undone.
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setShowDrawerCloseConfirm(false)}
                        className="flex-1 py-2.5 rounded-full border border-slate-200 text-[13px] font-semibold text-[#475569] hover:bg-slate-50 transition-colors"
                      >
                        Keep editing
                      </button>
                      <button
                        onClick={() => { setShowDrawerCloseConfirm(false); setShowQuizDrawer(false); setDrawerDirty(false); }}
                        className="flex-1 py-2.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[13px] font-semibold transition-colors"
                      >
                        Discard &amp; close
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Slide-in keyframe */}
              <style>{`
                @keyframes slideInFromRight {
                  from { transform: translateX(100%); opacity: 0.6; }
                  to   { transform: translateX(0);    opacity: 1; }
                }
              `}</style>
            </>,
            document.body
          )}

          {/* Section Assignment */}
          <div className="w-full bg-white/80 rounded-[18px] p-[20px] shadow-[0_1px_4px_rgba(0,0,0,0.02)] border border-white mt-auto">
            <h3 className="text-[13px] font-semibold text-[#1e293b] mb-4">Section Assignment</h3>
            <div className="space-y-[12px]">
              <div>
                <label className="text-[11px] font-semibold text-[#64748b] uppercase tracking-wider mb-1.5 block ml-1">Grade Level</label>
                <div className="relative">
                  <Input
                    value={gradeDraft}
                    disabled
                    placeholder="Grade"
                    className="appearance-none w-full bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] text-[13px] font-medium rounded-[14px] px-4 py-2.5 outline-none focus:border-[#a855f7] focus:ring-1 focus:ring-[#a855f7] h-auto"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#64748b] uppercase tracking-wider mb-1.5 block ml-1">Section</label>
                <div className="relative">
                  <Input
                    value={sectionDraft}
                    onChange={(e) => setSectionDraft(e.target.value)}
                    placeholder="Section"
                    className="appearance-none w-full bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] text-[13px] font-medium rounded-[14px] px-4 py-2.5 outline-none focus:border-[#a855f7] focus:ring-1 focus:ring-[#a855f7] h-auto"
                  />
                </div>
              </div>
              <button
                onClick={handleSaveSectionAssignment}
                disabled={savingSection || (!gradeDraft.trim() || !sectionDraft.trim())}
                className="w-full bg-white hover:bg-[#f8fafc] disabled:opacity-50 text-[#a855f7] border border-[#f3e8ff] text-[13px] font-semibold rounded-[14px] px-4 py-2.5 transition-colors shadow-[0_1px_4px_rgba(0,0,0,0.02)] mt-2"
              >
                {savingSection ? 'Updating...' : 'Update Assignment'}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Step Guide Modal */}
      {selectedStep && (
        <InterventionStepGuide
          step={selectedStep}
          studentId={assignedUid}
          studentName={student.name}
          teacherId={teacherId}
          totalSteps={interventionPlan?.learning_path?.steps?.length || 3}
          onClose={() => setSelectedStep(null)}
          onStepCompleted={() => {
            setSelectedStep(null);
            // Refresh intervention plan
            getInterventionPlan(student.id).then(setInterventionPlan).catch(() => { });
          }}
        />
      )}
    </motion.div>
  );

};

// Import View
const ImportView: React.FC<{
  onEditRecords: () => void;
  classSectionId?: string;
  className?: string;
  classMetadata?: ClassSectionMetadata;
  onImportedClassRecords?: (payload: {
    students: UploadResponse['students'];
    classSectionId: string;
    className: string;
    classMetadata?: ClassSectionMetadata;
  }) => void;
  onDataChanged?: () => void;
}> = ({ onEditRecords, classSectionId, className, classMetadata, onImportedClassRecords, onDataChanged }) => {
  const [shsExcelResult, setShsExcelResult] = useState<ParseWorkbookResult | null>(null);
  const [dragOver1, setDragOver1] = useState(false);
  const [dragOver2, setDragOver2] = useState(false);
  const [uploadingClassRecords, setUploadingClassRecords] = useState(false);
  const [uploadingCourseMaterials, setUploadingCourseMaterials] = useState(false);
  const [uploadResult, setUploadResult] = useState<string>('');
  const [uploadInterpretation, setUploadInterpretation] = useState<{
    datasetIntent?: 'synthetic_student_records' | 'general_analytics' | 'eval_only';
    summary?: {
      scoringColumns: number;
      displayColumns: number;
      storageOnlyColumns: number;
      lowConfidenceColumns: number;
      domainMismatchWarnings: number;
    };
    columns: Array<{
      columnName: string;
      mappedField?: string;
      usagePolicy: 'scoring' | 'display' | 'storage_only';
      confidenceBand: 'high' | 'medium' | 'low';
      domainSignals?: string[];
    }>;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const materialInputRef = useRef<HTMLInputElement>(null);

  const normalizeLearnerKey = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');

  const toFiniteNumber = (value: number | string | null | undefined): number | null => {
    if (isNum(value) && Number.isFinite(value)) {
      return value;
    }
    const parsed = Number(String(value ?? '').replace(/[^0-9.-]+/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  };

  const clampPercent = (value: number, fallback: number): number => {
    const finiteValue = Number.isFinite(value) ? value : fallback;
    return Math.max(0, Math.min(100, finiteValue));
  };

  const toCsvCell = (value: string | number): string => {
    const text = String(value ?? '');
    if (/[",\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const buildNormalizedWorkbookCsv = (workbookResult: ParseWorkbookResult, sourceFileName: string): File | null => {
    const scoreByLearner = new Map<string, number[]>();
    const scoreFields = ['quarterlyGrade', 'finalGrades', 'firstSemester', 'firstQuarter', 'secondQuarter', 'initialGrade'] as const;

    workbookResult.mapping.gradeEntities.forEach((gradeRow) => {
      const learnerKey = normalizeLearnerKey(gradeRow.fullName || '');
      if (!learnerKey) return;

      const values = scoreFields
        .map((field) => toFiniteNumber(gradeRow[field]))
        .filter((value): value is number => value !== null);

      if (values.length === 0) return;
      const existing = scoreByLearner.get(learnerKey) || [];
      scoreByLearner.set(learnerKey, existing.concat(values));
    });

    const students = workbookResult.mapping.studentEntities || [];
    if (students.length === 0) {
      return null;
    }

    const fallbackTerm = (workbookResult.imported.schoolContext.semester || workbookResult.imported.schoolContext.schoolYear || 'First Semester').trim();
    const fallbackAssessment = (workbookResult.imported.schoolContext.subjectName || 'Class Record Import').trim();
    const classToken = (classSectionId || className || 'import').replace(/[^a-zA-Z0-9]+/g, '').toUpperCase().slice(0, 12) || 'IMPORT';

    const header = ['name', 'lrn', 'email', 'engagementScore', 'avgQuizScore', 'attendance', 'assignmentCompletion', 'term', 'assessmentName'];
    const rows = [header.join(',')];

    students.forEach((student, index) => {
      const learnerKey = normalizeLearnerKey(student.fullName || '');
      const learnerScores = scoreByLearner.get(learnerKey) || [];
      const avgScore = learnerScores.length > 0
        ? learnerScores.reduce((sum, value) => sum + value, 0) / learnerScores.length
        : 75;

      const avgQuizScore = clampPercent(avgScore, 75);
      const attendance = clampPercent(avgQuizScore + 5, 85);
      const engagementScore = clampPercent((avgQuizScore * 0.7) + (attendance * 0.3), 80);
      const assignmentCompletion = clampPercent((attendance * 0.6) + (avgQuizScore * 0.4), 82);

      const learnerNoSeed = student.learnerNo || (index + 1);
      const lrn = `IMP-${classToken}-${String(learnerNoSeed).padStart(4, '0')}`;
      const name = student.fullName || `Learner ${index + 1}`;

      rows.push([
        toCsvCell(name),
        toCsvCell(lrn),
        toCsvCell(''),
        toCsvCell(Number(engagementScore.toFixed(1))),
        toCsvCell(Number(avgQuizScore.toFixed(1))),
        toCsvCell(Number(attendance.toFixed(1))),
        toCsvCell(Number(assignmentCompletion.toFixed(1))),
        toCsvCell(fallbackTerm),
        toCsvCell(fallbackAssessment),
      ].join(','));
    });

    if (rows.length <= 1) {
      return null;
    }

    const normalizedName = sourceFileName.replace(/\.(xlsx|xls)$/i, '');
    return new File([rows.join('\n')], `${normalizedName}-normalized.csv`, { type: 'text/csv' });
  };

  const handleFileUpload = async (file: File) => {
    setUploadingClassRecords(true);
    setUploadResult('');
    setUploadInterpretation(null);

    let uploadFile = file;

    if (/\.(xlsx|xls)$/i.test(file.name)) {
      try {
        const workbookResult = await parseShsWorkbook(file, {
          confidenceThreshold: DETECTION_CONFIDENCE_THRESHOLD,
        });
        setShsExcelResult(workbookResult);

        const normalizedFile = buildNormalizedWorkbookCsv(workbookResult, file.name);
        if (normalizedFile) {
          uploadFile = normalizedFile;
        }
      } catch {
        setShsExcelResult(null);
      }
    } else {
      setShsExcelResult(null);
    }

    try {
      const result = await apiService.uploadClassRecords(uploadFile, {
        classSectionId,
        className,
        datasetIntent: 'synthetic_student_records',
      });
      const uploadedStudentsCount = result.students.length;
      const uploadWarnings = result.warnings && result.warnings.length > 0
        ? result.warnings.slice(0, 3).join(' ')
        : '';
      const dashboardSyncText = result.dashboardSync
        ? ` Dashboard sync: ${result.dashboardSync.synced ? 'ok' : 'pending'} (created ${result.dashboardSync.createdStudents}, updated ${result.dashboardSync.updatedStudents}).`
        : '';

      const resolvedImportContext = resolveUploadedClassContext(result, classSectionId, className, classMetadata);

      if (uploadedStudentsCount > 0) {
        onImportedClassRecords?.({
          students: result.students,
          classSectionId: resolvedImportContext.classSectionId,
          className: resolvedImportContext.className,
          classMetadata: resolvedImportContext.classMetadata,
        });
      }

      if (result.success) {
        toast.success(`Successfully imported ${uploadedStudentsCount} student records. Next step: upload course materials for AI lesson-plan grounding.`);
        const riskRefreshText = result.riskRefresh?.queued
          ? ` Risk refresh queued for ${result.riskRefresh.studentsQueued} students (job ${result.riskRefresh.refreshId || 'n/a'}).`
          : ` Risk refresh not queued${result.riskRefresh?.reason ? `: ${result.riskRefresh.reason}` : ''}.`;
        const interpretation = result.interpretationSummary;
        const interpretationText = interpretation
          ? ` Interpreted columns - scoring: ${interpretation.scoringColumns}, display: ${interpretation.displayColumns}, storage-only: ${interpretation.storageOnlyColumns}, low-confidence: ${interpretation.lowConfidenceColumns}.`
          : '';
        const warningText = uploadWarnings
          ? ` Warnings: ${uploadWarnings}`
          : '';
        setUploadResult(
          `Imported ${uploadedStudentsCount} students. Next step: upload course materials to give AI lesson generation topic context.${riskRefreshText}${dashboardSyncText}${interpretationText}${warningText} Column mapping: ${JSON.stringify(result.columnMapping)}`,
        );
        setUploadInterpretation({
          datasetIntent: result.datasetIntent,
          summary: result.interpretationSummary,
          columns: result.columnInterpretations?.map((item) => ({
            columnName: item.columnName,
            mappedField: item.mappedField,
            usagePolicy: item.usagePolicy,
            confidenceBand: item.confidenceBand,
            domainSignals: item.domainSignals,
          })) || [],
        });
        onDataChanged?.();
      } else {
        const fileWarnings = (result.files || [])
          .flatMap((entry) => entry.warnings || [])
          .slice(0, 3)
          .join(' ');
        const message = fileWarnings || uploadWarnings || 'Import completed but no usable student rows were detected. Check required columns and retry.';
        setUploadResult(message);
        toast.error(message);
      }
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : 'Upload failed';
      const normalizedMessage = message.toLowerCase();
      if (
        err instanceof ApiError
        && normalizedMessage.includes('missing required educational columns after mapping')
        && normalizedMessage.includes('assignmentcompletion')
      ) {
        message = 'Your file matches the minimal import schema, but the connected backend is running an older validator that still requires assignmentCompletion. Update/redeploy the backend or point VITE_API_URL to this updated backend.';
      }

      toast.error(message);
      setUploadResult(message);
      setUploadInterpretation(null);
    } finally {
      setUploadingClassRecords(false);
    }
  };

  const handleCourseMaterialUpload = async (file: File) => {
    setUploadingCourseMaterials(true);
    setUploadResult('');
    try {
      const result = await apiService.uploadCourseMaterials(file, {
        classSectionId,
        className,
      });

      if (result.success) {
        const topicCount = result.topics?.length ?? 0;
        toast.success(`Course material imported (${topicCount} topics extracted). Lesson generation now has material context.`);
        setUploadResult(
          `Imported course material ${result.fileName} with ${topicCount} topics and ${result.sections.length} section(s). Lesson generation is now ready with material context.`,
        );
        onDataChanged?.();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Course material upload failed');
      setUploadResult('Course material upload failed. Please check the file format and try again.');
    } finally {
      setUploadingCourseMaterials(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver1(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  };

  const handleCourseMaterialDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver2(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      void handleCourseMaterialUpload(file);
    }
  };

  const handleCourseMaterialSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleCourseMaterialUpload(file);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="p-3.5 sm:p-6 pb-28 sm:pb-32 lg:pb-12"
    >
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="mb-2">
          <h2 className="text-xl font-display font-semibold text-foreground text-balance">Import Data</h2>
          <p className="text-muted-foreground">Class records drive analytics and at-risk signals. Course materials provide topic grounding for AI lesson plans.</p>
          <div className="mt-2 flex flex-wrap gap-2 items-center text-xs text-muted-foreground">
            <span className="px-2 py-1 rounded-md bg-muted border border-border">Class scope: {className || classSectionId || 'All classes'}</span>
            {[classMetadata?.gradeLevel, classMetadata?.classification, classMetadata?.strand]
              .filter(Boolean)
              .map((badge) => (
                <span key={`import-meta-${badge}`} className="px-2 py-1 rounded-md bg-[#a855f7]/12 border border-[#a855f7]/30 text-[#a855f7] font-medium">
                  {badge}
                </span>
              ))}
          </div>
        </div>

        {/* Upload Zones */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Class Records */}
          <div
            className={`bg-card border-4 border-dashed rounded-3xl p-6 transition-all ${dragOver1 ? 'border-[#a855f7] bg-[#a855f7]/12' : 'border-border'
              }`}
          >
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver1(true); }}
              onDragLeave={() => setDragOver1(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-2xl border-2 border-dashed border-border p-8 text-center transition-all cursor-pointer hover:border-[#a855f7]/60 hover:bg-[#a855f7]/8"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.pdf"
                onChange={handleFileSelect}
                className="hidden"
              />
              <div className="w-20 h-20 bg-[#a855f7]/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                {uploadingClassRecords ? (
                  <Skeleton className="h-10 w-10 rounded-2xl bg-[#a855f7]/32" />
                ) : (
                  <FileSpreadsheet size={40} className="text-[#a855f7]" />
                )}
              </div>
              <h3 className="text-xl font-display font-semibold text-foreground mb-2">Class Records</h3>
              <p className="text-muted-foreground mb-4">
                {uploadingClassRecords ? (
                  <span className="inline-flex flex-col items-center gap-2">
                    <Skeleton className="h-4 w-44 bg-[#a855f7]/32" />
                    <Skeleton className="h-4 w-36 bg-[#a855f7]/20" />
                  </span>
                ) : 'Upload student grades, attendance, and quiz scores'}
              </p>
              <p className="text-xs text-muted-foreground mb-4 flex items-center justify-center gap-2">
                <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.csv</span>
                <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.xlsx</span>
                <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.xls</span>
                <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.pdf</span>
              </p>
              <Button className="bg-card border-2 border-border text-muted-foreground hover:border-[#a855f7] hover:text-[#a855f7] font-semibold px-6 py-3 rounded-xl w-full transition-colors">
                Click or drag & drop
              </Button>
            </div>
          </div>

          {/* Course Materials */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver2(true); }}
            onDragLeave={() => setDragOver2(false)}
            onDrop={handleCourseMaterialDrop}
            onClick={() => materialInputRef.current?.click()}
            className={`bg-card border-4 border-dashed rounded-3xl p-12 text-center transition-all cursor-pointer hover:border-[#F08386]/60 hover:bg-[#F08386]/12 ${dragOver2 ? 'border-[#F08386] bg-[#F08386]/12 scale-105' : 'border-border'
              }`}
          >
            <input
              ref={materialInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleCourseMaterialSelect}
              className="hidden"
            />
            <div className="w-20 h-20 bg-[#F08386]/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
              {uploadingCourseMaterials ? (
                <Skeleton className="h-10 w-10 rounded-2xl bg-rose-200" />
              ) : (
                <FileText size={40} className="text-[#F08386]" />
              )}
            </div>
            <h3 className="text-xl font-display font-semibold text-foreground mb-2">Course Materials</h3>
            <p className="text-muted-foreground mb-4">
              {uploadingCourseMaterials ? (
                <span className="inline-flex flex-col items-center gap-2">
                  <Skeleton className="h-4 w-48 bg-rose-200" />
                  <Skeleton className="h-4 w-40 bg-[#F08386]/20" />
                </span>
              ) : 'Upload syllabus, lesson plans, and curriculum documents'}
            </p>
            <p className="text-xs text-slate-500 mb-4 flex items-center justify-center gap-2">
              <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.pdf</span>
              <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.docx</span>
              <span className="bg-muted px-2 py-1 rounded text-muted-foreground font-medium">.txt</span>
            </p>
            <Button className="bg-card border-2 border-border text-muted-foreground hover:border-[#F08386] hover:text-[#F08386] font-semibold px-6 py-3 rounded-xl w-full transition-colors">
              Click or drag & drop
            </Button>
          </div>

        </div>

        {shsExcelResult && (
          <div className="bg-card border border-border rounded-2xl p-4">
            <h3 className="text-base font-display font-semibold text-foreground mb-2">Workbook Preview Summary</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="bg-muted rounded-lg p-3">
                <p className="text-xs text-muted-foreground">School</p>
                <p className="font-semibold text-foreground">{shsExcelResult.imported.schoolContext.schoolName || 'N/A'}</p>
              </div>
              <div className="bg-muted rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Subject</p>
                <p className="font-semibold text-foreground">{shsExcelResult.imported.schoolContext.subjectName || 'N/A'}</p>
              </div>
              <div className="bg-muted rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Learners</p>
                <p className="font-semibold text-foreground">{shsExcelResult.imported.learners.length}</p>
              </div>
              <div className="bg-muted rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Confidence</p>
                <p className="font-semibold text-foreground">{shsExcelResult.imported.validation.confidence.toFixed(2)}</p>
              </div>
            </div>
          </div>
        )}

        {/* Info Box */}
        <div className="bg-[#a855f7]/12 border border-[#a855f7]/30 rounded-2xl p-6">
          <h3 className="text-lg font-display font-semibold text-[#7e22ce] mb-3">How AI Uses Your Data</h3>
          <div className="space-y-2 text-[#6b21a8]/80 text-sm">
            <p className="flex items-start gap-2">
              <span className="text-[#a855f7] font-semibold">&bull;</span>
              <span><strong className="text-[#7e22ce]">Smart Format Detection:</strong> AI understands various spreadsheet formats and column names</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#a855f7] font-semibold">&bull;</span>
              <span>Analyzes historical performance patterns to predict at-risk students</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#a855f7] font-semibold">&bull;</span>
              <span>Maps curriculum topics to student knowledge gaps</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#a855f7] font-semibold">&bull;</span>
              <span>Generates personalized remedial learning paths</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-[#a855f7] font-semibold">&bull;</span>
              <span>All data is processed securely and never shared</span>
            </p>
          </div>
        </div>

        {/* Upload Results */}
        {uploadResult && (
          <div className="bg-[#75D06A]/14 border border-[#75D06A]/35 rounded-2xl p-4 text-sm text-[#3E8538]">
            {uploadResult}
          </div>
        )}

        {uploadInterpretation && (
          <div className="bg-card rounded-2xl p-6 shadow-sm border border-border">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-display font-semibold text-foreground">Import Interpretation</h3>
              <span className="text-xs px-2 py-1 rounded bg-muted text-[#334155]">
                Intent: {uploadInterpretation.datasetIntent || 'synthetic_student_records'}
              </span>
            </div>

            {uploadInterpretation.summary && (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4">
                <div className="bg-[#f8fbff] border border-border rounded-xl p-3">
                  <p className="text-xs text-muted-foreground">Scoring</p>
                  <p className="text-lg font-semibold text-foreground">{uploadInterpretation.summary.scoringColumns}</p>
                </div>
                <div className="bg-[#f8fbff] border border-border rounded-xl p-3">
                  <p className="text-xs text-muted-foreground">Display</p>
                  <p className="text-lg font-semibold text-foreground">{uploadInterpretation.summary.displayColumns}</p>
                </div>
                <div className="bg-[#FFB356]/16 border border-[#FFB356]/38 rounded-xl p-3">
                  <p className="text-xs text-[#CC8A37]">Storage-only</p>
                  <p className="text-lg font-semibold text-[#A56D29]">{uploadInterpretation.summary.storageOnlyColumns}</p>
                </div>
                <div className="bg-[#F08386]/12 border border-[#F08386]/30 rounded-xl p-3">
                  <p className="text-xs text-[#C65E63]">Low confidence</p>
                  <p className="text-lg font-semibold text-[#A74B50]">{uploadInterpretation.summary.lowConfidenceColumns}</p>
                </div>
                <div className="bg-[#f8fbff] border border-border rounded-xl p-3">
                  <p className="text-xs text-muted-foreground">Domain warnings</p>
                  <p className="text-lg font-semibold text-foreground">{uploadInterpretation.summary.domainMismatchWarnings}</p>
                </div>
              </div>
            )}

            {uploadInterpretation.columns.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-auto pr-1">
                {uploadInterpretation.columns.slice(0, 40).map((column) => (
                  <div key={column.columnName} className="bg-[#f8fafc] border border-border rounded-lg px-3 py-2">
                    <p className="text-sm font-semibold text-foreground">{column.columnName}</p>
                    <p className="text-xs text-muted-foreground">
                      mapped: {column.mappedField || 'none'}
                      {' \u2022 '}usage: {column.usagePolicy}
                      {' \u2022 '}confidence: {column.confidenceBand}
                    </p>
                    {column.domainSignals && column.domainSignals.length > 0 && (
                      <p className="text-xs text-[#CC8A37] mt-1">domain signals: {column.domainSignals.join(', ')}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No per-column interpretation data was returned for this upload.</p>
            )}
          </div>
        )}

        {/* Manage Imported Data */}
        <div className="bg-card rounded-2xl p-6 shadow-sm border border-border">
          <h3 className="text-lg font-display font-semibold text-foreground mb-4">Manage Imported Data</h3>
          <button
            onClick={onEditRecords}
            className="w-full bg-[#00a86b] hover:bg-[#008f5d] text-white rounded-xl p-5 flex items-center justify-between transition-all shadow-sm hover:shadow-md group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-card/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
                <Edit3 size={24} className="text-white" />
              </div>
              <div className="text-left">
                <h4 className="font-semibold text-lg">Edit Class Records</h4>
                <p className="text-white/90 text-sm">Review and correct AI-analyzed student data</p>
              </div>
            </div>
            <ChevronRight size={24} className="text-white/80 group-hover:text-[#a855f7] group-hover:translate-x-1 transition-all" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

// Edit Records View
const EditRecordsView: React.FC<{
  students: StudentView[];
  teacherId: string;
  teacherName: string;
  onBack: () => void;
}> = ({ students: initialStudents, teacherId, teacherName, onBack }) => {
  const [students, setStudents] = useState(initialStudents);
  const [saving, setSaving] = useState(false);

  const getSectionDraftKey = useCallback((student: StudentView) => buildStudentViewKey(student), []);

  const [sectionDrafts, setSectionDrafts] = useState<Record<string, { grade: string; section: string }>>(() =>
    Object.fromEntries(
      initialStudents.map((student) => [getSectionDraftKey(student), { grade: student.grade || 'Grade 11', section: student.section || 'Section A' }])
    )
  );

  useEffect(() => {
    setStudents(initialStudents);
    setSectionDrafts(
      Object.fromEntries(
        initialStudents.map((student) => [getSectionDraftKey(student), { grade: student.grade || 'Grade 11', section: student.section || 'Section A' }])
      )
    );
  }, [getSectionDraftKey, initialStudents]);

  // Pagination for Edit Records Table
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

  const totalPages = Math.max(1, Math.ceil(students.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  const paginatedStudents = useMemo(() => {
    const startIndex = (validCurrentPage - 1) * pageSize;
    return students.slice(startIndex, startIndex + pageSize);
  }, [students, validCurrentPage, pageSize]);

  const visibleRangeStart = students.length === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1;
  const visibleRangeEnd = Math.min(validCurrentPage * pageSize, students.length);

  const handleSave = async () => {
    setSaving(true);
    try {
      // Update risk levels for all students via AI
      for (const student of students) {
        const draft = sectionDrafts[getSectionDraftKey(student)];
        const updatedGrade = draft?.grade || student.grade;
        const updatedSection = draft?.section || student.section;

        if (teacherId && (updatedGrade !== student.grade || updatedSection !== student.section)) {
          await assignStudentToClassSection(
            student.id,
            updatedGrade,
            updatedSection,
            teacherId,
            new Date().getFullYear().toString(),
            teacherName
          );
          await updateManagedStudentSectionAssignment(student.id, updatedGrade, updatedSection);
        }

        try {
          const prediction = await apiService.predictRisk({
            engagementScore: student.engagementScore,
            avgQuizScore: student.avgScore,
            attendance: student.attendance,
            assignmentCompletion: student.assignmentCompletion,
          });
          await updateStudentRisk(student.id, prediction.riskLevel, prediction.confidence);
        } catch {
          // Continue with other students if one fails
        }
      }

      setStudents((prev) =>
        prev.map((student) => {
          const draft = sectionDrafts[getSectionDraftKey(student)];
          if (!draft) return student;
          const classMetadata = resolveClassMetadata({
            metadata: student.classMetadata,
            classSectionId: student.classSectionId,
            className: [draft.grade, draft.section].filter(Boolean).join(' - '),
            grade: draft.grade,
            section: draft.section,
          });
          return {
            ...student,
            grade: draft.grade,
            section: draft.section,
            className: classMetadata.className || [draft.grade, draft.section].filter(Boolean).join(' - '),
            classSectionId: classMetadata.classSectionId || student.classSectionId,
            classMetadata,
          };
        })
      );

      toast.success('Records saved and risk levels updated');
      onBack();
    } catch (err) {
      toast.error('Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="p-6 h-full flex flex-col"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            aria-label="Back to class records"
            className="p-2 hover:bg-muted rounded-lg transition-colors text-muted-foreground"
          >
            <ChevronLeft size={24} />
          </button>
          <div>
            <h1 className="text-2xl font-display font-semibold text-foreground text-balance">Edit Class Records</h1>
            <p className="text-muted-foreground">Review and modify student data manually</p>
          </div>
        </div>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onBack} className="border-border">
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving} className="bg-[#75D06A] hover:bg-[#5AB84E] text-white gap-2">
            {saving ? <Skeleton className="h-5 w-5 rounded-full bg-white/35" /> : <Save size={18} />}
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-background flex items-center justify-between">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Info size={18} />
            <span className="text-sm">Click on any field to edit</span>
          </div>
          <div className="text-sm text-muted-foreground">
            Showing <span className="tabular-nums font-bold text-foreground">{students.length === 0 ? 0 : `${visibleRangeStart}–${visibleRangeEnd} of ${students.length}`}</span> records
          </div>
        </div>

        <div className="overflow-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-background sticky top-0 z-10">
              <tr>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Student Name</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">LRN</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Grade</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Section</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Avg Score</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Risk Level</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background">Weakest Topic</th>
                <th className="p-4 font-semibold text-muted-foreground border-b border-border bg-background sticky right-0 z-20 border-l shadow-[-2px_0_4px_rgba(0,0,0,0.02)]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedStudents.map((student) => {
                const rowDraftKey = getSectionDraftKey(student);

                return (
                  <tr key={rowDraftKey} className="border-b border-border hover:bg-[#a855f7]/12 group transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <img src={student.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                        <span className="font-medium text-foreground">{student.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground font-mono text-sm tabular-nums">{student.lrn || 'Not set'}</td>
                    <td className="p-4 min-w-[140px]">
                      <Input
                        id={`edit-record-grade-${rowDraftKey}`}
                        name={`edit-record-grade-${rowDraftKey}`}
                        aria-label={`Edit grade for ${student.name}`}
                        value={sectionDrafts[rowDraftKey]?.grade || student.grade}
                        onChange={(e) =>
                          setSectionDrafts((prev) => ({
                            ...prev,
                            [rowDraftKey]: { ...prev[rowDraftKey], grade: e.target.value },
                          }))
                        }
                        className="h-9 text-sm"
                      />
                    </td>
                    <td className="p-4 min-w-[140px]">
                      <Input
                        id={`edit-record-section-${rowDraftKey}`}
                        name={`edit-record-section-${rowDraftKey}`}
                        aria-label={`Edit section for ${student.name}`}
                        value={sectionDrafts[rowDraftKey]?.section || student.section}
                        onChange={(e) =>
                          setSectionDrafts((prev) => ({
                            ...prev,
                            [rowDraftKey]: { ...prev[rowDraftKey], section: e.target.value },
                          }))
                        }
                        className="h-9 text-sm"
                      />
                    </td>
                    <td className="p-4">
                      <span className={`font-semibold tabular-nums ${student.avgScore < 60 ? 'text-[#FF8B8B]' :
                        student.avgScore < 80 ? 'text-[#F08386]' : 'text-green-600'
                        }`}>{student.avgScore}%</span>
                    </td>
                    <td className="p-4">
                      <RiskBadge status={student.riskStatus} wri={student.wri} size="sm" />
                    </td>
                    <td className="p-4 text-muted-foreground">{student.weakestTopic}</td>
                    <td className="p-4 sticky right-0 z-10 bg-background group-hover:bg-[#a855f7]/12 border-l border-border/50 shadow-[-2px_0_4px_rgba(0,0,0,0.02)] transition-colors">
                      <button
                        type="button"
                        aria-label={`Edit record for ${student.name}`}
                        className="p-2 hover:bg-muted rounded-lg text-slate-500 hover:text-[#a855f7] transition-colors cursor-pointer"
                      >
                        <Edit3 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {students.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-6 py-3 bg-card border-t border-border shadow-[0_-4px_16px_rgba(0,0,0,0.03)] shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-violet-600 animate-pulse"></span>
              <span>
                Showing <strong className="text-foreground">{visibleRangeStart}–{visibleRangeEnd}</strong> of <strong className="text-foreground">{students.length}</strong> records
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="hidden sm:inline">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-background border border-border text-foreground text-xs font-semibold rounded-lg px-2 py-1 outline-none focus:border-violet-500 cursor-pointer shadow-2xs"
                >
                  {PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt} / page</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={validCurrentPage <= 1}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-background text-foreground hover:bg-muted border border-border shadow-2xs disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
                  aria-label="Previous Page"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="px-3 py-1 text-xs font-bold text-foreground">
                  Page {validCurrentPage} of {totalPages}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={validCurrentPage >= totalPages}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-background text-foreground hover:bg-muted border border-border shadow-2xs disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
                  aria-label="Next Page"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

// Dashboard Right Sidebar Component
const DashboardRightSidebar: React.FC<{
  onViewCalendar?: () => void;
  onOpenProfile?: () => void;
  onClose?: () => void;
  userProfile?: any;
  teacherName: string;
  liveActivity?: { id: string; student: string; action: string; topic: string; time: string; type: string }[];
  isMobile?: boolean;
}> = ({ onViewCalendar, onOpenProfile, onClose, userProfile, teacherName, liveActivity = [], isMobile = false }) => {
  const { currentUser } = useAuth();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState<'pulse' | 'reminders'>('pulse');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendarCollapsed, setCalendarCollapsed] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsubscribe = subscribeToUserCalendarEvents(
      currentUser.uid,
      { limitCount: 100 },
      (items) => setEvents(items),
      () => { }
    );
    return () => unsubscribe();
  }, [currentUser?.uid]);

  const getDaysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date: Date) => (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7;

  const monthLabel = () => currentDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const goToPrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
  const goToNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));

  const getDaysArray = () => {
    const daysInMonth = getDaysInMonth(currentDate);
    const firstDay = getFirstDayOfMonth(currentDate);
    const days: (number | null)[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      days.unshift(null);
    }

    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }

    return days;
  };

  const isToday = (day: number | null) => {
    if (!day) return false;
    const today = new Date();
    return day === today.getDate() &&
      currentDate.getMonth() === today.getMonth() &&
      currentDate.getFullYear() === today.getFullYear();
  };

  const days = getDaysArray();
  const dayLabels = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

  const hasEvent = (day: number | null) => {
    if (!day) return false;
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return events.some(ev => {
      const evDate = new Date(ev.startTime);
      const evDateStr = `${evDate.getFullYear()}-${String(evDate.getMonth() + 1).padStart(2, '0')}-${String(evDate.getDate()).padStart(2, '0')}`;
      return evDateStr === dateStr;
    });
  };

  const getEventTooltip = (day: number | null) => {
    if (!day) return undefined;
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayEvents = events.filter(ev => {
      const evDate = new Date(ev.startTime);
      const evDateStr = `${evDate.getFullYear()}-${String(evDate.getMonth() + 1).padStart(2, '0')}-${String(evDate.getDate()).padStart(2, '0')}`;
      return evDateStr === dateStr;
    });
    if (dayEvents.length === 0) return undefined;
    return dayEvents.map(ev => `• ${ev.title}`).join('\n');
  };

  return (
    <aside className="w-full lg:w-[280px] bg-white border-l border-[#e2e8f0] flex flex-col flex-shrink-0 overflow-y-auto h-full">
      {/* Mobile Drawer Header Bar */}
      {onClose && (
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#f1f5f9] bg-slate-50/70 shrink-0">
          <span className="text-xs font-bold text-[#1e293b]">Activity & Calendar</span>
          <button
            onClick={onClose}
            className="relative p-1 rounded-full pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors active:scale-95"
            aria-label="Close drawer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Profile Section */}
      <div className="p-[20px_16px_10px] border-b border-[#f1f5f9] flex flex-col items-center gap-[5px] shrink-0">
        <div className="w-[48px] h-[48px] rounded-full bg-[#f3e8ff] flex items-center justify-center text-[22px] text-[#a855f7] shadow-[0_0_0_3px_#d8b4fe] flex-shrink-0">
          <UserAvatar src={userProfile?.photo} name={teacherName} className="w-full h-full rounded-full" />
        </div>
        <div className="text-[13.5px] font-semibold text-[#1e293b] mt-1">{teacherName}</div>
        <div className="text-[11px] text-[#94a3b8]">Teacher</div>
        <button onClick={onOpenProfile} className="relative mt-[4px] py-[6px] px-[22px] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 bg-[#a855f7] hover:bg-[#9333ea] text-white rounded-full text-[11.5px] font-medium transition-colors">
          Profile
        </button>
      </div>

      {/* Calendar Section */}
      <div className="border-b border-[#f1f5f9]">
        {/* Calendar header row with minimize toggle */}
        <div className="p-[10px_16px_8px] flex items-center justify-between">
          <div className="flex items-center gap-2 pointer-coarse:gap-3">
            <button
              onClick={(e) => { e.stopPropagation(); goToPrevMonth(); }}
              aria-label="Previous month"
              className="relative w-6 h-6 flex items-center justify-center pointer-coarse:after:absolute pointer-coarse:after:-inset-3 bg-white border border-[#e2e8f0] rounded-[7px] text-[#64748b] hover:bg-[#f8fafc] cursor-pointer text-[14px] z-10"
            >
              <ChevronLeft size={14} />
            </button>
            <span
              className="text-[12px] font-semibold text-[#1e293b] hover:text-[#a855f7] transition-colors cursor-pointer"
              onClick={onViewCalendar}
            >
              {monthLabel()}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); goToNextMonth(); }}
              aria-label="Next month"
              className="relative w-6 h-6 flex items-center justify-center pointer-coarse:after:absolute pointer-coarse:after:-inset-3 bg-white border border-[#e2e8f0] rounded-[7px] text-[#64748b] hover:bg-[#f8fafc] cursor-pointer text-[14px] z-10"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          {/* Minimize / expand toggle */}
          <button
            onClick={() => setCalendarCollapsed(c => !c)}
            className="relative w-6 h-6 flex items-center justify-center pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 rounded-[7px] text-[#94a3b8] hover:bg-[#f1f5f9] hover:text-[#64748b] transition-colors"
            title={calendarCollapsed ? 'Show calendar' : 'Hide calendar'}
            aria-label={calendarCollapsed ? 'Expand calendar' : 'Collapse calendar'}
          >
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${calendarCollapsed ? '' : 'rotate-180'}`}
            />
          </button>
        </div>

        {/* Collapsible calendar grid */}
        <AnimatePresence initial={false}>
          {!calendarCollapsed && (
            <motion.div
              key="cal-grid"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeInOut' }}
              className="overflow-hidden"
            >
              <div
                className="px-[16px] pb-[10px] cursor-pointer hover:bg-slate-50 transition-colors group/cal"
                onClick={onViewCalendar}
              >
                <div className="grid grid-cols-7 gap-[2px] text-center mb-1">
                  {dayLabels.map((label) => (
                    <div key={label} className="text-[10px] font-semibold text-[#94a3b8] p-[2px_0_4px]">
                      {label}
                    </div>
                  ))}
                  {days.map((day, idx) => (
                    <div
                      key={`${currentDate.getMonth()}-${idx}`}
                      className="relative flex flex-col items-center justify-center h-[28px]"
                      title={getEventTooltip(day)}
                    >
                      <div
                        className={`text-[11px] leading-[22px] w-[22px] h-[22px] flex items-center justify-center rounded-full tabular-nums transition-all ${day === null
                          ? 'text-[#cbd5e1]'
                          : isToday(day)
                            ? 'bg-[#a855f7] text-white font-semibold'
                            : 'text-[#475569] group-hover/cal:bg-slate-100'
                          }`}
                      >
                        {day}
                      </div>
                      {day !== null && hasEvent(day) && (
                        <div className={`absolute bottom-0 w-1 h-1 rounded-full ${isToday(day) ? 'bg-white' : 'bg-[#a855f7]'}`} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tabs */}
      <div className="flex gap-[18px] p-[12px_16px_0] pointer-coarse:pt-0 border-b border-[#f1f5f9] flex-shrink-0">
        <button
          onClick={() => setActiveTab('pulse')}
          className={`text-[11.5px] font-semibold pb-[9px] pointer-coarse:min-h-11 border-b-[2.5px] transition-colors ${activeTab === 'pulse'
            ? 'text-[#10b981] border-[#10b981]'
            : 'text-[#94a3b8] border-transparent'
            }`}
        >
          Live pulse
        </button>
        <button
          onClick={() => setActiveTab('reminders')}
          className={`text-[11.5px] font-semibold pb-[9px] pointer-coarse:min-h-11 border-b-[2.5px] transition-colors ${activeTab === 'reminders'
            ? 'text-[#10b981] border-[#10b981]'
            : 'text-[#94a3b8] border-transparent'
            }`}
        >
          Reminders
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-48 overflow-y-auto p-[14px_16px]">
        {activeTab === 'pulse' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-bold text-[#64748b] uppercase tracking-wider">Live Activity Stream</div>
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="text-[9px] font-bold text-emerald-600">LIVE</span>
              </div>
            </div>

            {liveActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center opacity-40">
                <Activity size={32} className="text-slate-300 mb-2" />
                <p className="text-[11px] font-bold text-[#1e293b]">No recent activity</p>
              </div>
            ) : (
              <div className="space-y-4">
                {liveActivity.slice(0, 5).map((item) => (
                  <div key={item.id} className="relative pl-5 before:absolute before:left-1.5 before:top-2 before:bottom-[-16px] before:w-[1px] before:bg-slate-100 last:before:hidden">
                    <div className="absolute left-0 top-1.5 w-3 h-3 rounded-full border-2 border-white bg-[#a855f7] shadow-sm z-10"></div>
                    <div className="bg-white border border-[#f1f5f9] rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-[12px] font-bold text-[#1e293b] truncate">{item.student}</span>
                        <span className="text-[9px] font-medium text-[#94a3b8] shrink-0">{item.time}</span>
                      </div>
                      <p className="text-[11px] text-[#64748b] leading-snug">
                        {item.action} <span className="font-bold text-[#a855f7]">{item.topic}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {activeTab === 'reminders' && (
          <div className="space-y-3">
            {events
              .filter(ev => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const evDate = new Date(ev.startTime);
                return evDate.getTime() >= today.getTime();
              })
              .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
              .slice(0, 5)
              .map(ev => {
                const isToday = new Date(ev.startTime).toDateString() === new Date().toDateString();
                return (
                  <div
                    key={ev.id}
                    onClick={onViewCalendar}
                    className="flex items-start gap-3 p-3 border border-[#f1f5f9] rounded-[14px] cursor-pointer hover:bg-slate-50 transition-colors group"
                  >
                    <div className={`p-2 rounded-xl border border-[#f1f5f9] bg-white text-[14px] flex-shrink-0 shadow-sm transition-transform group-hover:scale-105 ${isToday ? 'text-rose-500' : 'text-[#a855f7]'}`}>
                      <Calendar size={14} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-[#1e293b] mb-0.5 truncate">{ev.title}</div>
                      <div className={`text-[10px] font-medium ${isToday ? 'text-rose-500 font-bold' : 'text-[#94a3b8]'}`}>
                        {isToday ? 'Today, ' : ''}{new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })
            }
            {events.filter(ev => new Date(ev.startTime).getTime() >= new Date().setHours(0, 0, 0, 0)).length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 text-center opacity-40">
                <Bell size={32} className="text-slate-300 mb-2" />
                <p className="text-[11px] font-bold text-[#1e293b]">No upcoming tasks</p>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

// Helper function (moved outside component to avoid hook issues)
function getRiskBadge(level: 'high' | 'medium' | 'low') {
  switch (level) {
    case 'high': return 'bg-[#FF8B8B]/22 text-[#D66A6A] border-[#FF8B8B]/35';
    case 'medium': return 'bg-[#F08386]/20 text-[#C65E63] border-[#F08386]/30';
    case 'low': return 'bg-[#75D06A]/22 text-[#4D9F46] border-[#75D06A]/35';
  }
}

function getRiskColor(level: 'high' | 'medium' | 'low') {
  switch (level) {
    case 'high': return 'border-red-500 bg-[#FF8B8B]/14';
    case 'medium': return 'border-[#F08386] bg-[#F08386]/12';
    case 'low': return 'border-[#75D06A] bg-[#75D06A]/14';
  }
}

export default TeacherDashboard;


