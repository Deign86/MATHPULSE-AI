// User Types
export type UserRole = 'student' | 'teacher' | 'admin';

export interface ClassSectionMetadata {
  classSectionId?: string | null;
  className?: string | null;
  grade?: string | null;
  section?: string | null;
  gradeLevel?: string | null;
  classification?: string | null;
  strand?: string | null;
  schoolYear?: string | null;
  ownerTeacherId?: string | null;
  ownerTeacherName?: string | null;
  adviserTeacherId?: string | null;
  adviserTeacherName?: string | null;
  managerId?: string | null;
  managerName?: string | null;
}

export interface User {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  photo?: string;
  avatarLayers?: {
    top?: string;
    bottom?: string;
    shoes?: string;
    accessory?: string;
  };
  phone?: string;
  gender?: 'male' | 'female' | 'prefer_not_to_say' | null;
  /** Set when the account is created; cleared once the user answers the first-use guide offer. */
  guideOfferPending?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudentProfile extends User {
  role: 'student';
  classSectionId?: string;
  lrn?: string;
  grade: string;
  section?: string;
  track?: string;
  school: string;
  enrollmentDate: string;
  major: string;
  gpa: string;
  level: number;
  currentXP: number;
  totalXP: number;
  ownedAvatarItems?: string[]; // Array of item IDs user has purchased
  // Daily Rewards fields (denormalized for fast profile reads)
  coins?: number;
  hintTokens?: number;
  lives?: number; // Login Streak combo reward — accumulated, uncapped
  streakShields?: number;
  activeMultiplier?: {
    multiplier: number;
    expiresAt: string; // ISO timestamp
  };
  atRiskSubjects: string[];
  /** Module IDs flagged as weak from topic-level diagnostic scoring */
  flaggedTopics?: string[];
  bloomLevel?: 0 | 1 | 2 | 3;
  jevScore?: number;
  pCorrect?: number;
  hasTakenDiagnostic: boolean;
  iarAssessmentState?:
    | 'not_started'
    | 'in_progress'
    | 'completed'
    | 'skipped_unassessed'
    | 'deep_diagnostic_required'
    | 'deep_diagnostic_in_progress'
    | 'placed';
  iarQuestionSetVersion?: string;
  iarTopicClassifications?: Record<
    'Functions' | 'BusinessMath' | 'Logic',
    'Mastered' | 'NeedsReview' | 'HighRisk'
  >;
  topicScores?: Record<'Functions' | 'BusinessMath' | 'Logic', number>;
  riskFlags?: string[];
  startingQuarterG11?: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  priorityTopics?: Array<'Functions' | 'BusinessMath' | 'Logic'>;
  recommendedPace?: 'support_intensive' | 'normal' | 'accelerated';
  g11ReadinessIndicators?: {
    readyForFiniteMath: boolean;
    readyForAdvancedStats: boolean;
    readyForLogicMastery: boolean;
    /** @deprecated legacy field */
    readyForCalcIntro?: boolean;
    needsStrongerFunctions: boolean;
    needsStrongerBusinessMath: boolean;
  };
  /** @deprecated legacy stored-record alias; normalize to g11ReadinessIndicators on read */
  g12ReadinessIndicators?: {
    readyForFiniteMath: boolean;
    readyForAdvancedStats: boolean;
    readyForCalcIntro: boolean;
    needsStrongerFunctions: boolean;
    needsStrongerBusinessMath: boolean;
  };
  // Automation fields
  subjectBadges?: Record<string, 'At Risk' | 'On Track'>;
  riskClassifications?: Record<string, {
    status: 'At Risk' | 'On Track';
    score: number;
    confidence: number;
    needsIntervention: boolean;
  }>;
  overallRisk?: 'High' | 'Medium' | 'Low';
  iarMode?: 'iar_only' | 'iar_plus_diagnostic';
  learningPathState?: 'locked_pending_deep_diagnostic' | 'unlocked';
  lastAssessmentType?: 'initial_assessment' | 'followup_diagnostic';
  initialAssessmentCompletedAt?: Date;
  remediationState?: 'not_required' | 'queued' | 'in_progress' | 'completed' | 'expired';
  remediationStatusCounts?: {
    total: number;
    queued: number;
    inProgress: number;
    completed: number;
    expired: number;
    outstanding: number;
  };
  currentCurriculumVersionSetId?: string;
  grade11NextStepGate?: {
    isBlocked: boolean;
    reason: string;
    masteredRatio: number;
    criticalGapCount: number;
    evaluatedTopicCount: number;
    sourceSnapshotId?: string | null;
  };
  /** @deprecated legacy alias; normalize to grade11NextStepGate on read */
  g11TransitionGate?: {
    isBlocked: boolean;
    reason: string;
    masteredRatio: number;
    criticalGapCount: number;
    evaluatedTopicCount: number;
    sourceSnapshotId?: string | null;
  };
  /** @deprecated legacy stored-record alias; normalize to g11TransitionGate on read */
  grade12TransitionGate?: {
    isBlocked: boolean;
    reason: string;
    masteredRatio: number;
    criticalGapCount: number;
    evaluatedTopicCount: number;
    sourceSnapshotId?: string | null;
  };
  unlockCriteriaVersion?: string;
  recommendedNextTopicGroupId?: string;
  recommendationRationale?: string;
  recommendationReasonCode?: string;
  // Assessment dismissal & completion tracking
  assessmentDismissed?: boolean;
  assessmentDismissedAt?: Date;
  initialAssessmentCompleted?: boolean; // boolean flag (separate from initialAssessmentCompletedAt)
  assessmentResults?: {
    topicScores: Record<string, number>;
    weakTopics: string[];
    strongTopics: string[];
  };
  assessmentCompletedAt?: Date;
}

export interface TeacherProfile extends User {
  role: 'teacher';
  teacherId: string;
  department: string;
  subject: string;
  yearsOfExperience: string;
  qualification: string;
  students: string[]; // Array of student IDs
}

export interface AdminProfile extends User {
  role: 'admin';
  adminId: string;
  position: string;
  department: string;
}

export type ProfileVisibility = 'everyone' | 'students_and_staff' | 'private';
export type StudyTimePreference = 'morning' | 'afternoon' | 'evening' | 'night';
export type QuizDifficultyPreference = 'adaptive' | 'easy' | 'medium' | 'hard';

export interface UserSettings {
  notifications: {
    emailNotifications: boolean;
    pushNotifications: boolean;
    soundEnabled: boolean;
    notificationTypes: {
      quizReminders: boolean;
      newContent: boolean;
      achievements: boolean;
      streakAlerts: boolean;
      weeklySummary: boolean;
    };
    quietHours: {
      start: string;
      end: string;
    };
  };
  /**
   * Per-category push opt-in toggles consumed by the Cloud Functions
   * sender (`functions/src/utils/sendPush.ts`). Keys mirror the FCM
   * `notificationType` values so adding a new category is a one-place
   * change. `pushEnabled` is the master toggle.
   */
  pushPreferences: {
    pushEnabled: boolean;
    achievement: boolean;
    quiz_battle: boolean;
    daily_reward: boolean;
    assignment: boolean;
    grade_posted: boolean;
    streak_reminder: boolean;
    leaderboard: boolean;
    system: boolean;
  };
  appearance: {
    darkMode: boolean;
    fontSize: number;
    compactView: boolean;
    reduceAnimations: boolean;
  };
  privacy: {
    profileVisibility: ProfileVisibility;
    showActivityStatus: boolean;
    dataSharing: boolean;
  };
  learning: {
    dailyXpGoal: number;
    preferredStudyTime: StudyTimePreference;
    autoPlayLessons: boolean;
    showHints: boolean;
    quizDifficultyPreference: QuizDifficultyPreference;
    studyReminderTime: string;
  };
  adminPanel: {
    siteName: string;
    siteDescription: string;
    defaultLanguage: string;
    maintenanceMode: boolean;
    enforceStrongPasswords: boolean;
    sessionTimeoutMinutes: number;
    aiTutorEnabled: boolean;
    aiAutoRecommendations: boolean;
    aiRiskAlertsEnabled: boolean;
    gradingScale: 'percentage' | 'gpa';
    passingGrade: number;
    parentSummaryEmails: boolean;
    teacherDigestEmails: boolean;
    weeklyPlatformReport: boolean;
    autoBackupEnabled: boolean;
    backupFrequency: 'daily' | 'weekly' | 'monthly';
  };
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  notifications: {
    emailNotifications: true,
    pushNotifications: true,
    soundEnabled: true,
    notificationTypes: {
      quizReminders: true,
      newContent: true,
      achievements: true,
      streakAlerts: true,
      weeklySummary: true,
    },
    quietHours: {
      start: '22:00',
      end: '08:00',
    },
  },
  pushPreferences: {
    pushEnabled: true,
    achievement: true,
    quiz_battle: true,
    daily_reward: true,
    assignment: true,
    grade_posted: true,
    streak_reminder: true,
    leaderboard: true,
    system: true,
  },
  appearance: {
    darkMode: false,
    fontSize: 16,
    compactView: false,
    reduceAnimations: false,
  },
  privacy: {
    profileVisibility: 'everyone',
    showActivityStatus: true,
    dataSharing: true,
  },
  learning: {
    dailyXpGoal: 100,
    preferredStudyTime: 'evening',
    autoPlayLessons: false,
    showHints: true,
    quizDifficultyPreference: 'adaptive',
    studyReminderTime: '18:00',
  },
  adminPanel: {
    siteName: 'MathPulse AI',
    siteDescription: 'AI-Powered Mathematics Learning Platform',
    defaultLanguage: 'English',
    maintenanceMode: false,
    enforceStrongPasswords: true,
    sessionTimeoutMinutes: 60,
    aiTutorEnabled: true,
    aiAutoRecommendations: true,
    aiRiskAlertsEnabled: true,
    gradingScale: 'percentage',
    passingGrade: 75,
    parentSummaryEmails: true,
    teacherDigestEmails: true,
    weeklyPlatformReport: true,
    autoBackupEnabled: false,
    backupFrequency: 'weekly',
  },
};

// Progress Types
export interface LessonProgress {
  lessonId: string;
  completed: boolean;
  completedAt?: Date;
  timeSpent: number; // in seconds
  score?: number;
  progressPercent?: number;
  lastSectionIndex?: number;
  quizCompleted?: boolean;
  quizScore?: number;
  studyMaterialsCompleted?: boolean;
}

export interface QuizAttempt {
  quizId: string;
  attemptNumber: number;
  score: number;
  completedAt: Date;
  timeSpent: number;
  answers: QuizAnswer[];
}

export interface QuizAnswer {
  questionId: string;
  selectedAnswer: string;
  isCorrect: boolean;
}

export interface ModuleProgress {
  moduleId: string;
  subjectId: string;
  progress: number; // 0-100
  lessonsCompleted: string[];
  quizzesCompleted: string[];
  startedAt: Date;
  lastAccessedAt: Date;
}

export interface SubjectProgress {
  subjectId: string;
  progress: number; // 0-100
  completedModules: number;
  totalModules: number;
  modulesProgress: { [moduleId: string]: ModuleProgress };
}

export interface UserProgress {
  userId: string;
  subjects: { [subjectId: string]: SubjectProgress };
  lessons: { [lessonId: string]: LessonProgress };
  quizAttempts: QuizAttempt[];
  totalLessonsCompleted: number;
  totalQuizzesCompleted: number;
  dailyStreak?: number;
  averageScore: number;
  updatedAt: Date;
}

// Gamification Types
export interface XPActivity {
  activityId: string;
  userId: string;
  type: 'lesson_complete' | 'quiz_complete' | 'streak_bonus' | 'achievement_unlocked';
  xpEarned: number;
  description: string;
  timestamp: Date;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  /** Lucide icon component or icon name string (for legacy compatibility) */
  icon: string;
  xpReward: number;
  condition: string; // e.g. "complete_10_lessons"
  /** Icon color as Tailwind class, e.g. "text-yellow-500" */
  iconColor?: string;
  /** Achievement category */
  category?: string;
  unlockedAt?: Date;
}

export interface UserAchievements {
  userId: string;
  achievements: Achievement[];
  totalAchievements: number;
  updatedAt: Date;
}

// Leaderboard Types
export interface LeaderboardEntry {
  userId: string;
  name: string;
  photo?: string;
  xp: number;
  level: number;
  rank: number;
  weeklyXP: number;
  monthlyXP: number;
}

// Quiz Battle Types (Student-side)
export type QuizBattleMode = 'online' | 'bot';
export type QuizBattleQueueType = 'public_matchmaking' | 'private_room';
export type QuizBattleDifficulty = 'easy' | 'medium' | 'hard' | 'adaptive';
export type QuizBattleMatchStatus =
  | 'idle'
  | 'queued'
  | 'room_waiting'
  | 'ready'
  | 'in_progress'
  | 'completed'
  | 'cancelled';
export type QuizBattleConnectionState = 'connected' | 'reconnecting' | 'disconnected';
export type QuizBattleOutcome = 'win' | 'loss' | 'draw';
export type QuizBattleLifecycleEventType =
  | 'round_started'
  | 'answer_locked'
  | 'round_result'
  | 'match_completed';

export interface QuizBattleLifecycleState {
  eventType: QuizBattleLifecycleEventType;
  sequence: number;
  roundNumber: number;
  occurredAtMs: number;
  deadlineAtMs?: number;
  answeredCount?: number;
  lockedByStudentId?: string;
  winner?: 'playerA' | 'playerB' | 'draw';
  scoreA?: number;
  scoreB?: number;
  resolvedBy?: 'submission' | 'timer';
}

export interface QuizBattleSetupConfig {
  mode: QuizBattleMode;
  subjectId: string;
  topicId: string;
  difficulty: Exclude<QuizBattleDifficulty, 'adaptive'>;
  rounds: number;
  timePerQuestionSec: number;
  queueType: QuizBattleQueueType;
  botDifficulty: QuizBattleDifficulty;
  adaptiveBot: boolean;
  gradeLevel?: number;
}

export interface QuizBattleQueueState {
  status: 'idle' | 'searching' | 'matched' | 'error';
  queueType: QuizBattleQueueType;
  roomCode?: string;
  estimatedWaitSeconds?: number;
  elapsedSeconds?: number;
  message?: string;
}

export interface QuizBattleMatchSummary {
  matchId: string;
  mode: QuizBattleMode;
  status: QuizBattleMatchStatus;
  subjectId: string;
  topicId: string;
  difficulty: QuizBattleDifficulty;
  rounds: number;
  timePerQuestionSec: number;
  scoreFor: number;
  scoreAgainst: number;
  outcome: QuizBattleOutcome;
  accuracy: number;
  averageResponseMs: number;
  bestStreak: number;
  xpEarned: number;
  opponentName: string;
  opponentType: 'student' | 'bot';
  createdAt: Date;
  endedAt: Date;
}

export interface StudentBattleStats {
  userId: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  averageAccuracy: number;
  averageResponseMs: number;
  bestStreak: number;
  currentStreak: number;
  favoriteTopicId?: string;
  leaderboardScore: number;
  updatedAt: Date;
}

export interface QuizBattleLeaderboardEntry {
  userId: string;
  displayName: string;
  photo?: string;
  rank: number;
  leaderboardScore: number;
  winRate: number;
  bestStreak: number;
}

// Notification Types
export type NotificationType = 
  | 'achievement' 
  | 'message' 
  | 'grade' 
  | 'reminder' 
  | 'risk_alert' 
  | 'automation'
  | 'teacher_message'    // From teacher to student
  | 'system_announcement' // From admin to all
  | 'quiz_assigned'
  | 'class_assigned'
  | 'assignment'        // Class assignment notification

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  actionUrl?: string;
  createdAt: Date;
  senderId?: string;
  senderRole?: string;
}

// Calendar Types
export interface CalendarEvent {
  id: string;
  userId: string;
  classId?: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime?: Date;
  color?: 'purple' | 'blue' | 'emerald' | 'amber' | 'rose';
  createdAt: Date;
  updatedAt?: Date;
}

// Leadership Goal Types
export interface LeadershipGoal {
  id: string;
  userId: string;
  title: string;
  description: string;
  dueDate: Date;
  priority: 'low' | 'medium' | 'high';
  status: 'planned' | 'active' | 'completed';
  category: 'rank' | 'streak' | 'xp' | 'mastery' | 'engagement';
  createdAt: Date;
  completedAt?: Date;
}

// Message Types (for AI Chat)
/** A file attached to a tutor message. Its bytes are stored apart, in `parts` documents. */
export interface ChatFile {
  id: string;
  name: string;
  type: 'image/jpeg' | 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain';
  parts: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  files?: ChatFile[];
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  messages: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
}

// Admin Types
export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  targetType: string;
  targetId: string;
  timestamp: Date;
  ipAddress?: string;
}

export interface SystemStats {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  totalAdmins: number;
  activeUsers: number;
  totalLessonsCompleted: number;
  totalQuizzesCompleted: number;
  averageEngagementTime: number; // in minutes
  updatedAt: Date;
}

// Automation Types
export interface AssignedQuiz {
  id: string;
  lrn: string;
  subject: string;
  curriculumVersionSetId?: string;
  recommendationTopicGroupId?: string;
  quizConfig?: { [configKey: string]: string | number | boolean };
  status: 'pending' | 'completed' | 'expired';
  autoGenerated: boolean;
  reason: string;
  priority: 'high' | 'medium' | 'low';
  assignedAt: Date;
  dueDate: Date;
  completedAt?: Date;
}

export interface LearningPathRecord {
  id?: string;
  lrn: string;
  content: string;
  curriculumVersionSetId?: string;
  recommendationTopicGroupId?: string;
  generatedAt: Date;
  source: 'diagnostic_automation' | 'manual' | 'ai_recommendation';
}

export interface InterventionRecord {
  id?: string;
  lrn: string;
  content: string;
  source: 'diagnostic_automation' | 'teacher_initiated' | 'ai_recommendation';
  createdAt: Date;
}

export type AutomationEventType =
  | 'diagnostic_completed'
  | 'quiz_submitted'
  | 'student_enrolled'
  | 'data_imported'
  | 'content_updated';

// ─── Quiz Pipeline Types ──────────────────────────────────────

export type QuizQuestionType = 'identification' | 'enumeration' | 'multiple_choice' | 'word_problem' | 'equation_based';
export type QuizBloomLevel = 'remember' | 'understand' | 'apply' | 'analyze';
export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type GeneratedQuizStatus = 'draft' | 'published' | 'assigned' | 'completed';
export type GeneratedQuizSource = 'teacher_generated' | 'auto_remedial' | 'adaptive';

/** Shared question format — contract between QuizMaker output and QuizExperience input */
export interface AIQuizQuestion {
  id: string;
  questionType: QuizQuestionType;
  question: string;
  options?: string[];
  correctAnswer: string;
  bloomLevel: QuizBloomLevel;
  difficulty: QuizDifficulty;
  topic: string;
  subject: string;
  points: number;
  explanation: string;
}

/** A quiz generated by QuizMaker and persisted in Firestore */
export interface GeneratedQuiz {
  id: string;
  title: string;
  gradeLevel: string;
  questions: AIQuizQuestion[];
  totalPoints: number;
  teacherId?: string;
  metadata: {
    topicsCovered: string[];
    difficultyBreakdown: { easy: number; medium: number; hard: number };
    bloomDistribution: Record<string, number>;
    questionTypeBreakdown: Record<string, number>;
    supplementalPurpose: string;
    recommendedTeacherActions: string[];
    generatedAt: string;
    generatedBy: GeneratedQuizSource;
    sourceTaskId?: string;
    assignedTo?: string;
  };
  status: GeneratedQuizStatus;
  source: GeneratedQuizSource;
  /** Firestore server timestamp written on create; present on documents read back. */
  createdAt?: { toMillis(): number } | Date | string | number;
}

/** Answer record saved per-question when a student completes a quiz */
export interface QuizAnswerRecord {
  questionId: string;
  answer: string;
  correct: boolean;
  timeSpent: number;
  selectedOptionIndex?: number;
}

// Review Types
export interface SubjectReview {
  id: string;
  subjectId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  rating: number; // 1-5
  comment?: string;
  createdAt: Date;
}

export interface SubjectStats {
  subjectId: string;
  averageRating: number;
  totalReviews: number;
  updatedAt: Date;
}

// Curriculum and Recommendation Contracts
export type QuarterKey = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type CurriculumProgram = 'legacy_k12' | 'strengthened_shs_pilot_2025' | 'strengthened_shs_full_2026';
export type CurriculumConfidence = 'high' | 'medium' | 'low';
export type CurriculumSourceTier =
  | 'official_primary'
  | 'official_secondary'
  | 'supplemental_mirror'
  | 'inferred';

export interface CurriculumSourceReference {
  id: string;
  title: string;
  url: string;
  tier: CurriculumSourceTier;
  confidence: CurriculumConfidence;
  notes?: string;
}

export interface CurriculumVersionSet {
  id: string;
  label: string;
  program: CurriculumProgram;
  effectiveSchoolYear: string;
  gradeLevel: 'Grade 11';
  isActive: boolean;
  sourceReferenceIds: string[];
  assumptions?: string[];
}

export interface CompetencyMapping {
  code: string;
  description: string;
  confidence: CurriculumConfidence;
  sourceReferenceIds: string[];
}

export interface CurriculumTopicGroupDescriptor {
  id: string;
  gradeLevel: 'Grade 11';
  subjectId: string;
  subjectName: string;
  quarter: QuarterKey;
  sequence: number;
  topicGroup: string;
  minHours: number;
  maxHours: number;
  competencies: CompetencyMapping[];
  prerequisiteTopicGroupIds?: string[];
}

export interface CurriculumDescriptor {
  id: string;
  versionSetId: string;
  gradeLevel: 'Grade 11';
  isCore: boolean;
  subjectName: string;
  totalHours: number;
  quarterHourAllocation: Record<QuarterKey, number>;
  topicGroups: CurriculumTopicGroupDescriptor[];
}

export interface TopicDiagnosticPolicy {
  topicGroupId: string;
  minItemCount: number;
  difficultyMix: {
    basic: number;
    proficient: number;
    advanced: number;
  };
  masteredThreshold: number;
  needsReviewThreshold: number;
}

export interface DiagnosticPolicy {
  id: string;
  versionSetId: string;
  gradeLevel: 'Grade 11';
  thresholds: {
    mastered: number;
    needsReview: number;
    criticalGap: number;
  };
  byTopicGroup: TopicDiagnosticPolicy[];
}

export interface LearnerMasterySnapshot {
  id?: string;
  userId: string;
  gradeLevel: 'Grade 11';
  versionSetId: string;
  generatedAt: Date;
  byTopicGroup: Record<string, {
    score: number;
    status: 'mastered' | 'needs_review' | 'critical_gap';
    evidenceCount: number;
  }>;
}

export interface RecommendationLog {
  id?: string;
  userId: string;
  lrn?: string;
  versionSetId: string;
  curriculumVersionSetId?: string;
  generatedAt: Date;
  source: 'iar' | 'diagnostic' | 'ongoing_performance';
  recommendedTopicGroupId: string;
  rationale: string;
  reasonCode?: string;
  status: 'active' | 'completed' | 'superseded';
  supersededBy?: string;
}

// ─── Assessment Results Types ───

export interface AssessmentAnswer {
  questionId: string;
  questionText: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  topic: string;
  competencyCode: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  explanation: string;
}

export interface CompetencyBreakdown {
  topic: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracyPercent: number;
  isStrength: boolean;
  isWeakness: boolean;
}

export interface AssessmentResult {
  attemptId: string;
  studentId: string;
  strand: string;
  gradeLevel: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  timeTakenSeconds: number;
  completedAt: string;
  answers: AssessmentAnswer[];
  competencyBreakdown: CompetencyBreakdown[];
  proficiencyLevel: 'Beginner' | 'Developing' | 'Proficient' | 'Advanced';
  aiNarrative?: string;
}

export interface AssessmentHistoryEntry {
  attemptId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  completedAt: string;
  proficiencyLevel: string;
}

// Hero Banner modal summary — persisted at users/{uid}/dashboardSummary/heroBannerModal
export interface HeroBannerModalSummary {
  status: 'not_started' | 'ready';
  headline: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendation: string;
  latestAssessmentId: string;
  latestScorePercent: number;
  latestRiskLevel: string;
  updatedAt: Date;
}

// ─── WRI (Weighted Risk Index) Types ───────────────────────────────────────

// Risk History Entry — stored in riskHistory array
export interface RiskHistoryEntry {
  wri: number;
  riskStatus: 'safe' | 'watch' | 'intervene' | 'critical' | 'at_risk';
  computedAt: Date | null;
  trigger: 'diagnostic' | 'activity_completed' | 'grades_imported' | 'manual';
}

// WRI Weights configuration
export interface WRIWeights {
  w1: number; // Diagnostic weight (default 0.30)
  w2: number; // External grades weight (default 0.40)
  w3: number; // System performance weight (default 0.30)
}

// WRI Breakdown — for display in RiskDetailPanel
export interface WRIBreakdown {
  diagnostic: number | null;   // D
  external: number | null;     // G
  system: number | null;       // P
}

// Student Risk Profile — for managedStudents/{studentId} documents
export interface StudentRiskProfile {
  wri?: number | null;
  riskStatus?: 'safe' | 'watch' | 'intervene' | 'critical' | 'at_risk' | null;
  riskUpdatedAt?: Date | null;
  weights?: WRIWeights;
  diagnosticScore?: number | null;       // D — set once after initial assessment
  externalGradesAvg?: number | null;    // G — computed from externalGrades array
  systemPerformanceAvg?: number | null; // P — computed from activityScores array
  riskHistory?: RiskHistoryEntry[];
  riskRecalcNeeded?: boolean;            // Flag for Cloud Function debounced recalc
}
