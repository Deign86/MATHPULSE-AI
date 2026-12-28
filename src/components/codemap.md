# src/components/

## Responsibility
- Page-level React components and reusable feature components consumed by the app shell; domain-specific subtrees are documented in their own maps.
- Files: AddStudentsModal, AdminAnalytics, AdminAuditLog, AdminDashboard, AdminRagManager, AdminUserManagement, AIChatPage, AppLoadingScreen, AtRiskStudyBrief, AvatarShop, BloomsTaxonomyModal, ChatDraft, ChatMarkdown, ChatUserMessage, ClassesOverviewMenu, CompetencyRadarChart, CompositeAvatar, ConfirmModal, CreateClassModal, CreateStudentAccountModal, CurriculumSourceBadge, DailyChallengeWidget, DailyCheckInModal, DashboardAvatar, ErrorBoundary, FlashcardDeck, FloatingAITutor, FriendsPage, GradesPage, HeroBanner, InstallPwaButton, InterventionBanner, InterventionStepGuide, LeaderboardPage, LessonViewer, LearningPath, LivePopup, LoginPage, LogoutActionButton, MasteryHeatmap, MathAnswerInput, MathText, MobileBottomNav, ModuleDetailView, ModuleFolderCard, ModuleStepGuide, ModulesMascot, ModulesPage, OnlineOfflineBanner, PracticeCenter, ProfileModal, ProfilePage, ProfilePictureUploader, ProgressGate, PushNotificationsManager, QuestionBankPanel, QuestionEditor, QuizBattlePage, QuizExperience, QuizMaker, RecentActivityWidget, RequireRole, RewardsModal, RewardsPage, RightSidebar, ScientificCalculator, SettingsModal, SettingsPage, Sidebar, StudentCompetencyTable, StudentIDCard, StudentProfileModal, SupplementalBanner, SupplementalPillCarousel, TabErrorBoundary, TaskBoard, TeacherCalendarView, TeacherDashboard, TeacherModuleStatusControl, TeacherNotificationsView, TeacherStatCard, TopicMasteryView, TryItYourselfEngine, UserAvatar, XPNotification; tests: ChatMarkdown, GradesPage, LoginPage, ModulesPage, PracticeCenter, RequireRole, ScientificCalculator, Sidebar, StudentIDCard.

## Design
- Components divide into routed/page surfaces, dashboard widgets, modal workflows, math-learning views, and role/navigation guards; state is local unless shared through contexts or service hooks.
- Representative props/state: `ConfirmModal` receives open/title/message and callbacks; `ClassesOverviewMenu` receives class data and selection callback; `AppLoadingScreen` accepts loading text; stateful pages own selected tabs, filters, modal visibility, or form inputs.
- Quiz contracts: `QuizExperience` accepts optional `previewMode` (default false); preview and retakes of completed quizzes stay local-only — `localOnlyRef` (seeded from `previewMode || quiz.completed`) suppresses persistence and rewards (`triggerQuizSubmitted`, `saveQuizResults`, `recordPracticeQuiz`, `saveAssessmentResult`, `onComplete`, `onQuizEnd`, hint fetch, XP display), and `finalizedRef`/`quizEndRef` guard duplicate timer/completion handling; the RETAKE button restarts a local-only session. `QuizMaker` runs a `setup → topics → style → preview → results` wizard, opens generated-quiz previews through the `GeneratedQuiz` contract (`openQuizPreview`/`openGeneratedPreview` with `as GeneratedQuiz` under a `// SAFETY` comment), and mounts them via `<QuizExperience previewMode>`.

## Flow
- User navigates or acts on a page → page/component updates local state or calls its feature service/context → loading, content, empty, and error states render; modal callbacks return outcomes to their parent.

## Integration
- App/router pages compose these components; `AuthContext`, `NotificationContext`, and chat context supply shared identity/notifications/chat where applicable.
- Learning/admin/teacher components consume typed API services, Firebase-backed services, and curriculum/domain data; `RequireRole` gates pages by role; UI primitives come from `components/ui/`.

## Responsive layout
- Page grids use container queries on the role shell's `<main>` (`@4xl:grid-cols-4` KPI rows, `@5xl:` card grids), not viewport breakpoints, because the sidebar changes the width left for content.
- Pinned toolbars and tab bars keep `data-tour-sticky=""` and become static on short screens (`short:static`); pages that scroll their own container clear the bottom nav themselves.
- Touch-only sizes and invisible hit areas use `pointer-coarse:`; hover-only actions are visible on coarse pointers. Conventions: `docs/responsive-layout-guide.md`.

## Student guided tour

- `onboarding/GuidedTour.tsx` and `studentTourSteps.ts` implement the interactive feature guide; see [onboarding map](onboarding/codemap.md).
- Student Settings exposes replay through an optional callback and disables it during unsaved edits. App owns role eligibility, assessment safety, navigation, original-screen restoration and hardware Back.
