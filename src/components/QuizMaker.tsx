import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getDefaultAvatar } from '../utils/avatarUtils';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, Brain, Sparkles, BookOpen, BarChart3, Target, ChevronDown,
  ChevronRight, ChevronLeft, Plus, Minus, Eye, Wand2, Download, Copy, Check,
  AlertCircle, Loader2, GraduationCap, Layers, TrendingUp, Bell,
  FileText, Calculator, ChevronUp, Info, Lightbulb,
  Save, Send, Library, Trash2, Users, Search, HelpCircle, Award, ListChecks, CheckCircle2, Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { buildQuizRequestBasics } from '../utils/quizRequest';
import {
  apiService,
  ApiError,
  type QuizGenerationRequest,
  type QuizGenerationResponse,
  type QuizQuestionGenerated,
  type QuestionType,
  type BloomLevel,
  type DifficultyLevel,
  type CourseMaterialTopicMapTopic,
  type AsyncTaskStatusResponse,
  type ApiFieldValue,
} from '../services/apiService';
import { useAuth } from '../contexts/AuthContext';
import BloomsTaxonomyModal from './BloomsTaxonomyModal';
import ConfirmModal from './ConfirmModal';
import MathText from './MathText';
import AiText from './AiText';
import {
  saveGeneratedQuiz,
  publishQuiz,
  assignQuizToStudent,
  fetchQuizzesByTeacher,
  deleteGeneratedQuiz,
} from '../services/quizService';
import { getStudentsByTeacherWithPhotos, type ManagedStudent } from '../services/studentService';
import type { GeneratedQuiz, AIQuizQuestion, GeneratedQuizStatus } from '../types/models';
import QuestionEditor from './QuestionEditor';
import QuizExperience, { type Quiz as ExperienceQuiz } from './QuizExperience';

export function isNum<T>(value: T): value is T & number {
  return typeof value === "number";
}

// ─── Types ──────────────────────────────────────────────────

interface QuizMakerProps {
  onBack: () => void;
  gradeLevel?: string;
  selectedClassId?: string;
  selectedClassName?: string;
  onOpenProfile?: () => void;
  onOpenInsightModal?: () => void;
  userPhoto?: string;
  teacherName?: string;
  /** When true, hides the outer gradient shell so a parent drawer controls the container */
  drawerMode?: boolean;
  /** Called after a quiz is saved to library — lets the drawer know it can offer to close */
  onQuizSaved?: (quizId: string) => void;
  /** Called when quiz generation starts — lets the drawer mark itself as dirty */
  onQuizGenerating?: () => void;
}

type Step = 'setup' | 'topics' | 'style' | 'preview' | 'results';
type MakerTab = 'create' | 'bank';

const STATUS_COLORS = {
  draft: 'bg-[#edf1f7] text-[#5a6578]',
  published: 'bg-green-100 text-green-700',
  assigned: 'bg-sky-100 text-sky-700',
  completed: 'bg-rose-100 text-rose-700',
};

const QUESTION_TYPE_LABELS = {
  identification: { label: 'Identification', icon: <FileText size={16} />, description: 'Define or identify concepts' },
  enumeration: { label: 'Enumeration', icon: <Layers size={16} />, description: 'List steps or properties' },
  multiple_choice: { label: 'Multiple Choice', icon: <Check size={16} />, description: 'Choose from 4 options' },
  word_problem: { label: 'Word Problem', icon: <BookOpen size={16} />, description: 'Real-world scenarios' },
  equation_based: { label: 'Equation-Based', icon: <Calculator size={16} />, description: 'Solve equations' },
};

const BLOOM_LABELS = {
  remember: { label: 'Remember', color: 'bg-sky-100 text-sky-700 border-sky-300', description: 'Recall facts & formulas' },
  understand: { label: 'Understand', color: 'bg-emerald-100 text-emerald-700 border-emerald-300', description: 'Explain concepts' },
  apply: { label: 'Apply', color: 'bg-rose-100 text-rose-700 border-rose-300', description: 'Use in new contexts' },
  analyze: { label: 'Analyze', color: 'bg-rose-100 text-rose-700 border-rose-300', description: 'Examine & compare' },
};

const GRADE_LEVELS = ['Grade 11'];

const normalizeGradeLevel = (value?: string): 'Grade 11' => {
  void value;
  return 'Grade 11';
};

const FALLBACK_TOPICS_BY_GRADE = {
  'Grade 11': {
    'General Mathematics - Patterns, Relations, and Functions': ['Patterns and Real-Life Relationships', 'Functions as Mathematical Models', 'Function Notation and Evaluation', 'Domain and Range of Functions', 'Operations on Functions', 'Composite Functions', 'Inverse Functions', 'Graphs of Rational Functions', 'Graphs of Exponential Functions', 'Graphs of Logarithmic Functions'],
    'General Mathematics - Financial Mathematics': ['Simple and Compound Interest', 'Simple and General Annuities', 'Present and Future Value', 'Loans, Amortization, and Sinking Funds', 'Stocks, Bonds, and Market Indices', 'Business Decision-Making with Mathematical Models'],
    'General Mathematics - Logic and Mathematical Reasoning': ['Propositions and Logical Connectives', 'Truth Values and Truth Tables', 'Logical Equivalence and Implication', 'Quantifiers and Negation', 'Validity of Arguments'],
  },
};

const CATEGORY_PREFIXES_BY_GRADE = {
  'Grade 11': ['General Mathematics - '],
};

const filterTopicsByGrade = (
  topics: Record<string, string[]>,
  grade: 'Grade 11',
): Record<string, string[]> => {
  const allowedPrefixes = CATEGORY_PREFIXES_BY_GRADE[grade];
  return Object.fromEntries(
    Object.entries(topics).filter(([category]) => allowedPrefixes.some((prefix) => category.startsWith(prefix))),
  );
};

// Balanced limits for classroom use: allows longer quizzes while keeping response times practical.
const MAX_QUESTIONS_LIMIT = 12;
const MAX_TOPICS_LIMIT = 12;
export const DEFAULT_QUIZ_QUESTION_COUNT = 5;
const QUIZ_TASK_STORAGE_KEY = 'mathpulse:quiz-maker:active-task';

export function addQuizTopic(selected: string[], topic: string): string[] {
  if (selected.includes(topic) || selected.length >= MAX_TOPICS_LIMIT) return selected;
  return [...selected, topic];
}

export function resolveQuizTitle(title: string, grade: string, topics: string[]): string {
  return title.trim() || `${grade} Quiz – ${topics.length > 0 ? topics.slice(0, 2).join(', ') : 'Mixed Topics'}`;
}

interface PersistedQuizTask {
  taskId: string;
  request: QuizGenerationRequest;
  createdAt: string;
  ownerUid?: string;
}

const DIFFICULTY_COLORS = {
  easy: 'text-green-600',
  medium: 'text-rose-600',
  hard: 'text-red-600',
};

function typedEntries<K extends string, V>(record: Record<K, V>): [K, V][] {
  // SAFETY: Object.entries of a literal-keyed record yields exactly its declared [K, V] tuples.
  return Object.entries(record) as [K, V][];
}

function recordGet<K extends string, V extends string | number | boolean | object>(record: Readonly<Record<K, V>>, key: string): V | undefined {
  // SAFETY: membership is proven via hasOwnProperty before indexing with the narrowed key.
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key as K] : undefined;
}

const isRecordValue = <T extends object>(v: T | null | undefined): v is T =>
  v !== null && typeof v === 'object';

/** Boundary cast for payloads whose fields are parsed defensively by the caller. */
function asPayload<T extends object>(value: Record<string, ApiFieldValue | undefined>): T {
  // SAFETY: callers validate the payload shape field-by-field immediately after this boundary cast.
  return value as T;
}

// ─── Student avatar rendering ───────────────────────────────

/** Firestore student records may carry raw photo fields next to the canonical `avatar`. */
type StudentWithPhotoFields = ManagedStudent & {
  photo?: string;
  photoURL?: string;
  accountPhoto?: string;
};

function isUsablePhotoUrl(value: string | undefined): value is string {
  const trimmed = value?.trim();
  return Boolean(trimmed && !trimmed.includes('ui-avatars.com'));
}

/** First real profile photo for a student row; undefined when only placeholders exist. */
function resolveStudentPhotoUrl(student: ManagedStudent): string | undefined {
  // SAFETY: Firestore student docs may carry raw photo fields not declared on ManagedStudent.
  const record = student as StudentWithPhotoFields;
  return [record.avatar, record.photo, record.photoURL, record.accountPhoto].find(isUsablePhotoUrl);
}

const handleAvatarError: React.ReactEventHandler<HTMLImageElement> = (event) => {
  const img = event.currentTarget;
  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = img.dataset.fallbackSrc || getDefaultAvatar();
};

// ─── Component ──────────────────────────────────────────────

const QuizMaker: React.FC<QuizMakerProps> = ({
  onBack,
  gradeLevel: initialGrade,
  selectedClassId,
  selectedClassName,
  onOpenProfile,
  onOpenInsightModal,
  userPhoto,
  teacherName,
  drawerMode = false,
  onQuizSaved,
  onQuizGenerating,
}) => {
  const { currentUser, loading: authLoading } = useAuth();
  const rolloutFlags = useMemo(() => apiService.getImportGroundedRolloutFlags(), []);

  // Tab state
  const [activeTab, setActiveTab] = useState<MakerTab>('create');

  // Form state
  const [step, setStep] = useState<Step>('setup');
  const [selectedGrade, setSelectedGrade] = useState(normalizeGradeLevel(initialGrade));
  const [numQuestions, setNumQuestions] = useState(DEFAULT_QUIZ_QUESTION_COUNT); // Capped at MAX_QUESTIONS_LIMIT
  const [quizTitle, setQuizTitle] = useState('');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [excludeTopics, setExcludeTopics] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>(['multiple_choice', 'word_problem', 'identification']);
  const [selectedBlooms, setSelectedBlooms] = useState<BloomLevel[]>(['remember', 'understand', 'apply', 'analyze']);
  const [includeGraphs, setIncludeGraphs] = useState(false);
  const [difficultyDist, setDifficultyDist] = useState<Record<DifficultyLevel, number>>({ easy: 30, medium: 50, hard: 20 });

  // Available topics from API
  const [availableTopics, setAvailableTopics] = useState<Record<string, string[]>>({});
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [importedTopics, setImportedTopics] = useState<CourseMaterialTopicMapTopic[]>([]);
  const [importedTopicsLoading, setImportedTopicsLoading] = useState(false);
  const [importedTopicsWarning, setImportedTopicsWarning] = useState('');

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStage, setGenerationStage] = useState('queued');
  const [generationMessage, setGenerationMessage] = useState('Waiting to start generation...');
  const [quizResult, setQuizResult] = useState<QuizGenerationResponse | null>(null);
  const [previewResult, setPreviewResult] = useState<QuizGenerationResponse | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const resumeAttemptedRef = useRef(false);

  // UI state
  const [expandedSection, setExpandedSection] = useState<string | null>('topics');
  const [expandedQuestion, setExpandedQuestion] = useState<number | null>(null);
  const [showBloomsModal, setShowBloomsModal] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [provenanceSourceFilter, setProvenanceSourceFilter] = useState<string>('all');
  const [provenanceMaterialFilter, setProvenanceMaterialFilter] = useState<string>('all');
  const [showInfoBanner, setShowInfoBanner] = useState(false);

  // Save / Assign / Publish state
  const [saving, setSaving] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuizQuestionGenerated | null>(null);
  const [savedQuizId, setSavedQuizId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [students, setStudents] = useState<ManagedStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  // Quiz Bank state
  const [bankQuizzes, setBankQuizzes] = useState<GeneratedQuiz[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankFilter, setBankFilter] = useState<GeneratedQuizStatus | 'all'>('all');
  const [bankAssignQuizId, setBankAssignQuizId] = useState<string | null>(null);
  const [viewingBankQuizId, setViewingBankQuizId] = useState<string | null>(null);
  const [previewQuiz, setPreviewQuiz] = useState<ExperienceQuiz | null>(null);

  // Load topics when grade changes
  const loadTopics = useCallback(async () => {
    setTopicsLoading(true);
    const normalizedGrade = normalizeGradeLevel(selectedGrade);
    try {
      const response = await apiService.getQuizTopics(normalizedGrade);
      if (response.topics) {
        setAvailableTopics(filterTopicsByGrade(response.topics, normalizedGrade));
      }
    } catch {
      // Fallback topics if API fails — keep grades separated.
      setAvailableTopics(filterTopicsByGrade(FALLBACK_TOPICS_BY_GRADE[normalizedGrade], normalizedGrade));
    } finally {
      setTopicsLoading(false);
    }
  }, [selectedGrade]);

  const loadImportedTopics = useCallback(async () => {
    if (!rolloutFlags.quizEnabled) {
      setImportedTopics([]);
      setImportedTopicsWarning('Import-grounded quiz generation is disabled by rollout flag; using curriculum defaults.');
      setImportedTopicsLoading(false);
      return;
    }

    setImportedTopicsLoading(true);
    setImportedTopicsWarning('');
    try {
      const response = await apiService.getCourseMaterialTopics({
        classSectionId: selectedClassId,
        limit: 20,
      });
      const validTopics = (response.topics || []).filter((topic) => topic.title?.trim());
      setImportedTopics(validTopics);
      if (response.warnings && response.warnings.length > 0) {
        setImportedTopicsWarning(response.warnings.join(' '));
      }
    } catch {
      setImportedTopics([]);
      setImportedTopicsWarning('Imported topics are currently unavailable; quiz generation will use curriculum defaults.');
    } finally {
      setImportedTopicsLoading(false);
    }
  }, [selectedClassId, rolloutFlags.quizEnabled]);

  useEffect(() => {
    loadTopics();
    setSelectedTopics([]);
    setExcludeTopics([]);
  }, [loadTopics]);

  useEffect(() => {
    void loadImportedTopics();
  }, [loadImportedTopics]);

  const mergedAvailableTopics = useMemo(() => {
    const importedTitles = Array.from(
      new Set(importedTopics.map((topic) => topic.title.trim()).filter(Boolean))
    );
    if (importedTitles.length === 0) {
      return availableTopics;
    }
    return {
      'Imported Course Materials': importedTitles,
      ...availableTopics,
    };
  }, [availableTopics, importedTopics]);

  useEffect(() => {
    setProvenanceSourceFilter('all');
    setProvenanceMaterialFilter('all');
  }, [quizResult]);

  const quizProvenanceSources = useMemo(() => {
    if (!quizResult) return [];
    const questionSources = quizResult.questions
      .map((q) => q.provenance?.sourceFile?.trim())
      .filter((source): source is string => Boolean(source));
    const metadataSources = (quizResult.metadata.topicProvenance || [])
      .map((item) => item.sourceFile?.trim())
      .filter((source): source is string => Boolean(source));
    return Array.from(new Set([...questionSources, ...metadataSources])).sort((a, b) => a.localeCompare(b));
  }, [quizResult]);

  const quizProvenanceMaterials = useMemo(() => {
    if (!quizResult) return [];
    const questionMaterials = quizResult.questions
      .map((q) => q.provenance?.materialId?.trim())
      .filter((material): material is string => Boolean(material));
    const metadataMaterials = (quizResult.metadata.topicProvenance || [])
      .map((item) => item.materialId?.trim())
      .filter((material): material is string => Boolean(material));
    return Array.from(new Set([...questionMaterials, ...metadataMaterials])).sort((a, b) => a.localeCompare(b));
  }, [quizResult]);

  const filteredQuizQuestions = useMemo(() => {
    if (!quizResult) return [];
    return quizResult.questions.filter((question) => {
      const matchesSource =
        provenanceSourceFilter === 'all' ||
        (question.provenance?.sourceFile || '').trim() === provenanceSourceFilter;
      const matchesMaterial =
        provenanceMaterialFilter === 'all' ||
        (question.provenance?.materialId || '').trim() === provenanceMaterialFilter;
      return matchesSource && matchesMaterial;
    });
  }, [quizResult, provenanceSourceFilter, provenanceMaterialFilter]);

  // Difficulty adjustment
  const adjustDifficulty = (key: DifficultyLevel, delta: number) => {
    const newDist = { ...difficultyDist };
    const newVal = Math.max(0, Math.min(100, newDist[key] + delta));
    const diff = newVal - newDist[key];
    newDist[key] = newVal;

    // Redistribute to maintain sum = 100
    // SAFETY: trusted internal value already conforms to the asserted type.
    const others = Object.keys(newDist).filter(k => k !== key) as DifficultyLevel[];
    const othersTotal = others.reduce((s, k) => s + newDist[k], 0);
    if (othersTotal > 0) {
      for (const k of others) {
        newDist[k] = Math.max(0, Math.round(newDist[k] - (diff * newDist[k]) / othersTotal));
      }
    }

    // Fix rounding
    const total = Object.values(newDist).reduce((s, v) => s + v, 0);
    if (total !== 100) {
      const largest = others.reduce((a, b) => (newDist[a] >= newDist[b] ? a : b));
      newDist[largest] += 100 - total;
    }

    setDifficultyDist(newDist);
  };

  const toggleTopic = (topic: string) => {
    setSelectedTopics(prev => {
      if (prev.includes(topic)) return prev.filter(t => t !== topic);
      const next = addQuizTopic(prev, topic);
      if (next === prev) {
        toast.error(`Choose no more than ${MAX_TOPICS_LIMIT} topics.`);
      }
      return next;
    });
    // Remove from exclude if added
    setExcludeTopics(prev => prev.filter(t => t !== topic));
  };

  const toggleExclude = (topic: string) => {
    setExcludeTopics(prev =>
      prev.includes(topic) ? prev.filter(t => t !== topic) : [...prev, topic]
    );
    // Remove from selected if excluded
    setSelectedTopics(prev => prev.filter(t => t !== topic));
  };

  const toggleType = (type: QuestionType) => {
    setSelectedTypes(prev => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter(t => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const toggleBloom = (level: BloomLevel) => {
    setSelectedBlooms(prev => {
      if (prev.includes(level)) {
        return prev.length > 1 ? prev.filter(l => l !== level) : prev;
      }
      return [...prev, level];
    });
  };

  const buildRequest = (): QuizGenerationRequest => {
    // Determine effective topics, filtering out excluded ones
    let effectiveTopics = selectedTopics.length > 0
      ? selectedTopics.filter(t => !excludeTopics.includes(t))
      : Object.values(mergedAvailableTopics).flat().filter(t => !excludeTopics.includes(t)).slice(0, 3);

    // Hard cap topics to stay within LLM token budget
    if (effectiveTopics.length > MAX_TOPICS_LIMIT) {
      effectiveTopics = effectiveTopics.slice(0, MAX_TOPICS_LIMIT);
    }

    // Hard cap questions
    const clampedQuestions = Math.min(numQuestions, MAX_QUESTIONS_LIMIT);

    return {
      ...buildQuizRequestBasics(effectiveTopics, selectedGrade, clampedQuestions, quizTitle),
      questionTypes: selectedTypes,
      includeGraphs,
      difficultyDistribution: difficultyDist,
      bloomLevels: selectedBlooms,
      excludeTopics,
      classSectionId: selectedClassId,
      className: selectedClassName,
      preferImportedTopics: rolloutFlags.quizEnabled && selectedTopics.length === 0,
    };
  };

  const persistActiveTask = useCallback((taskId: string, request: QuizGenerationRequest) => {
    const payload: PersistedQuizTask = {
      taskId,
      request,
      createdAt: new Date().toISOString(),
      ownerUid: currentUser?.uid,
    };
    try {
      sessionStorage.setItem(QUIZ_TASK_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Non-blocking: resume still works while modal remains open.
    }
  }, [currentUser]);

  const clearPersistedTask = useCallback(() => {
    try {
      sessionStorage.removeItem(QUIZ_TASK_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const applyTaskProgress = useCallback((status: AsyncTaskStatusResponse) => {
    const mappedPercent = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          isNum(status.progressPercent)
            ? status.progressPercent
            : status.status === 'queued'
            ? 10
            : status.status === 'running'
            ? 65
            : status.status === 'completed'
            ? 100
            : status.status === 'cancelling'
            ? 95
            : 100,
        ),
      ),
    );

    setGenerationProgress((prev) => {
      // Backend emits coarse checkpoints (e.g., 30 -> 70 -> 92). Smooth between them
      // so long-running generations reflect forward progress instead of appearing stuck.
      let next = Math.max(prev, mappedPercent);

      if (status.status === 'running' && mappedPercent <= prev) {
        const stage = String(status.progressStage || '').toLowerCase();
        const stageCap = stage.includes('assembling') || stage.includes('final')
          ? 97
          : stage.includes('generating')
            ? 89
            : 95;
        next = Math.min(stageCap, prev + 1);
      }

      return next;
    });
    setGenerationStage(status.progressStage || status.status);
    setGenerationMessage(
      status.progressMessage ||
      (status.status === 'queued'
        ? 'Task queued for generation.'
        : status.status === 'running'
        ? 'Generating quiz in the background...'
        : status.status === 'completed'
        ? 'Generation complete.'
        : status.status === 'cancelling'
        ? 'Cancelling generation...'
        : 'Generation finished with an error.'),
    );
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (resumeAttemptedRef.current) {
      return;
    }
    resumeAttemptedRef.current = true;

    if (!currentUser) {
      clearPersistedTask();
      return;
    }

    let cancelled = false;
    const raw = sessionStorage.getItem(QUIZ_TASK_STORAGE_KEY);
    if (!raw) {
      return;
    }

    let persisted: PersistedQuizTask | null = null;
    try {
      // SAFETY: trusted internal value already conforms to the asserted type.
      persisted = JSON.parse(raw) as PersistedQuizTask;
    } catch {
      clearPersistedTask();
      return;
    }

    if (!persisted?.taskId) {
      clearPersistedTask();
      return;
    }

    if (persisted.ownerUid && persisted.ownerUid !== currentUser.uid) {
      clearPersistedTask();
      return;
    }

    setGenerating(true);
    setActiveTaskId(persisted.taskId);
    setError('');

    void apiService
      .waitForTaskResult(persisted.taskId, {
        timeoutMs: 240_000,
        pollIntervalMs: 1_500,
        onProgress: applyTaskProgress,
      })
      .then(async (task) => {
        if (cancelled) return;
        const payload = task.result;
        if (!isRecordValue(payload)) {
          throw new Error('Quiz generation completed without a valid result payload.');
        }
        const resultPayload = asPayload<QuizGenerationResponse>(payload);
        setQuizResult(resultPayload);
        setStep('results');
        setGenerationProgress(100);
        setGenerationStage('completed');
        setGenerationMessage('Generation complete.');
        setActiveTaskId(null);
        clearPersistedTask();
        try {
          await autoSaveGeneratedQuiz(resultPayload, persisted.request);
          toast.success('Quiz auto-saved to your library as draft.');
        } catch (saveErr) {
          toast.error(saveErr instanceof Error ? saveErr.message : 'Quiz generated but failed to save to library');
        }
      })
      .catch((err: Error) => {
        if (cancelled) return;

        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          // Auth can still be hydrating after a hard refresh; keep task persisted and retry once auth settles.
          resumeAttemptedRef.current = false;
          setGenerating(false);
          return;
        }

        setError(err instanceof Error ? err.message : 'Failed to resume quiz generation');
        setActiveTaskId(null);
        clearPersistedTask();
      })
      .finally(() => {
        if (!cancelled) {
          setGenerating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyTaskProgress, authLoading, clearPersistedTask, currentUser]);

  const handleBack = () => {
    if (generating) {
      setShowLeaveConfirm(true);
      return;
    }
    setStep('setup');
    setQuizResult(null);
    setError('');
    onBack();
  };

  const confirmLeave = () => {
    setShowLeaveConfirm(false);
    setStep('setup');
    setQuizResult(null);
    setError('');
    onBack();
  };

  const handlePreview = async () => {
    setError('');
    setPreviewing(true);
    setPreviewResult(null);
    try {
      const result = await apiService.previewQuiz(buildRequest());
      setPreviewResult(result);
      setStep('preview');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Preview generation failed');
    } finally {
      setPreviewing(false);
    }
  };

  const handleGenerate = async () => {
    onQuizGenerating?.();
    setError('');
    setGenerating(true);
    setViewingBankQuizId(null);
    setGenerationProgress(8);
    setGenerationStage('queued');
    setGenerationMessage('Submitting quiz generation task...');
    setQuizResult(null);
    const requestPayload = buildRequest();
    try {
      const result = await apiService.generateQuiz(requestPayload, {
        onTaskCreated: (taskId) => {
          setActiveTaskId(taskId);
          persistActiveTask(taskId, requestPayload);
          setGenerationProgress((prev) => Math.max(prev, 12));
          setGenerationStage('queued');
          setGenerationMessage('Task queued. Generation is running in the background.');
        },
        onProgress: (status) => {
          applyTaskProgress(status);
          if (status.taskId && status.taskId !== activeTaskId) {
            setActiveTaskId(status.taskId);
          }
        },
      });
      setQuizResult(result);
      setStep('results');
      setGenerationProgress(100);
      setGenerationStage('completed');
      setGenerationMessage('Generation complete.');
      setActiveTaskId(null);
      clearPersistedTask();
      try {
        await autoSaveGeneratedQuiz(result, requestPayload);
        toast.success('Quiz auto-saved to your library as draft.');
      } catch (saveErr) {
        toast.error(saveErr instanceof Error ? saveErr.message : 'Quiz generated but failed to save to library');
      }
      void apiService.reportImportGroundedFeedback({
        flow: 'quiz',
        status: 'success',
        classSectionId: requestPayload.classSectionId,
        className: requestPayload.className,
        metadata: {
          totalQuestions: result.metadata.totalQuestions,
          usedImportedTopics: Boolean(result.metadata.usedImportedTopics),
          importedTopicCount: result.metadata.importedTopicCount ?? 0,
          importGroundingEnabled: rolloutFlags.quizEnabled,
        },
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Quiz generation failed');
      setGenerationProgress(100);
      setGenerationStage('failed');
      setGenerationMessage('Generation failed.');
      setActiveTaskId(null);
      clearPersistedTask();
      void apiService.reportImportGroundedFeedback({
        flow: 'quiz',
        status: 'failed',
        classSectionId: requestPayload.classSectionId,
        className: requestPayload.className,
        metadata: {
          error: err instanceof Error ? err.message : 'Quiz generation failed',
          importGroundingEnabled: rolloutFlags.quizEnabled,
        },
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyQuiz = () => {
    if (!quizResult) return;
    const text = quizResult.questions.map((q, i) => {
      let out = `${i + 1}. [${q.difficulty.toUpperCase()}] [${q.bloomLevel}] (${q.points} pts)\n`;
      out += `   ${q.question}\n`;
      if (q.options) {
        out += q.options.map(o => `   ${o}`).join('\n') + '\n';
      }
      out += `   Answer: ${q.correctAnswer}\n`;
      out += `   Explanation: ${q.explanation}\n`;
      return out;
    }).join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportJSON = () => {
    if (!quizResult) return;
    const blob = new Blob([JSON.stringify(quizResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz_${selectedGrade.replace(/\s/g, '_')}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportWorksheet = async () => {
    if (!quizResult) return;
    try {
      const { createWorksheetPdf, downloadBlob } = await import('../utils/pdfExport');
      const quiz = buildGeneratedQuiz(quizResult);
      const pdf = await createWorksheetPdf({
        title: quiz.title,
        gradeLevel: quiz.gradeLevel,
        exportDate: new Date().toLocaleDateString('en-CA'),
        questions: quizResult.questions,
      });
      downloadBlob(pdf, `worksheet_${selectedGrade.replace(/\s/g, '_')}_${Date.now()}.pdf`);
    } catch (error) {
      console.error('[QuizMaker] worksheet export failed:', error);
      toast.error('Failed to create the worksheet. Please try again.');
    }
  };

  const handleSaveQuestion = async (edited: QuizQuestionGenerated) => {
    if (!quizResult) return;
    const questions = quizResult.questions.map((question) => (question === editingQuestion ? edited : question));
    const updatedQuiz: QuizGenerationResponse = {
      ...quizResult,
      questions,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
    };
    setQuizResult(updatedQuiz);
    setEditingQuestion(null);
    if (!savedQuizId || !currentUser) return;
    // The quiz is already stored, so publishing or assigning must use the edited version.
    try {
      const quizFields = buildGeneratedQuiz(updatedQuiz);
      const status = bankQuizzes.find((quiz) => quiz.id === savedQuizId)?.status ?? 'draft';
      await saveGeneratedQuiz(quizFields, currentUser.uid, { documentId: savedQuizId });
      if (status === 'published') await publishQuiz(savedQuizId);
      upsertBankQuiz({ ...quizFields, id: savedQuizId, teacherId: currentUser.uid, status });
      toast.success('Question updated.');
    } catch (error) {
      console.error('[QuizMaker] saving the edited question failed:', error);
      toast.error('The change is on screen but not saved. Use Save to try again.');
    }
  };

  const isFormValid = selectedTopics.length > 0 || Object.values(mergedAvailableTopics).flat().length > 0;

  // ─── Save / Publish / Assign Handlers ─────────────────────

  /** Convert API QuizGenerationResponse to a storable GeneratedQuiz shape */
  const buildGeneratedQuiz = (
    result: QuizGenerationResponse,
    sourceRequest?: QuizGenerationRequest,
  ): Omit<GeneratedQuiz, 'id'> => {
    const effectiveGrade = sourceRequest?.gradeLevel || selectedGrade;
    const effectiveTopics = sourceRequest?.topics || selectedTopics;

    const questions: AIQuizQuestion[] = result.questions.map((q, i) => {
      const question: AIQuizQuestion = {
        id: `q_${Date.now()}_${i}`,
        // SAFETY: trusted internal value already conforms to the asserted type.
        questionType: (q.questionType as AIQuizQuestion['questionType']) || 'identification',
        question: q.question,
        correctAnswer: q.correctAnswer,
        // SAFETY: trusted internal value already conforms to the asserted type.
        bloomLevel: (q.bloomLevel as AIQuizQuestion['bloomLevel']) || 'understand',
        // SAFETY: trusted internal value already conforms to the asserted type.
        difficulty: (q.difficulty as AIQuizQuestion['difficulty']) || 'medium',
        topic: q.topic,
        subject: effectiveGrade,
        points: q.points,
        explanation: q.explanation,
      };
      if (q.options) question.options = q.options;
      return question;
    });

    return {
      title: sourceRequest?.title || resolveQuizTitle(quizTitle, effectiveGrade, effectiveTopics),
      gradeLevel: effectiveGrade,
      questions,
      totalPoints: result.totalPoints,
      metadata: {
        topicsCovered: Object.keys(result.metadata.topicsCovered),
        difficultyBreakdown: {
          easy: result.metadata.difficultyBreakdown['easy'] ?? 0,
          medium: result.metadata.difficultyBreakdown['medium'] ?? 0,
          hard: result.metadata.difficultyBreakdown['hard'] ?? 0,
        },
        bloomDistribution: result.metadata.bloomTaxonomyDistribution,
        questionTypeBreakdown: result.metadata.questionTypeBreakdown,
        supplementalPurpose: result.metadata.supplementalPurpose,
        recommendedTeacherActions: result.metadata.recommendedTeacherActions ?? [],
        generatedAt: new Date().toISOString(),
        generatedBy: 'teacher_generated',
      },
      status: 'draft',
      source: 'teacher_generated',
    };
  };

  const upsertBankQuiz = useCallback((quiz: GeneratedQuiz) => {
    setBankQuizzes((prev) => [quiz, ...prev.filter((existing) => existing.id !== quiz.id)]);
  }, []);

  async function autoSaveGeneratedQuiz(
    result: QuizGenerationResponse,
    sourceRequest: QuizGenerationRequest,
  ): Promise<string | null> {
    if (!currentUser) {
      return null;
    }

    const quizData = buildGeneratedQuiz(result, sourceRequest);
    const id = await saveGeneratedQuiz(
      quizData,
      currentUser.uid,
      savedQuizId ? { documentId: savedQuizId } : undefined,
    );
    setSavedQuizId(id);
    // SAFETY: trusted internal value already conforms to the asserted type.
    upsertBankQuiz({
      id,
      ...quizData,
      teacherId: currentUser.uid,
    } as GeneratedQuiz);
    return id;
  }

  const handleSaveToLibrary = async () => {
    if (!quizResult) {
      toast.error('No quiz to save. Generate a quiz first.');
      return;
    }
    if (!currentUser) {
      toast.error('You must be signed in to save quizzes.');
      return;
    }
    setSaving(true);
    try {
      const quizData = buildGeneratedQuiz(quizResult);
      const id = await saveGeneratedQuiz(
        quizData,
        currentUser.uid,
        savedQuizId ? { documentId: savedQuizId } : undefined,
      );
      setSavedQuizId(id);
      // SAFETY: trusted internal value already conforms to the asserted type.
      upsertBankQuiz({
        id,
        ...quizData,
        teacherId: currentUser.uid,
      } as GeneratedQuiz);
      toast.success('Quiz saved to your library!');
      onQuizSaved?.(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save quiz');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!savedQuizId) return;
    setPublishing(true);
    try {
      await publishQuiz(savedQuizId);
      setBankQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === savedQuizId
            ? { ...quiz, status: 'published' }
            : quiz,
        ),
      );
      toast.success('Quiz published to Quiz Bank!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish quiz');
    } finally {
      setPublishing(false);
    }
  };

  const handleOpenAssign = async (quizId?: string) => {
    const id = quizId ?? savedQuizId;
    if (!id) {
      toast.error('Save the quiz first before assigning.');
      return;
    }
    setBankAssignQuizId(id);
    setShowAssignModal(true);
    setStudents([]);
    setStudentsLoaded(false);
    setSelectedStudentId(null);
    setStudentSearch('');
  };

  useEffect(() => {
    if (!showAssignModal) return;
    let cancelled = false;
    setStudents([]);
    setStudentsLoaded(false);
    if (!currentUser) {
      setStudentsLoading(false);
      return () => { cancelled = true; };
    }
    setStudentsLoading(true);
    void getStudentsByTeacherWithPhotos(currentUser.uid)
      .then((freshStudents) => {
        if (!cancelled) {
          setStudents(freshStudents);
          setStudentsLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStudents([]);
          setStudentsLoaded(false);
          toast.error('Failed to load students');
        }
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });
    return () => { cancelled = true; };
  }, [showAssignModal, currentUser]);

  const handleAssign = async () => {
    const quizId = bankAssignQuizId ?? savedQuizId;
    const selectedStudent = students.find((student) => student.id === selectedStudentId);
    if (!studentsLoaded || !selectedStudentId || !quizId || !currentUser || selectedStudent?.hasRegisteredAccount !== true) return;
    setAssigning(true);
    try {
      await assignQuizToStudent(quizId, selectedStudentId, currentUser.uid);
      setBankQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === quizId
            ? {
                ...quiz,
                status: 'assigned',
                metadata: {
                  ...quiz.metadata,
                  assignedTo: selectedStudentId,
                },
              }
            : quiz,
        ),
      );
      toast.success('Quiz assigned to student!');
      setShowAssignModal(false);
      setBankAssignQuizId(null);
      // Refresh bank if open
      if (activeTab === 'bank') loadBankQuizzes();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign quiz');
    } finally {
      setAssigning(false);
    }
  };

  // ─── Quiz Bank Loader ─────────────────────────────────────

  const loadBankQuizzes = useCallback(async () => {
    if (!currentUser) return;
    setBankLoading(true);
    try {
      const quizzes = await fetchQuizzesByTeacher(currentUser.uid);
      setBankQuizzes(quizzes);
    } catch {
      toast.error('Failed to load quiz bank');
    } finally {
      setBankLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (activeTab === 'bank') loadBankQuizzes();
  }, [activeTab, loadBankQuizzes]);

  const [pendingDeleteQuizId, setPendingDeleteQuizId] = useState<string | null>(null);

  const handleDeleteBankQuiz = async (quizId: string) => {
    try {
      await deleteGeneratedQuiz(quizId);
      setBankQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      toast.success('Quiz deleted');
    } catch {
      toast.error('Failed to delete quiz');
    }
  };

  const filteredStudents = students.filter(
    (s) => s.name.toLowerCase().includes(studentSearch.toLowerCase()) || s.email.toLowerCase().includes(studentSearch.toLowerCase()),
  );

  const filteredBankQuizzes = bankFilter === 'all' ? bankQuizzes : bankQuizzes.filter((q) => q.status === bankFilter);

  const mapBankQuizToGenerationResponse = (quiz: GeneratedQuiz): QuizGenerationResponse => {
    const topicsCovered = (quiz.metadata.topicsCovered || []).reduce<Record<string, number>>((acc, topic) => {
      acc[topic] = (acc[topic] || 0) + 1;
      return acc;
    }, {});

    return {
      questions: quiz.questions.map((question) => ({
        questionType: question.questionType,
        question: question.question,
        correctAnswer: question.correctAnswer,
        options: question.options ?? null,
        bloomLevel: question.bloomLevel,
        difficulty: question.difficulty,
        topic: question.topic,
        points: question.points,
        explanation: question.explanation,
      })),
      totalPoints: quiz.totalPoints,
      metadata: {
        topicsCovered,
        difficultyBreakdown: quiz.metadata.difficultyBreakdown,
        bloomTaxonomyDistribution: quiz.metadata.bloomDistribution,
        questionTypeBreakdown: quiz.metadata.questionTypeBreakdown,
        gradeLevel: quiz.gradeLevel,
        totalQuestions: quiz.questions.length,
        includesGraphQuestions: false,
        supplementalPurpose: quiz.metadata.supplementalPurpose,
        bloomTaxonomyRationale: 'Loaded from saved quiz bank entry.',
        recommendedTeacherActions: quiz.metadata.recommendedTeacherActions || [],
      },
    };
  };

  const handleViewBankQuiz = (quiz: GeneratedQuiz) => {
    setSavedQuizId(quiz.id);
    setQuizResult(mapBankQuizToGenerationResponse(quiz));
    setPreviewResult(null);
    setViewingBankQuizId(quiz.id);
    setProvenanceSourceFilter('all');
    setProvenanceMaterialFilter('all');
    setExpandedQuestion(null);
    setStep('results');
    setActiveTab('create');
  };

  const openQuizPreview = (quiz: GeneratedQuiz) => {
    setPreviewQuiz({
      id: quiz.id,
      title: quiz.title,
      subject: quiz.gradeLevel,
      difficulty: 'Medium',
      questions: quiz.questions.length,
      duration: '10',
      xpReward: 0,
      type: 'challenge',
      completed: false,
      locked: false,
      loadedQuestions: quiz.questions,
      source: 'ai_generated',
      generatedQuizId: quiz.id,
    });
  };

  const openGeneratedPreview = () => {
    if (!quizResult) return;
    // SAFETY: buildGeneratedQuiz supplies the generated quiz fields required by the preview contract.
    openQuizPreview({
      id: savedQuizId || 'generated-preview',
      ...buildGeneratedQuiz(quizResult),
    } as GeneratedQuiz);
  };

  // ─── Render ────────────────────────────────────────────────

  const renderSection = (id: string, title: React.ReactNode, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = expandedSection === id;
    return (
      <div className="border border-[#dde3eb] rounded-xl overflow-hidden">
        <button
          onClick={() => setExpandedSection(isOpen ? null : id)}
          className="w-full flex items-center justify-between px-4 py-3 bg-[#edf1f7] hover:bg-[#dde3eb] transition-colors"
        >
          <div className="flex items-center gap-2 font-semibold text-[#0a1628]">
            {icon}
            {title}
          </div>
          {isOpen ? <ChevronUp size={18} className="text-slate-500" /> : <ChevronDown size={18} className="text-slate-500" />}
        </button>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="p-4">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const BLOOM_BADGE_COLORS = {
    remember: 'bg-sky-100 text-sky-700 border-sky-300',
    understand: 'bg-rose-100 text-rose-700 border-rose-300',
    apply: 'bg-emerald-100 text-emerald-700 border-emerald-300',
    analyze: 'bg-rose-100 text-rose-700 border-rose-300',
  };

  const BLOOM_COLORS = {
    remember: { badge: 'border-purple-200 text-purple-700 bg-purple-50', card: 'from-[#a855f7] to-[#9333ea]', num: 'text-purple-700 bg-purple-100 border-purple-200' },
    understand: { badge: 'border-blue-200 text-blue-700 bg-blue-50', card: 'from-[#3b82f6] to-[#2563eb]', num: 'text-blue-700 bg-blue-100 border-blue-200' },
    apply: { badge: 'border-amber-200 text-amber-700 bg-amber-50', card: 'from-[#f59e0b] to-[#d97706]', num: 'text-amber-700 bg-amber-100 border-amber-200' },
    analyze: { badge: 'border-orange-200 text-orange-700 bg-orange-50', card: 'from-[#f97316] to-[#ea580c]', num: 'text-orange-700 bg-orange-100 border-orange-200' },
    evaluate: { badge: 'border-rose-200 text-rose-700 bg-rose-50', card: 'from-[#f43f5e] to-[#e11d48]', num: 'text-rose-700 bg-rose-100 border-rose-200' },
    create: { badge: 'border-emerald-200 text-emerald-700 bg-emerald-50', card: 'from-[#10b981] to-[#059669]', num: 'text-emerald-700 bg-emerald-100 border-emerald-200' },
  };

  const renderQuestionCard = (q: QuizQuestionGenerated, index: number, showAnswer: boolean) => {
    const isExpanded = expandedQuestion === index;
    const bloomKeyRaw = q.bloomLevel?.toLowerCase();
    // SAFETY: the in-check proves membership; non-members fall back to 'remember'.
    const bloom = BLOOM_COLORS[bloomKeyRaw && bloomKeyRaw in BLOOM_COLORS ? bloomKeyRaw as keyof typeof BLOOM_COLORS : 'remember'];
    const hoverBorder = q.bloomLevel?.toLowerCase() === 'remember' ? 'hover:border-purple-200'
      : q.bloomLevel?.toLowerCase() === 'understand' ? 'hover:border-blue-200'
      : q.bloomLevel?.toLowerCase() === 'apply' ? 'hover:border-amber-200'
      : 'hover:border-slate-200';
    return (
      <motion.div
        key={index}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.05 }}
        className={`border border-[#e2e8f0] rounded-xl sm:rounded-[20px] overflow-hidden bg-white shadow-xs sm:shadow-sm hover:shadow-md ${hoverBorder} transition-all duration-300`}
      >
        {/* Header row — always visible */}
        <div
          className="p-3.5 sm:p-5 md:p-6 flex justify-between items-start cursor-pointer hover:bg-slate-50/50 transition-colors gap-2"
          onClick={() => setExpandedQuestion(isExpanded ? null : index)}
        >
          <div className="space-y-2 sm:space-y-3 flex-1 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap mb-1">
              {/* Q-number badge */}
              <span className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br ${bloom.card} text-white flex items-center justify-center font-bold text-xs sm:text-[13px] shadow-xs shrink-0`}>
                Q{index + 1}
              </span>
              {/* Bloom badge */}
              <span className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md border text-[9px] sm:text-[10px] font-bold uppercase tracking-wider shadow-xs ${bloom.badge}`}>
                {q.bloomLevel}
              </span>
              {/* Difficulty badge */}
              <span className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md border text-[9px] sm:text-[10px] font-bold uppercase tracking-wider shadow-xs ${
                q.difficulty === 'easy' ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                : q.difficulty === 'hard' ? 'border-rose-200 text-rose-700 bg-rose-50'
                : 'border-amber-200 text-amber-700 bg-amber-50'
              }`}>
                {q.difficulty}
              </span>
              {/* Points */}
              <span className="text-[11px] sm:text-[12px] font-bold text-[#64748b] bg-slate-100 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md">{q.points} pts</span>
              {/* Topic */}
              {q.topic && (
                <span className="text-[11px] sm:text-[12px] font-semibold text-[#64748b] px-2 py-0.5 sm:py-1 hidden sm:inline-block border-l border-slate-200 truncate max-w-[200px]">{q.topic}</span>
              )}
            </div>
            <p className="text-xs sm:text-sm md:text-[15px] font-bold text-[#1e293b] pr-2 sm:pr-4 leading-snug sm:leading-relaxed break-words"><MathText>{q.question}</MathText></p>
          </div>
          <div className="flex flex-col items-end justify-between h-full gap-2 sm:gap-4 shrink-0 mt-0.5 sm:mt-1">
            <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest hidden sm:block border shadow-xs ${bloom.badge}`}>
              {q.bloomLevel}
            </span>
            <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-slate-50 flex items-center justify-center border border-slate-200 mt-1">
              {isExpanded ? <ChevronUp size={14} className="text-[#64748b] transition-transform duration-300" /> : <ChevronDown size={14} className="text-[#64748b]" />}
            </div>
          </div>
        </div>

        {/* Expanded content */}
        {editingQuestion === q && (
          <QuestionEditor question={q} onSave={(edited) => void handleSaveQuestion(edited)} onCancel={() => setEditingQuestion(null)} />
        )}
        <AnimatePresence>
          {isExpanded && editingQuestion !== q && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="p-3.5 sm:p-5 md:p-6 pt-0 bg-white">
                <div className="h-px w-full bg-gradient-to-r from-transparent via-[#e2e8f0] to-transparent mb-3.5 sm:mb-6" />

                {/* Options */}
                {q.options && (
                  <div className="mb-4 sm:mb-6">
                    <p className="text-[11px] sm:text-[13px] font-bold text-[#64748b] mb-2 sm:mb-3 uppercase tracking-wider">Options:</p>
                    <div className="space-y-2 sm:space-y-3">
                      {q.options.map((opt, oi) => {
                        const isCorrect = showAnswer && opt.includes(q.correctAnswer);
                        return (
                          <div key={oi} className={`rounded-lg sm:rounded-[12px] p-2.5 sm:p-4 pr-10 sm:pr-12 text-xs sm:text-[14px] font-medium transition-all cursor-pointer relative overflow-hidden ${
                            isCorrect
                              ? 'bg-gradient-to-r from-emerald-50 to-emerald-100/30 border-2 border-emerald-400 text-emerald-800 font-bold shadow-xs'
                              : 'bg-white border border-[#e2e8f0] text-[#475569] hover:border-[#a855f7] hover:shadow-[0_2px_8px_rgba(168,85,247,0.1)]'
                          }`}>
                            {isCorrect && <div className="absolute left-0 top-0 w-1 h-full bg-emerald-500" />}
                            <span className={isCorrect ? 'pl-2' : ''}><MathText>{opt}</MathText></span>
                            {isCorrect && (
                              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs absolute right-3 sm:right-4 top-1/2 -translate-y-1/2">
                                <Check size={12} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Answer + Explanation side by side */}
                {showAnswer && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-4 mb-3.5 sm:mb-5">
                    <div className="bg-emerald-50/80 border border-emerald-200/60 rounded-xl sm:rounded-[16px] p-3 sm:p-5 shadow-xs">
                      <p className="text-[10px] sm:text-[11px] font-bold text-emerald-700 uppercase tracking-wider mb-1 sm:mb-2 flex items-center gap-1.5">
                        <CheckCircle2 size={13} /> Correct Answer
                      </p>
                      <p className="text-sm sm:text-[16px] font-bold text-[#1e293b]">{q.correctAnswer}</p>
                    </div>
                    <div className="bg-purple-50/80 border border-purple-200/60 rounded-xl sm:rounded-[16px] p-3 sm:p-5 shadow-xs">
                      <p className="text-[10px] sm:text-[11px] font-bold text-purple-700 uppercase tracking-wider mb-1 sm:mb-2 flex items-center gap-1.5">
                        <Sparkles size={13} /> AI Explanation
                      </p>
                      <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed font-medium"><AiText inline>{q.explanation}</AiText></p>
                    </div>
                  </div>
                )}

                {/* Footer metadata */}
                <div className="flex flex-wrap gap-3 sm:gap-6 text-[11px] sm:text-[12px] font-medium text-[#64748b] mt-3 sm:mt-5 pt-3 sm:pt-4 border-t border-slate-100">
                  <span className="flex items-center gap-1.5"><FileText size={13} /> <strong className="text-[#1e293b]">Type:</strong> {recordGet(QUESTION_TYPE_LABELS, q.questionType)?.label || q.questionType}</span>
                  <span className="flex items-center gap-1.5"><Brain size={13} /> <strong className="text-[#1e293b]">Bloom:</strong> {q.bloomLevel}</span>
                  <button
                    type="button"
                    aria-label={`Edit question ${index + 1}`}
                    onClick={() => setEditingQuestion(q)}
                    className="flex items-center gap-1.5 pointer-coarse:min-h-11 ml-auto font-bold text-violet-700 hover:text-violet-900"
                  >
                    <Pencil size={13} /> Edit question
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  };

  const content = (
    <div className="w-full h-full flex flex-col overflow-y-auto bg-gradient-to-br from-[#eef2ff] via-[#f5f3ff] to-[#fff7ed]">
      <div className="w-full px-3.5 sm:px-6 xl:px-8 pt-2.5 sm:pt-3 pb-2 sm:pb-4">
        {/* ─── TAB TOGGLES ─── */}
        <div data-tour="quiz-tabs" className="flex items-center gap-1 bg-white/50 backdrop-blur-md p-1 sm:p-1.5 rounded-full border border-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] w-full sm:w-max">
          <button
            onClick={() => setActiveTab('create')}
            className={`flex-1 sm:flex-initial justify-center px-3.5 sm:px-6 py-1.5 sm:py-2 pointer-coarse:min-h-12 rounded-full text-xs sm:text-[13px] font-bold flex items-center gap-1.5 sm:gap-2 transition-all duration-300 ease-out ${
              activeTab === 'create'
                ? 'bg-white text-[#a855f7] shadow-[0_2px_8px_rgba(168,85,247,0.15)] scale-100'
                : 'bg-transparent text-[#64748b] hover:text-[#1e293b] hover:bg-white/60 scale-95 hover:scale-100'
            }`}
          >
            <Wand2 size={15} /> Create Quiz
          </button>
          <button
            onClick={() => setActiveTab('bank')}
            className={`flex-1 sm:flex-initial justify-center px-3.5 sm:px-6 py-1.5 sm:py-2 pointer-coarse:min-h-12 rounded-full text-xs sm:text-[13px] font-bold flex items-center gap-1.5 sm:gap-2 transition-all duration-300 ease-out ${
              activeTab === 'bank'
                ? 'bg-white text-[#a855f7] shadow-[0_2px_8px_rgba(168,85,247,0.15)] scale-100'
                : 'bg-transparent text-[#64748b] hover:text-[#1e293b] hover:bg-white/60 scale-95 hover:scale-100'
            }`}
          >
            <Library size={15} /> Quiz Bank
          </button>
        </div>
      </div>

      {/* ─── MAIN CONTENT ─── */}
      <div className="w-full px-3.5 sm:px-6 xl:px-8 pb-28 sm:pb-32 lg:pb-8 flex-1">

          {/* ─── QUIZ BANK TAB ─── */}
          {activeTab === 'bank' && (
            <div className="w-full space-y-4 sm:space-y-6">
              <p className="text-xs text-slate-600">Quizzes are for registered students only. Use Preview quiz to take one yourself without saving progress or earning XP.</p>
              {/* Bank Filters */}
              <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto pb-2 border-b border-[#e2e8f0] mb-4 sm:mb-6" style={{scrollbarWidth:'none'}}>
                {(['all', 'draft', 'published', 'assigned', 'completed'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setBankFilter(f)}
                    className={`px-3.5 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-[13px] font-bold rounded-full whitespace-nowrap transition-all duration-300 mb-1 capitalize ${
                      bankFilter === f
                        ? 'bg-purple-50 text-[#9333ea] border border-purple-200 shadow-[0_2px_8px_rgba(168,85,247,0.15)] hover:scale-105'
                        : 'bg-white/80 text-[#64748b] border border-white hover:border-[#e2e8f0] hover:bg-white shadow-xs hover:shadow-sm hover:-translate-y-0.5'
                    }`}
                  >
                    {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>


              {bankLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 size={24} className="animate-spin text-sky-500" />
                  <span className="ml-2 text-sm text-[#5a6578]">Loading quiz bank…</span>
                </div>
              ) : filteredBankQuizzes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Library size={36} className="mb-3" />
                  <p className="font-medium text-sm sm:text-base">No quizzes found</p>
                  <p className="text-xs mt-1">Generate your first quiz in the Create tab</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                  {filteredBankQuizzes.map((q) => (
                    <motion.div
                      key={q.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleViewBankQuiz(q)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleViewBankQuiz(q);
                        }
                      }}
                      className={`relative bg-white/80 backdrop-blur-md rounded-xl sm:rounded-[20px] p-3.5 sm:p-5 md:p-6 shadow-xs sm:shadow-sm border flex flex-col group hover:-translate-y-0.5 transition-all duration-300 cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a855f7] ${
                        q.status === 'assigned' || q.status === 'published'
                          ? 'border-white hover:border-purple-100 hover:shadow-[0_8px_24px_rgba(168,85,247,0.1)]'
                          : 'border-white hover:border-slate-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)]'
                      }`}
                    >
                      {/* Left accent bar */}
                      <div className={`absolute top-0 left-0 w-1 sm:w-1.5 h-full transition-colors duration-300 ${
                        q.status === 'assigned' || q.status === 'published'
                          ? 'bg-purple-300 group-hover:bg-[#a855f7]'
                          : 'bg-slate-200 group-hover:bg-slate-400'
                      }`} />

                      {/* Header */}
                      <div className="flex justify-between items-start mb-2.5 sm:mb-4 gap-2 sm:gap-4 pl-2 sm:pl-3">
                        <h3 className={`font-bold text-xs sm:text-[15px] text-[#1e293b] leading-snug transition-colors ${
                          q.status === 'assigned' || q.status === 'published'
                            ? 'group-hover:text-[#9333ea]'
                            : 'group-hover:text-slate-700'
                        }`}>{q.title}</h3>
                        <span className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-[6px] text-[9px] sm:text-[10px] font-bold uppercase tracking-wider shrink-0 shadow-xs ${STATUS_COLORS[q.status]}`}>
                          {q.status}
                        </span>
                      </div>

                      {/* Topic tags */}
                      <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-3 sm:mb-5 pl-2 sm:pl-3">
                        {q.metadata.topicsCovered.slice(0, 3).map((t) => (
                          <span key={t} className="px-2 py-0.5 sm:px-2.5 sm:py-1 bg-[#f8fafc] text-slate-600 text-[10px] sm:text-[11px] font-medium rounded-md border border-slate-200 group-hover:border-slate-300 transition-colors">{t}</span>
                        ))}
                      </div>

                      {/* Stats row */}
                      <div className="flex items-center gap-3 sm:gap-5 text-xs sm:text-[13px] text-[#64748b] font-medium mb-3 sm:mb-6 pl-2 sm:pl-3">
                        <span className="flex items-center gap-1 sm:gap-1.5"><HelpCircle size={13} /> {q.questions.length} questions</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><Award size={13} /> {q.totalPoints} pts</span>
                        <span className="flex items-center gap-1.5"><Users size={13} /> {q.gradeLevel}</span>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-auto pt-3 sm:pt-5 border-t border-[#f1f5f9] pl-2 sm:pl-3">
                        <button
                          onClick={(e) => { e.stopPropagation(); openQuizPreview(q); }}
                          className="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-[13px] font-bold text-[#9333ea] hover:text-[#7e22ce] transition-colors bg-purple-50 border border-purple-200 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full"
                        >
                          <Eye size={13} /> Preview quiz
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleViewBankQuiz(q); }}
                          className="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-[13px] font-semibold text-[#64748b] hover:text-[#1e293b] transition-colors bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-xs"
                        >
                          <Eye size={13} /> View
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleOpenAssign(q.id); }}
                          className="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-[13px] font-bold text-[#a855f7] hover:text-[#9333ea] transition-colors"
                        >
                          <Send size={13} /> Assign
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); setPendingDeleteQuizId(q.id); }}
                          className="flex items-center gap-1 sm:gap-1.5 text-xs sm:text-[13px] font-semibold text-rose-500 hover:text-rose-700 transition-colors ml-auto opacity-60 group-hover:opacity-100"
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ═══ CREATE QUIZ TAB ═══ */}
          {activeTab === 'create' && (<>

          {/* Error Banner */}
          {error && (
            <div className="w-full pt-2 sm:pt-4">
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-red-50 border border-red-200 rounded-xl p-3 sm:p-4 flex items-start gap-2.5 sm:gap-3"
              >
                <AlertCircle size={18} className="text-red-500 flex-shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <p className="text-red-800 font-medium">Error</p>
                  <p className="text-red-600">{error}</p>
                </div>
                <button onClick={() => setError('')} aria-label="Dismiss error" className="ml-auto p-1 rounded-lg">
                  <X size={14} className="text-red-400" />
                </button>
              </motion.div>
            </div>
          )}

          {/* Generating Banner */}
          {generating && (
            <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 md:p-8">
              <div className="bg-white p-4 sm:p-8 rounded-xl sm:rounded-[16px] shadow-sm border border-[#e2e8f0] w-full max-w-3xl">
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <h3 className="text-sm sm:text-[16px] font-bold text-[#1e293b] flex items-center gap-2 sm:gap-3">
                    <Loader2 size={18} className="animate-spin text-[#a855f7]" />
                    Generating Quiz in Background
                  </h3>
                  <span className="text-xs sm:text-[14px] font-extrabold text-[#9333ea]">{generationProgress}%</span>
                </div>
                <div className="w-full bg-slate-100 h-2 sm:h-2.5 rounded-full overflow-hidden mb-4 sm:mb-6">
                  <motion.div
                    animate={{ width: `${generationProgress}%` }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="bg-gradient-to-r from-sky-400 via-indigo-500 to-purple-500 h-full rounded-full"
                  />
                </div>
                <div className="text-xs sm:text-[13px] text-[#64748b]">
                  <p className="font-medium text-[#475569] mb-1">Stage: <span className="font-bold text-[#1e293b] capitalize">{generationStage.replace(/_/g, ' ')}</span></p>
                  <p>{generationMessage}</p>
                  {activeTaskId && <p className="text-[10px] sm:text-[11px] mt-2 sm:mt-3 opacity-60 font-mono">Task ID: {activeTaskId}</p>}
                </div>
              </div>
              <p className="mt-6 sm:mt-8 text-xs sm:text-[14px] font-medium text-[#64748b] flex items-center gap-2 animate-pulse">
                <Loader2 size={15} className="animate-spin" /> Generating quiz... Please wait.
              </p>
            </div>
          )}

          {/* WIZARD STEPPER */}
          {!generating && step !== 'results' && (
            <div data-tour="quiz-stepper" className="w-full mb-3 sm:mb-6">
              <div className="flex items-center justify-between bg-white/80 backdrop-blur-[12px] rounded-xl sm:rounded-2xl border border-white shadow-[0_4px_16px_rgba(0,0,0,0.03)] p-1 sm:p-1.5 overflow-x-auto no-scrollbar gap-1">
                {[
                  { id: 'setup', label: 'Setup' },
                  { id: 'topics', label: 'Topics' },
                  { id: 'style', label: 'Question Style' },
                  { id: 'preview', label: 'Preview' },
                ].map((s, idx) => {
                  const WIZARD_STEPS = ['setup', 'topics', 'style', 'preview'];
                  const currentIdx = WIZARD_STEPS.indexOf(step);
                  const isCompleted = currentIdx > idx;
                  const isCurrent = currentIdx === idx;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-center gap-1 sm:gap-2 py-1.5 sm:py-2.5 px-2 sm:px-4 rounded-lg sm:rounded-xl transition-all duration-500 ${
                        isCurrent
                          ? 'flex-1 min-w-0 bg-purple-50/80 shadow-[0_1px_3px_rgba(168,85,247,0.1)]'
                          : isCompleted
                          ? 'flex-none sm:flex-1 bg-transparent'
                          : 'flex-none sm:flex-1 bg-transparent opacity-60'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[10px] sm:text-[12px] font-bold shrink-0 ${
                          isCurrent
                            ? 'bg-gradient-to-br from-[#a855f7] to-[#9333ea] text-white shadow-xs'
                            : isCompleted
                            ? 'bg-emerald-500 text-white shadow-xs'
                            : 'bg-slate-100 text-[#64748b]'
                        }`}
                      >
                        {isCompleted ? <Check size={12} strokeWidth={3} /> : idx + 1}
                      </div>
                      <span
                        className={`text-[11px] sm:text-[13px] font-bold whitespace-nowrap ${
                          isCurrent
                            ? 'text-[#9333ea] inline'
                            : isCompleted
                            ? 'text-[#1e293b] hidden sm:inline truncate'
                            : 'text-[#64748b] hidden sm:inline truncate'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── STEP: SETUP ─── */}
          {step === 'setup' && !generating && (
            <div className="w-full flex-1 space-y-3 sm:space-y-5 pb-16 sm:pb-8">

              {/* Collapsible Info Banner */}
              <div data-tour="quiz-guidelines" className="bg-gradient-to-r from-purple-50/80 to-indigo-50/80 backdrop-blur-sm border border-purple-100/60 rounded-[14px] overflow-hidden shadow-xs transition-all duration-200">
                <button
                  type="button"
                  onClick={() => setShowInfoBanner((prev) => !prev)}
                  className="w-full p-3 sm:p-3.5 flex items-center justify-between gap-3 text-left hover:bg-purple-100/40 transition-colors cursor-pointer group"
                  aria-expanded={showInfoBanner}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="bg-white p-1.5 rounded-full shadow-xs shrink-0 text-[#9333ea] group-hover:scale-105 transition-transform">
                      <Info size={15} />
                    </div>
                    <span className="text-xs sm:text-[13px] font-semibold text-[#475569] group-hover:text-[#9333ea] transition-colors truncate">
                      Assessment Guidelines & Limits
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[#9333ea] text-xs font-medium">
                    <span className="hidden sm:inline text-[11px] text-[#64748b]">{showInfoBanner ? 'Hide details' : 'Show details'}</span>
                    {showInfoBanner ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                <AnimatePresence>
                  {showInfoBanner && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-3.5 pt-1 border-t border-purple-100/50">
                        <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed">
                          This quiz maker generates <span className="font-bold text-[#9333ea]">supplemental assessments</span> to support classroom instruction. Questions follow Bloom's Taxonomy for comprehensive skill evaluation. Generation limit: up to {MAX_QUESTIONS_LIMIT} questions and {MAX_TOPICS_LIMIT} topics per quiz.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Basic Settings Card */}
              <div data-tour="quiz-setup" className="bg-white/80 backdrop-blur-[12px] rounded-[16px] border border-white shadow-[0_4px_16px_rgba(0,0,0,0.03)] overflow-hidden hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] transition-all duration-300">
                <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-b border-[#f1f5f9] bg-white/50">
                  <h3 className="text-[10.5px] sm:text-[11px] font-bold text-[#64748b] uppercase tracking-wider">Basic Settings</h3>
                </div>
                <div className="p-3.5 sm:p-5 flex flex-col md:flex-row gap-3 sm:gap-6">
                  <div className="flex-1 group">
                    <label htmlFor="quiz-title" className="text-xs sm:text-[13px] font-semibold text-[#1e293b] mb-1.5 block">Quiz title</label>
                    <input id="quiz-title" type="text" value={quizTitle} maxLength={120} onChange={(event) => setQuizTitle(event.target.value)} placeholder="Enter a title (optional)" className="w-full bg-white border border-[#e2e8f0] text-[#475569] text-xs sm:text-[13px] rounded-xl px-3.5 py-2.5 h-[40px] sm:h-[42px]" />
                  </div>
                  {/* Grade Level */}
                  <div className="flex-1 group">
                    <label htmlFor="quiz-grade-level" className="text-xs sm:text-[13px] font-semibold text-[#1e293b] mb-1.5 block group-hover:text-[#a855f7] transition-colors">Grade level</label>
                    <div className="relative">
                      <select
                        id="quiz-grade-level"
                        value={selectedGrade}
                        onChange={e => setSelectedGrade(normalizeGradeLevel(e.target.value))}
                        className="appearance-none w-full bg-white border border-[#e2e8f0] hover:border-[#cbd5e1] text-[#475569] text-xs sm:text-[13px] font-medium rounded-xl px-3.5 py-2 sm:py-2.5 h-[40px] sm:h-[42px] outline-none focus:border-[#a855f7] focus:ring-2 focus:ring-[#a855f7]/10 cursor-pointer transition-all duration-200 shadow-xs pr-9"
                      >
                        {GRADE_LEVELS.map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                      <ChevronDown size={15} className="text-[#64748b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                  {/* Question Counter */}
                  <div className="flex-1 group">
                    <label htmlFor="quiz-num-questions" className="text-xs sm:text-[13px] font-semibold text-[#1e293b] mb-1.5 block group-hover:text-[#a855f7] transition-colors">Number of questions</label>
                    <div className="flex items-center bg-white border border-[#e2e8f0] rounded-xl overflow-hidden focus-within:border-[#a855f7] focus-within:ring-2 focus-within:ring-[#a855f7]/10 transition-all duration-200 h-[40px] sm:h-[42px] pointer-coarse:h-12 shadow-xs hover:border-[#cbd5e1]">
                      <button
                        onClick={() => setNumQuestions(Math.max(1, numQuestions - 1))}
                        className="w-10 sm:w-11 pointer-coarse:w-11 h-full flex items-center justify-center text-[#64748b] bg-slate-50 hover:bg-slate-100 hover:text-[#1e293b] transition-colors border-r border-[#e2e8f0] active:bg-slate-200"
                        aria-label="Decrease number of questions"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        id="quiz-num-questions"
                        type="number"
                        min={1}
                        max={MAX_QUESTIONS_LIMIT}
                        value={numQuestions}
                        onChange={e => setNumQuestions(Math.min(MAX_QUESTIONS_LIMIT, Math.max(1, parseInt(e.target.value) || 1)))}
                        className="flex-1 text-center font-bold text-sm sm:text-[15px] text-[#1e293b] border-none outline-none focus:ring-0 w-full h-full p-0"
                      />
                      <button
                        onClick={() => setNumQuestions(Math.min(MAX_QUESTIONS_LIMIT, numQuestions + 1))}
                        className="w-10 sm:w-11 pointer-coarse:w-11 h-full flex items-center justify-center text-[#64748b] bg-slate-50 hover:bg-slate-100 hover:text-[#1e293b] transition-colors border-l border-[#e2e8f0] active:bg-slate-200"
                        aria-label="Increase number of questions"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* In-Card Next Action Bar */}
                <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 bg-slate-50/60 border-t border-[#f1f5f9] flex items-center justify-between gap-2">
                  <span className="text-[11px] sm:text-xs text-[#64748b] font-medium hidden xs:inline">
                    Configured: {selectedGrade} • {numQuestions} questions
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep('topics')}
                    className="w-full xs:w-auto ml-auto bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] hover:from-violet-700 hover:to-indigo-700 text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-5 py-2.5 shadow-md shadow-purple-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Next: Select Topics</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP: TOPICS ─── */}
          {step === 'topics' && !generating && (
            <div className="w-full flex-1 space-y-3 sm:space-y-5 pb-16 sm:pb-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-1 sm:mb-2">
                <div>
                  <h2 className="text-base sm:text-[20px] font-bold text-[#1e293b] mb-0.5 sm:mb-1">Select topics</h2>
                  <p className="text-[11px] sm:text-[13px] text-[#64748b]">Choose up to {MAX_TOPICS_LIMIT} topics across all strands</p>
                </div>
                <div className="bg-purple-50 border border-purple-100 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full flex items-center gap-1.5 sm:gap-2 shadow-xs shrink-0 whitespace-nowrap self-start sm:self-auto">
                  <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#a855f7] animate-pulse shrink-0" />
                  <span className="text-[10px] sm:text-[12px] font-bold text-[#a855f7] whitespace-nowrap">
                    {selectedTopics.filter(t => !excludeTopics.includes(t)).length} of {MAX_TOPICS_LIMIT} selected
                  </span>
                </div>
              </div>

              {topicsLoading ? (
                <div className="flex items-center justify-center py-10 text-xs sm:text-sm text-[#5a6578]">
                  <Loader2 size={20} className="animate-spin text-[#9b51e0] mr-2" /> Loading topics...
                </div>
              ) : (
                <div className="space-y-2.5 sm:space-y-3">
                  {Object.entries(mergedAvailableTopics).map(([category, subtopics]) => {
                    const selectedCount = subtopics.filter(t => selectedTopics.includes(t) && !excludeTopics.includes(t)).length;
                    const isOpen = expandedSection === category;
                    
                    return (
                      <div key={category} className="border border-[#dde3eb] rounded-xl bg-white overflow-hidden shadow-xs">
                        <button
                          onClick={() => setExpandedSection(isOpen ? null : category)}
                          className="w-full flex items-center justify-between p-2.5 sm:p-4 hover:bg-[#f7f9fc] transition-colors gap-2"
                        >
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                            <div className="w-1 h-5 sm:h-6 bg-[#9b51e0] rounded-full shrink-0"></div>
                            <div className="text-left min-w-0 flex-1">
                              <p className="font-bold text-[#0a1628] text-xs sm:text-sm truncate">{category}</p>
                              <p className="text-[10px] sm:text-xs text-slate-500">{subtopics.length} topics</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                            <span className="bg-purple-100 text-[#9b51e0] px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold whitespace-nowrap shrink-0">
                              {selectedCount} selected
                            </span>
                            {isOpen ? <ChevronUp size={16} className="text-slate-400 shrink-0" /> : <ChevronDown size={16} className="text-slate-400 shrink-0" />}
                          </div>
                        </button>
                        
                        <AnimatePresence>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: 'auto' }}
                              exit={{ height: 0 }}
                              className="overflow-hidden border-t border-[#edf1f7]"
                            >
                              <div className="py-1 divide-y divide-[#f1f5f9]">
                                {subtopics.map((topic, idx) => {
                                  const isSelected = selectedTopics.includes(topic);
                                  const isExcluded = excludeTopics.includes(topic);
                                  const effectiveSelected = isSelected && !isExcluded;
                                  
                                  let tag = 'Core';
                                  if (idx % 3 === 0) tag = 'Foundation';
                                  if (idx % 3 === 2) tag = 'Advanced';

                                  return (
                                    <div key={topic} className="flex items-center justify-between px-2.5 sm:px-4 py-1.5 sm:py-2.5 hover:bg-[#f7f9fc] transition-colors gap-2">
                                      <label className="flex items-center gap-2 sm:gap-2.5 cursor-pointer flex-1 min-w-0">
                                        <div className={`w-4 h-4 sm:w-4.5 sm:h-4.5 rounded flex items-center justify-center shrink-0 transition-colors ${effectiveSelected ? 'bg-[#9b51e0] border-[#9b51e0]' : 'border-2 border-[#dde3eb] bg-white'}`}>
                                          {effectiveSelected && <Check size={11} className="text-white" />}
                                        </div>
                                        <input
                                          type="checkbox"
                                          className="hidden"
                                          checked={effectiveSelected}
                                          onChange={() => toggleTopic(topic)}
                                        />
                                        <span className={`text-xs sm:text-sm font-medium sm:font-semibold leading-tight break-words ${effectiveSelected ? 'text-[#0a1628]' : 'text-[#5a6578]'}`}>{topic}</span>
                                      </label>
                                      <span className={`border px-1.5 sm:px-2.5 py-0.5 rounded-full text-[8.5px] sm:text-[10px] uppercase font-bold tracking-wider shrink-0 whitespace-nowrap ${tag === 'Advanced' ? 'bg-white text-slate-400 border-[#dde3eb]' : 'bg-purple-50 text-[#9b51e0] border-purple-100'}`}>
                                        {tag}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Bottom In-Page Navigation Buttons */}
              <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setStep('setup')}
                  className="bg-white hover:bg-slate-50 border border-slate-200 text-[#475569] text-xs sm:text-[13px] font-semibold rounded-xl sm:rounded-full px-4 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <div className="flex items-center gap-2 sm:gap-3">
                  {selectedTopics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => { setSelectedTopics([]); setExcludeTopics([]); }}
                      className="text-xs sm:text-[13px] font-semibold text-[#a855f7] hover:underline px-2 py-1 cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStep('style')}
                    disabled={selectedTopics.filter(t => !excludeTopics.includes(t)).length === 0}
                    className="bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-5 py-2 sm:py-2.5 shadow-md shadow-purple-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Next: Question Style</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP: STYLE ─── */}
          {step === 'style' && !generating && (
            <div className="w-full flex-1 space-y-3 sm:space-y-5 pb-16 sm:pb-8">
              {/* Question Types */}
              <div className="bg-white/80 backdrop-blur-[12px] rounded-xl sm:rounded-[20px] border border-[#e2e8f0] shadow-xs sm:shadow-sm overflow-hidden hover:shadow-md transition-shadow duration-300">
                <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#f1f5f9] bg-white/50">
                  <h3 className="text-[10.5px] sm:text-[11px] font-bold text-[#64748b] uppercase tracking-wider">Question Types</h3>
                </div>
                <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-3">
                  {(typedEntries(QUESTION_TYPE_LABELS)).map(([type, info]) => {
                    const isSelected = selectedTypes.includes(type);
                    return (
                      <button
                        key={type}
                        onClick={() => toggleType(type)}
                        className={`border-2 rounded-xl sm:rounded-[16px] p-2.5 sm:p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 relative overflow-hidden group hover:-translate-y-0.5 ${
                          isSelected
                            ? 'border-[#a855f7] bg-gradient-to-b from-purple-50/80 to-white/80 shadow-[0_4px_12px_rgba(168,85,247,0.12)]'
                            : 'border-slate-100 bg-slate-50/50 shadow-xs hover:shadow-sm hover:border-purple-200'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-4 h-4 sm:w-5 sm:h-5 bg-gradient-to-br from-[#a855f7] to-[#9333ea] rounded-full flex items-center justify-center shadow-xs">
                            <Check size={10} className="text-white" />
                          </div>
                        )}
                        <div className={`w-9 h-9 sm:w-12 sm:h-12 rounded-full flex items-center justify-center mb-1.5 sm:mb-3 group-hover:scale-105 transition-transform duration-300 ${
                          isSelected
                            ? 'bg-white border border-purple-200 shadow-xs'
                            : 'bg-white border border-slate-200 shadow-xs group-hover:shadow-sm'
                        }`}>
                          <span className={isSelected ? 'text-[#a855f7]' : 'text-slate-500'}>{info.icon}</span>
                        </div>
                        <span className={`font-bold text-[11px] sm:text-[12px] leading-tight ${
                          isSelected ? 'text-[#9333ea]' : 'text-slate-700'
                        }`}>{info.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bloom's Taxonomy */}
              <div className="bg-white/80 backdrop-blur-[12px] rounded-xl sm:rounded-[20px] border border-[#e2e8f0] shadow-xs sm:shadow-sm overflow-hidden hover:shadow-md transition-shadow duration-300">
                <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#f1f5f9] bg-white/50">
                  <h3 className="text-[10.5px] sm:text-[11px] font-bold text-[#64748b] uppercase tracking-wider">Bloom's Taxonomy Levels</h3>
                </div>
                <div className="p-3 sm:p-6 flex flex-wrap gap-2 sm:gap-4">
                  {(typedEntries(BLOOM_LABELS)).map(([level, info]) => {
                    const isSelected = selectedBlooms.includes(level);
                    return (
                      <button
                        key={level}
                        onClick={() => toggleBloom(level)}
                        className={`px-3.5 sm:px-6 py-1.5 sm:py-2.5 rounded-full border-2 font-bold text-xs sm:text-[13px] transition-all duration-200 hover:-translate-y-0.5 capitalize ${
                          isSelected
                            ? 'border-[#a855f7] text-[#9333ea] bg-purple-50/80 shadow-[0_2px_8px_rgba(168,85,247,0.15)]'
                            : 'border-slate-200 text-[#64748b] bg-white shadow-xs hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty Distribution */}
              <div className="bg-white/80 backdrop-blur-[12px] rounded-xl sm:rounded-[20px] border border-[#e2e8f0] shadow-xs sm:shadow-sm overflow-hidden hover:shadow-md transition-shadow duration-300">
                <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#f1f5f9] bg-white/50">
                  <h3 className="text-[10.5px] sm:text-[11px] font-bold text-[#64748b] uppercase tracking-wider">Difficulty Distribution</h3>
                </div>
                <div className="p-3.5 sm:p-8 space-y-3 sm:space-y-6">
                  {(typedEntries(difficultyDist)).map(([level, pct]) => {
                    const colorMap = { easy: 'bg-emerald-400', medium: 'bg-amber-400', hard: 'bg-rose-400' };
                    const hoverColorMap = { easy: 'text-emerald-600', medium: 'text-amber-500', hard: 'text-rose-500' };
                    const borderMap = { easy: 'group-hover:border-emerald-200', medium: 'group-hover:border-amber-200', hard: 'group-hover:border-rose-200' };
                    return (
                      <div key={level} className="flex items-center gap-2 sm:gap-6 group">
                        <span className={`w-14 sm:w-16 text-xs sm:text-[13px] font-bold text-[#475569] capitalize group-hover:${hoverColorMap[level]} transition-colors`}>{level}</span>
                        <div className="flex-1 bg-slate-100 h-2.5 sm:h-3 rounded-full overflow-hidden shadow-inner">
                          <motion.div animate={{ width: `${pct}%` }} className={`h-full rounded-full transition-all duration-500 ease-out ${colorMap[level]}`} />
                        </div>
                        <div className={`flex items-center bg-white border border-[#e2e8f0] rounded-xl shadow-xs overflow-hidden p-0.5 w-24 sm:w-28 h-8 sm:h-10 transition-colors ${borderMap[level]}`}>
                          <button onClick={() => adjustDifficulty(level, -5)} aria-label={`Decrease ${level} share`} className={`w-7 sm:w-8 h-full flex items-center justify-center text-[#64748b] hover:bg-slate-50 hover:${hoverColorMap[level]} rounded-lg transition-colors`}><Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" /></button>
                          <input type="text" value={`${pct}%`} readOnly className="flex-1 text-center font-bold text-xs sm:text-[14px] text-[#1e293b] border-none outline-none focus:ring-0 w-full p-0 pointer-events-none" />
                          <button onClick={() => adjustDifficulty(level, 5)} aria-label={`Increase ${level} share`} className={`w-7 sm:w-8 h-full flex items-center justify-center text-[#64748b] hover:bg-slate-50 hover:${hoverColorMap[level]} rounded-lg transition-colors`}><Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom In-Page Navigation Buttons */}
              <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setStep('topics')}
                  className="bg-white hover:bg-slate-50 border border-slate-200 text-[#475569] text-xs sm:text-[13px] font-semibold rounded-xl sm:rounded-full px-4 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep('preview')}
                  className="bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] hover:from-violet-700 hover:to-indigo-700 text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-5 py-2 sm:py-2.5 shadow-md shadow-purple-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Preview</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP: PREVIEW ─── */}
          {step === 'preview' && !generating && !quizResult && (
            <div className="w-full flex-1 space-y-3 sm:space-y-5 pb-16 sm:pb-8">
              <div className="bg-white/80 backdrop-blur-md rounded-xl sm:rounded-[20px] border border-[#e2e8f0] shadow-xs sm:shadow-sm overflow-hidden p-3 sm:p-6 md:p-8">
                <h3 className="text-[10.5px] sm:text-[12px] font-bold text-[#64748b] uppercase tracking-wider mb-2.5 sm:mb-6 flex items-center gap-1.5 sm:gap-2">
                  <BarChart3 size={15} className="text-[#a855f7]" /> Quiz Summary
                </h3>
                <p className="mb-3 text-sm font-semibold text-[#1e293b]">{quizTitle.trim() || `${selectedGrade} Quiz`}</p>
                <div className="grid grid-cols-3 gap-2 sm:gap-4 md:gap-6 mb-3 sm:mb-6">
                  {[
                    { label: 'Questions', value: numQuestions },
                    { label: 'Topics', value: selectedTopics.filter(t => !excludeTopics.includes(t)).length },
                    { label: 'Level', value: selectedGrade.replace('Grade ', 'Gr. ') },
                  ].map(card => (
                    <div key={card.label} className="relative overflow-hidden bg-gradient-to-br from-purple-50 to-indigo-50 rounded-xl sm:rounded-[16px] p-2 sm:p-4 md:p-6 text-center border border-purple-100/50 shadow-xs flex flex-col items-center justify-center group hover:-translate-y-0.5 transition-transform">
                      <div className="absolute -right-2.5 -top-2.5 sm:-right-4 sm:-top-4 w-8 sm:w-16 h-8 sm:h-16 bg-purple-200/30 rounded-full group-hover:scale-150 transition-transform duration-500 pointer-events-none" />
                      <span className="text-lg sm:text-2xl md:text-[32px] font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#a855f7] to-[#9333ea] leading-tight mb-0.5 sm:mb-1 relative z-10">{card.value}</span>
                      <span className="text-[9.5px] sm:text-xs md:text-[13px] font-bold text-[#64748b] relative z-10 truncate max-w-full">{card.label}</span>
                    </div>
                  ))}
                </div>
                <div className="bg-slate-50/80 rounded-lg sm:rounded-[14px] p-2.5 sm:p-5 border border-slate-200/60 text-[#475569] text-xs sm:text-[14px] leading-relaxed flex gap-2 sm:gap-4 items-start shadow-inner">
                  <Info size={15} className="text-[#94a3b8] shrink-0 mt-0.5" />
                  <p>
                    {selectedTypes.map(t => QUESTION_TYPE_LABELS[t]?.label).join(' and ')} questions across{' '}
                    <span className="font-bold text-[#1e293b]">{selectedTopics.filter(t => !excludeTopics.includes(t)).length} topics</span>{' '}
                    — aligned to <span className="font-semibold">{selectedBlooms.map(b => BLOOM_LABELS[b]?.label).join(', ')}</span> levels of Bloom's Taxonomy.{' '}
                    <span className="font-semibold text-emerald-600">Easy {difficultyDist.easy}%</span>{' • '}
                    <span className="font-semibold text-amber-500">Medium {difficultyDist.medium}%</span>{' • '}
                    <span className="font-semibold text-rose-500">Hard {difficultyDist.hard}%</span>.
                  </p>
                </div>

                {/* Bottom In-Page Navigation Buttons */}
                <div className="mt-3 sm:mt-4 pt-3 flex items-center justify-between gap-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setStep('style')}
                    className="bg-white hover:bg-slate-50 border border-slate-200 text-[#475569] text-xs sm:text-[13px] font-semibold rounded-xl sm:rounded-full px-4 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft size={15} /> Back
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    className="bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] hover:from-violet-700 hover:to-indigo-700 text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-5 py-2 sm:py-2.5 shadow-md shadow-purple-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles size={15} />
                    <span>Generate Quiz</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP: RESULTS ─── */}
          {step === 'results' && quizResult && (
            <div className="w-full space-y-3 sm:space-y-6 pb-16 sm:pb-8">
              {/* Summary Card */}
              <div className="bg-white/80 backdrop-blur-md rounded-xl sm:rounded-[20px] border border-[#e2e8f0] shadow-xs sm:shadow-[0_8px_24px_rgba(0,0,0,0.04)] p-3 sm:p-6">
                <p className="text-xs text-slate-600 mb-3">Quizzes are for registered students only. Take the quiz yourself with Preview quiz; preview attempts do not save progress or earn XP.</p>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
                  <h3 className="text-base sm:text-lg font-bold font-display text-[#0a1628] leading-tight">Quiz Generated</h3>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      onClick={handleCopyQuiz}
                      className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 bg-white border border-[#dde3eb] rounded-lg text-[11px] sm:text-xs font-medium text-[#5a6578] hover:bg-[#edf1f7] transition-colors"
                    >
                      {copied ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
                      {copied ? 'Copied!' : 'Copy All'}
                    </button>
                    <button
                      onClick={handleExportJSON}
                      className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 bg-white border border-[#dde3eb] rounded-lg text-[11px] sm:text-xs font-medium text-[#5a6578] hover:bg-[#edf1f7] transition-colors"
                    >
                      <Download size={13} />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportWorksheet()}
                      className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 bg-white border border-[#dde3eb] rounded-lg text-[11px] sm:text-xs font-medium text-[#5a6578] hover:bg-[#edf1f7] transition-colors"
                    >
                      <FileText size={13} />
                      Worksheet PDF
                    </button>
                  </div>
                </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4 md:gap-6">
                {/* Questions */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#a855f7] to-[#9333ea] text-white shadow-[0_4px_12px_rgba(168,85,247,0.2)] rounded-xl sm:rounded-[20px] p-2.5 sm:p-5 md:p-6 text-center flex flex-col items-center justify-center group hover:-translate-y-0.5 transition-transform min-h-[76px] sm:min-h-[110px]">
                  <div className="absolute -right-3 -top-3 sm:-right-4 sm:-top-4 w-12 sm:w-20 h-12 sm:h-20 bg-white/10 rounded-full group-hover:scale-150 transition-transform duration-500 pointer-events-none" />
                  <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-white/80 mb-0.5 sm:mb-1.5 relative z-10" />
                  <span className="text-lg sm:text-2xl md:text-[32px] font-extrabold leading-none mb-0.5 sm:mb-1 relative z-10 drop-shadow-sm">{quizResult.questions.length}</span>
                  <span className="text-[9px] sm:text-[11px] md:text-[12px] font-bold text-white/90 uppercase tracking-wider relative z-10">Questions</span>
                </div>
                {/* Total Points */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#f43f5e] to-[#e11d48] text-white shadow-[0_4px_12px_rgba(244,63,94,0.2)] rounded-xl sm:rounded-[20px] p-2.5 sm:p-5 md:p-6 text-center flex flex-col items-center justify-center group hover:-translate-y-0.5 transition-transform min-h-[76px] sm:min-h-[110px]">
                  <div className="absolute -right-3 -top-3 sm:-right-4 sm:-top-4 w-12 sm:w-20 h-12 sm:h-20 bg-white/10 rounded-full group-hover:scale-150 transition-transform duration-500 pointer-events-none" />
                  <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white/80 mb-0.5 sm:mb-1.5 relative z-10" />
                  <span className="text-lg sm:text-2xl md:text-[32px] font-extrabold leading-none mb-0.5 sm:mb-1 relative z-10 drop-shadow-sm">{quizResult.totalPoints}</span>
                  <span className="text-[9px] sm:text-[11px] md:text-[12px] font-bold text-white/90 uppercase tracking-wider relative z-10">Total Points</span>
                </div>
                {/* Topics */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#f59e0b] to-[#d97706] text-white shadow-[0_4px_12px_rgba(245,158,11,0.2)] rounded-xl sm:rounded-[20px] p-2.5 sm:p-5 md:p-6 text-center flex flex-col items-center justify-center group hover:-translate-y-0.5 transition-transform min-h-[76px] sm:min-h-[110px]">
                  <div className="absolute -right-3 -top-3 sm:-right-4 sm:-top-4 w-12 sm:w-20 h-12 sm:h-20 bg-white/10 rounded-full group-hover:scale-150 transition-transform duration-500 pointer-events-none" />
                  <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-white/80 mb-0.5 sm:mb-1.5 relative z-10" />
                  <span className="text-lg sm:text-2xl md:text-[32px] font-extrabold leading-none mb-0.5 sm:mb-1 relative z-10 drop-shadow-sm">{Object.keys(quizResult.metadata.topicsCovered).length}</span>
                  <span className="text-[9px] sm:text-[11px] md:text-[12px] font-bold text-white/90 uppercase tracking-wider relative z-10">Topics</span>
                </div>
                {/* Bloom Levels */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#10b981] to-[#059669] text-white shadow-[0_4px_12px_rgba(16,185,129,0.2)] rounded-xl sm:rounded-[20px] p-2.5 sm:p-5 md:p-6 text-center flex flex-col items-center justify-center group hover:-translate-y-0.5 transition-transform min-h-[76px] sm:min-h-[110px]">
                  <div className="absolute -right-3 -top-3 sm:-right-4 sm:-top-4 w-12 sm:w-20 h-12 sm:h-20 bg-white/10 rounded-full group-hover:scale-150 transition-transform duration-500 pointer-events-none" />
                  <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-white/80 mb-0.5 sm:mb-1.5 relative z-10" />
                  <span className="text-lg sm:text-2xl md:text-[32px] font-extrabold leading-none mb-0.5 sm:mb-1 relative z-10 drop-shadow-sm">{Object.keys(quizResult.metadata.bloomTaxonomyDistribution).length}</span>
                  <span className="text-[9px] sm:text-[11px] md:text-[12px] font-bold text-white/90 uppercase tracking-wider relative z-10">Bloom Levels</span>
                </div>
              </div>

                {(quizResult.metadata.usedImportedTopics || (quizResult.metadata.topicProvenance || []).length > 0) && (
                  <div className="mt-3 sm:mt-4 bg-white rounded-lg p-2.5 sm:p-3 border border-[#dde3eb]">
                    <p className="text-xs font-semibold text-[#5a6578] mb-1 sm:mb-2">Imported Topic Provenance</p>
                    <p className="text-[11px] sm:text-xs text-[#5a6578] mb-2">
                      Imported topics used: {quizResult.metadata.usedImportedTopics ? 'Yes' : 'No'}
                      {' • '}Materials: {quizResult.metadata.importedMaterialsCount ?? 0}
                      {' • '}Topics: {quizResult.metadata.importedTopicCount ?? 0}
                    </p>
                    {(quizResult.metadata.topicProvenance || []).slice(0, 5).map((item, index) => (
                      <div key={`${item.topicId || item.title || 'topic'}_${index}`} className="text-[11px] sm:text-xs text-[#5a6578]">
                        {item.title || 'Untitled topic'}
                        {item.sourceFile ? ` • ${item.sourceFile}` : ''}
                      </div>
                    ))}
                    {(quizProvenanceSources.length > 0 || quizProvenanceMaterials.length > 0) && (
                      <div className="mt-2.5 sm:mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                        <label className="text-xs text-[#5a6578] flex flex-col gap-1">
                          <span className="font-semibold">Filter by Source File</span>
                          <select
                            value={provenanceSourceFilter}
                            onChange={(event) => setProvenanceSourceFilter(event.target.value)}
                            className="bg-white border border-[#dde3eb] rounded-md px-2 py-1.5 text-xs"
                          >
                            <option value="all">All sources</option>
                            {quizProvenanceSources.map((source) => (
                              <option key={source} value={source}>{source}</option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs text-[#5a6578] flex flex-col gap-1">
                          <span className="font-semibold">Filter by Material ID</span>
                          <select
                            value={provenanceMaterialFilter}
                            onChange={(event) => setProvenanceMaterialFilter(event.target.value)}
                            className="bg-white border border-[#dde3eb] rounded-md px-2 py-1.5 text-xs"
                          >
                            <option value="all">All materials</option>
                            {quizProvenanceMaterials.map((material) => (
                              <option key={material} value={material}>{material}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                    )}
                    <p className="text-[10px] sm:text-[11px] text-[#5a6578] mt-2">
                      Showing {filteredQuizQuestions.length} of {quizResult.questions.length} questions after provenance filters.
                    </p>
                  </div>
                )}

              {/* Breakdown Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6 mt-4 sm:mt-8 mb-4 sm:mb-8">
                <div className="bg-white border border-[#e2e8f0] rounded-xl sm:rounded-[16px] p-3 sm:p-6 shadow-xs sm:shadow-sm border-t-[3px] sm:border-t-[4px] border-t-[#10b981] hover:shadow-md transition-shadow">
                  <h4 className="text-[11px] sm:text-[12px] font-bold text-[#64748b] uppercase tracking-wider mb-3 sm:mb-5 flex items-center gap-1.5 sm:gap-2"><BarChart3 size={14} /> Difficulty</h4>
                  <div className="space-y-2 sm:space-y-3 text-xs sm:text-[14px] font-medium text-[#475569]">
                    {Object.entries(quizResult.metadata.difficultyBreakdown).map(([d, c]) => (
                      <div key={d} className="flex justify-between items-center bg-slate-50 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg">
                        <span className={`font-bold capitalize ${recordGet(DIFFICULTY_COLORS, d) ?? 'text-[#475569]'}`}>{d}</span>
                        <span className="font-bold text-[#1e293b] bg-white px-2 py-0.5 rounded shadow-xs sm:shadow-sm border border-slate-100 text-xs sm:text-sm">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-[#e2e8f0] rounded-xl sm:rounded-[16px] p-3 sm:p-6 shadow-xs sm:shadow-sm border-t-[3px] sm:border-t-[4px] border-t-[#a855f7] hover:shadow-md transition-shadow">
                  <h4 className="text-[11px] sm:text-[12px] font-bold text-[#64748b] uppercase tracking-wider mb-3 sm:mb-5 flex items-center gap-1.5 sm:gap-2"><Brain size={14} /> Bloom's Taxonomy</h4>
                  <div className="space-y-2 sm:space-y-3 text-xs sm:text-[14px] font-medium text-[#475569]">
                    {Object.entries(quizResult.metadata.bloomTaxonomyDistribution).map(([b, c]) => (
                      <div key={b} className="flex justify-between items-center bg-slate-50 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg">
                        <span className="text-[#1e293b] font-semibold capitalize">{b}</span>
                        <span className="font-bold text-[#1e293b] bg-white px-2 py-0.5 rounded shadow-xs sm:shadow-sm border border-slate-100 text-xs sm:text-sm">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-[#e2e8f0] rounded-xl sm:rounded-[16px] p-3 sm:p-6 shadow-xs sm:shadow-sm border-t-[3px] sm:border-t-[4px] border-t-[#0ea5e9] hover:shadow-md transition-shadow">
                  <h4 className="text-[11px] sm:text-[12px] font-bold text-[#64748b] uppercase tracking-wider mb-3 sm:mb-5 flex items-center gap-1.5 sm:gap-2"><Layers size={14} /> Question Types</h4>
                  <div className="space-y-2 sm:space-y-3 text-xs sm:text-[14px] font-medium text-[#475569]">
                    {Object.entries(quizResult.metadata.questionTypeBreakdown).map(([t, c]) => (
                      <div key={t} className="flex justify-between items-center bg-slate-50 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg">
                        <span className="text-[#1e293b] font-semibold">{recordGet(QUESTION_TYPE_LABELS, t)?.label || t}</span>
                        <span className="font-bold text-[#1e293b] bg-white px-2 py-0.5 rounded shadow-xs sm:shadow-sm border border-slate-100 text-xs sm:text-sm">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Insight + Recommended Actions Box */}
              <div className="bg-gradient-to-r from-purple-50 to-indigo-50/50 border border-purple-100 rounded-xl sm:rounded-[16px] p-3 sm:p-6 mb-4 sm:mb-8 flex items-start gap-3 sm:gap-4 shadow-xs relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 sm:w-1.5 h-full bg-[#a855f7]" />
                <div className="bg-white p-1.5 sm:p-2 rounded-full shadow-xs shrink-0">
                  <Info size={16} className="text-[#9333ea]" />
                </div>
                <div>
                  <p className="text-xs sm:text-[14px] font-bold text-[#9333ea] mb-2 sm:mb-3">
                    {quizResult.metadata.supplementalPurpose || 'This quiz is designed to supplement classroom instruction, not replace teacher-led learning.'}
                  </p>
                  {quizResult.metadata.recommendedTeacherActions && quizResult.metadata.recommendedTeacherActions.length > 0 && (
                    <>
                      <p className="text-[11px] sm:text-[13px] font-bold text-[#1e293b] mb-1.5 sm:mb-2">Recommended Actions:</p>
                      <ul className="list-disc pl-4 sm:pl-5 text-xs sm:text-[13px] font-medium text-[#475569] space-y-1 sm:space-y-1.5">
                        {quizResult.metadata.recommendedTeacherActions.map((action, i) => (
                          <li key={i}>{action}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </div>
              </div>

              {/* Questions */}
              <div className="space-y-3 sm:space-y-6">
                <h3 className="text-base sm:text-[18px] font-bold text-[#1e293b] flex items-center gap-2">
                  <ListChecks size={18} className="text-[#a855f7]" /> Review Questions
                </h3>
                <div className="space-y-2.5 sm:space-y-4">
                  {filteredQuizQuestions.length > 0 ? (
                    filteredQuizQuestions.map((q, i) => renderQuestionCard(q, i, true))
                  ) : (
                    <div className="border border-[#dde3eb] rounded-xl p-3 sm:p-4 bg-white text-xs sm:text-sm text-[#5a6578]">
                      No questions match the selected provenance filters. Clear one or both filters to view all questions.
                    </div>
                  )}
                </div>

                {/* In-Page Results Completion Action Bar */}
                <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={viewingBankQuizId ? () => {
                      const bankQuiz = bankQuizzes.find((quiz) => quiz.id === viewingBankQuizId);
                      if (bankQuiz) openQuizPreview(bankQuiz);
                    } : openGeneratedPreview}
                    className="bg-purple-50 border border-purple-200 text-[#9333ea] text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-4 sm:px-5 py-2 sm:py-2.5"
                  >
                    <Eye size={14} className="inline mr-1.5" /> Preview quiz
                  </button>
                  {viewingBankQuizId ? (
                    <>
                      <button
                        type="button"
                        onClick={() => { setActiveTab('bank'); setStep('setup'); setQuizResult(null); setPreviewResult(null); setSavedQuizId(null); setViewingBankQuizId(null); }}
                        className="bg-white hover:bg-slate-50 border border-slate-200 text-[#475569] text-xs sm:text-[13px] font-semibold rounded-xl sm:rounded-full px-4 sm:px-5 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] cursor-pointer"
                      >
                        Back to Quiz Bank
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenAssign(viewingBankQuizId)}
                          className="bg-white border border-[#a855f7] text-[#9333ea] hover:bg-purple-50 text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-4 sm:px-6 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send size={14} /> Assign
                        </button>
                        <button
                          type="button"
                          onClick={handleBack}
                          className="bg-[#a855f7] hover:bg-[#9333ea] text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-5 sm:px-8 py-2 sm:py-2.5 shadow-md shadow-purple-500/20 transition-transform hover:scale-[1.02] cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => { setStep('setup'); setQuizResult(null); setPreviewResult(null); setSavedQuizId(null); setViewingBankQuizId(null); }}
                        className="bg-white hover:bg-slate-50 border border-slate-200 text-[#475569] text-xs sm:text-[13px] font-semibold rounded-xl sm:rounded-full px-4 sm:px-5 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] cursor-pointer"
                      >
                        Create Another
                      </button>
                      <div className="flex items-center gap-2">
                        {!savedQuizId ? (
                          <button
                            type="button"
                            onClick={handleSaveToLibrary}
                            disabled={saving}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl sm:rounded-full font-bold shadow-md shadow-emerald-500/25 hover:-translate-y-0.5 transition-all flex items-center gap-1.5 text-xs sm:text-[13px] cursor-pointer"
                          >
                            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save to Library
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={handlePublish}
                              disabled={publishing}
                              className="bg-white border border-[#a855f7] text-[#9333ea] hover:bg-purple-50 text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-3.5 sm:px-6 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                            >
                              {publishing ? <Loader2 size={14} className="animate-spin" /> : <TrendingUp size={14} />} Publish
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenAssign()}
                              className="bg-gradient-to-r from-violet-600 via-[#8643C8] to-[#7274ED] hover:from-violet-700 hover:to-indigo-700 text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-3.5 sm:px-6 py-2 sm:py-2.5 shadow-md shadow-purple-500/20 transition-transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send size={14} /> Assign to Class
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleBack}
                          className="bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-[13px] font-bold rounded-xl sm:rounded-full px-4 sm:px-8 py-2 sm:py-2.5 shadow-xs transition-transform hover:scale-[1.02] cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
          </>)}
      </div>

      
      <BloomsTaxonomyModal isOpen={showBloomsModal} onClose={() => setShowBloomsModal(false)} />
      {previewQuiz && (
        <QuizExperience
          key={previewQuiz.id}
          quiz={previewQuiz}
          previewMode
          onClose={() => setPreviewQuiz(null)}
        />
      )}

      <ConfirmModal
        isOpen={showLeaveConfirm}
        onClose={() => setShowLeaveConfirm(false)}
        onConfirm={confirmLeave}
        title="Leave quiz generation?"
        message="Quiz generation is in progress. Leaving now will discard progress."
        confirmText="Leave"
        cancelText="Stay"
        type="warning"
        icon="warning"
      />

      <ConfirmModal
        isOpen={pendingDeleteQuizId !== null}
        onClose={() => setPendingDeleteQuizId(null)}
        onConfirm={() => pendingDeleteQuizId ? handleDeleteBankQuiz(pendingDeleteQuizId) : undefined}
        title="Delete this quiz?"
        message="The saved quiz will be removed from your Quiz Bank. This cannot be undone."
        confirmText="Delete"
        type="danger"
        icon="delete"
      />

      {/* ═══ ASSIGN STUDENT MODAL ═══ */}
      <AnimatePresence>
        {showAssignModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4"
            onClick={() => setShowAssignModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#f7f9fc] rounded-2xl shadow-2xl w-full max-w-md max-h-[70dvh] flex flex-col overflow-hidden border border-[#dde3eb]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-[#dde3eb] flex items-center justify-between">
                <h3 className="text-base font-bold font-display text-[#0a1628] flex items-center gap-2">
                  <Users size={18} className="text-sky-600" />
                  Assign to Student
                </h3>
                <button onClick={() => setShowAssignModal(false)} aria-label="Close assign dialog" className="p-1 hover:bg-[#edf1f7] rounded-lg transition-colors">
                  <X size={16} className="text-slate-500" />
                </button>
              </div>

              <div className="px-5 py-3 border-b border-[#dde3eb]">
                <div className="flex items-center gap-2 bg-[#edf1f7] rounded-xl px-3 py-2">
                  <Search size={14} className="text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search students…"
                    aria-label="Search students"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {studentsLoading ? (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 size={20} className="animate-spin text-sky-500" />
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div className="text-center py-10">
                    <p className="text-sm text-slate-500">No students found</p>
                    {studentSearch && (
                      <button
                        onClick={() => setStudentSearch('')}
                        className="mt-3 px-4 py-2 text-sm font-bold text-sky-600 hover:bg-sky-50 rounded-xl transition-colors"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  filteredStudents.map((s) => {
                    const genderDefault = getDefaultAvatar(s.gender);
                    const photoUrl = resolveStudentPhotoUrl(s) ?? genderDefault;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSelectedStudentId(s.id)}
                        disabled={s.hasRegisteredAccount !== true}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          selectedStudentId === s.id
                            ? 'bg-sky-50 border border-sky-300'
                            : s.hasRegisteredAccount === true
                              ? 'hover:bg-[#edf1f7] border border-transparent'
                              : 'border border-transparent opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <img
                          src={photoUrl}
                          alt={s.name}
                          loading="lazy"
                          className="w-8 h-8 rounded-lg object-cover"
                          data-fallback-src={genderDefault}
                          onError={handleAvatarError}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#0a1628] truncate">{s.name}</p>
                          <p className="text-xs text-slate-500 truncate">{s.hasRegisteredAccount === true ? s.email : 'Roster only · create an account before assigning'}</p>
                        </div>
                        {selectedStudentId === s.id && <Check size={16} className="text-sky-600 flex-shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-5 py-3 border-t border-[#dde3eb] flex justify-end gap-2">
                <button
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#5a6578] hover:bg-[#edf1f7] rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAssign}
                  disabled={!studentsLoaded || studentsLoading || !selectedStudentId || assigning}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                    selectedStudentId && !assigning
                      ? 'bg-gradient-to-r from-sky-600 to-sky-500 text-white shadow-sm'
                      : 'bg-[#dde3eb] text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {assigning ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Assign
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  // In drawer mode, strip the outer gradient background \u2014 the drawer shell handles it
  if (drawerMode) {
    return (
      <div className="w-full h-full flex flex-col overflow-hidden bg-white">
        {content}
      </div>
    );
  }

  return content;
};

export default QuizMaker;
