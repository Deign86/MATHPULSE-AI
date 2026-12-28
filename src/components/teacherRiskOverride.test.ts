/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import type { ClassAnalyticsReport } from '../services/classAnalyticsService';
import { applyRiskOverride, applyRiskOverridesToReport, type StudentView } from './TeacherDashboard';

const student: StudentView = {
  id: 'ana', name: 'Ana Cruz', avatar: '', avgScore: 60, riskLevel: 'high', riskStatus: 'at_risk', weakestTopic: 'Logic',
  classroomId: 'c1', className: 'Grade 11 - A', grade: 'Grade 11', section: 'A', lastActive: 'today', struggles: [],
  engagementScore: 50, attendance: 90, assignmentCompletion: 70,
};

const summary: ClassAnalyticsReport['students'][number] = {
  student_id: 'ana', student_name: 'Ana Cruz', avatar_url: null, grade_level: 'Grade 11', section: 'A', avg_score: 60,
  quiz_attempt_count: 2, last_active: null, risk_level: 'High Risk', engagement_level: 'Low', weakest_topic: null,
  accuracy_by_topic: {}, completion_rate: 0,
};

const report: ClassAnalyticsReport = {
  class_id: 'c1', class_name: 'A', grade_level: 'Grade 11', section: 'A', teacher_id: 't1', student_count: 2, class_average: 70,
  completion_rate: 50, participation_rate: 50, attention_count: 1, generated_at: '',
  students: [summary, { ...summary, student_id: 'ben', risk_level: 'Low Risk' }],
  insights: {
    class_id: 'c1', top_weak_topics: [], class_summary: '', class_strengths: '', recommended_actions: [], topic_performance: [],
    risk_distribution: { 'High Risk': 1, 'Low Risk': 1 }, generated_at: '',
  },
};

describe('teacher risk override', () => {
  it('replaces the AI label and restores it when cleared, even after a second change', () => {
    const medium = applyRiskOverride(applyRiskOverride(student, 'low'), 'medium');
    expect(medium).toMatchObject({ riskLevel: 'medium', riskStatus: null, aiRisk: { riskLevel: 'high', riskStatus: 'at_risk' } });
    expect(applyRiskOverride(medium, undefined)).toEqual({ ...student, aiRisk: undefined });
  });

  it('carries the label into class analytics and leaves other students alone', () => {
    const overridden = applyRiskOverridesToReport(report, [applyRiskOverride(student, 'low')]);
    expect(overridden?.students.map((entry) => entry.risk_level)).toEqual(['Low Risk', 'Low Risk']);
    expect(overridden?.insights?.risk_distribution).toEqual({ 'Low Risk': 2 });
    expect(applyRiskOverridesToReport(report, [student])).toBe(report);
  });
});
