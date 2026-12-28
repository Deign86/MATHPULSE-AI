import React, { useEffect, useState } from 'react';
import { ArrowRight, HeartHandshake, X } from 'lucide-react';
import { subscribeToAssignedPlans, type AssignedPlan } from '../services/interventionService';
import { Button } from './ui/button';

const dismissedKey = (userId: string) => `mathpulse_plan_banner_dismissed_${userId}`;

const readDismissedId = (userId: string): string | null => {
  try {
    return localStorage.getItem(dismissedKey(userId));
  } catch {
    return null;
  }
};

interface InterventionBannerProps {
  userId: string;
  onOpenPlan: () => void;
}

/** Tells a student that their teacher assigned them a learning plan, until they dismiss that plan. */
const InterventionBanner: React.FC<InterventionBannerProps> = ({ userId, onOpenPlan }) => {
  const [latestPlan, setLatestPlan] = useState<AssignedPlan | null>(null);
  const [dismissedId, setDismissedId] = useState(() => readDismissedId(userId));

  useEffect(() => subscribeToAssignedPlans(userId, (plans) => setLatestPlan(plans[0] ?? null)), [userId]);

  if (!latestPlan || latestPlan.id === dismissedId) return null;

  const dismiss = () => {
    setDismissedId(latestPlan.id);
    try {
      localStorage.setItem(dismissedKey(userId), latestPlan.id);
    } catch {
      // Storage can be blocked; the banner then returns on the next visit.
    }
  };

  return (
    <section
      aria-label="Learning plan from your teacher"
      className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4"
    >
      <HeartHandshake size={24} className="text-amber-700 shrink-0 hidden sm:block" />
      <div className="flex-1 min-w-0">
        <h2 className="text-sm font-bold text-amber-950">Priority: your teacher made a learning plan for you</h2>
        <p className="text-sm text-amber-900 break-words">{latestPlan.summary}</p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button size="sm" onClick={onOpenPlan}>Open my plan <ArrowRight size={14} /></Button>
        <Button size="sm" variant="ghost" aria-label="Dismiss learning plan notice" onClick={dismiss}><X size={14} /></Button>
      </div>
    </section>
  );
};

export default InterventionBanner;
