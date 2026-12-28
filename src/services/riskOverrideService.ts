import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { z } from 'zod';
import { db } from '../lib/firebase';

export type RiskLevel = 'high' | 'medium' | 'low';

const riskOverrideContract = z.object({
  studentId: z.string(),
  level: z.enum(['high', 'medium', 'low']),
});

const overrideRef = (teacherId: string, studentId: string) =>
  doc(db, 'riskOverrides', `${teacherId}_${studentId}`);

/** The teacher's own risk labels, keyed by student id. */
export const getRiskOverrides = async (teacherId: string): Promise<Map<string, RiskLevel>> => {
  const snapshot = await getDocs(query(collection(db, 'riskOverrides'), where('teacherId', '==', teacherId)));
  const overrides = new Map<string, RiskLevel>();
  snapshot.docs.forEach((entry) => {
    const parsed = riskOverrideContract.safeParse(entry.data());
    if (parsed.success) overrides.set(parsed.data.studentId, parsed.data.level);
  });
  return overrides;
};

/** Save the teacher's label, or go back to the AI's label with `null`. */
export const setRiskOverride = async (
  teacherId: string,
  studentId: string,
  level: RiskLevel | null,
): Promise<void> => {
  if (level === null) {
    await deleteDoc(overrideRef(teacherId, studentId));
    return;
  }
  await setDoc(overrideRef(teacherId, studentId), { teacherId, studentId, level, updatedAt: serverTimestamp() });
};
