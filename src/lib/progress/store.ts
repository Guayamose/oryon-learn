import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface LessonProgress {
  /** la lección se ha abierto */
  visitedAt?: string;
  /** el usuario la marcó como dominada */
  completedAt?: string;
  /** fracción leída (0 a 1), la mayor alcanzada */
  read?: number;
}

export interface ExerciseProgress {
  correct: boolean;
  attempts: number;
  at: string;
}

export interface DiagnosticResult {
  at: string;
  /** lecciones que el diagnóstico permite saltar */
  skippable: string[];
  score: number;
}

interface ProgressState {
  lessons: Record<string, LessonProgress>;
  /** clave: `${lessonId}#${exerciseId}` */
  exercises: Record<string, ExerciseProgress>;
  diagnostics: Record<string, DiagnosticResult>;
  last?: { lessonId: string; url: string; title: string; at: string };
  visit(lessonId: string, url: string, title: string): void;
  setRead(lessonId: string, fraction: number): void;
  setCompleted(lessonId: string, done: boolean): void;
  recordExercise(lessonId: string, exerciseId: string, correct: boolean): void;
  setDiagnostic(moduleId: string, result: DiagnosticResult): void;
  importState(json: string): void;
  reset(): void;
}

const now = () => new Date().toISOString();

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      lessons: {},
      exercises: {},
      diagnostics: {},
      visit: (lessonId, url, title) =>
        set((s) => ({
          lessons: { ...s.lessons, [lessonId]: { ...s.lessons[lessonId], visitedAt: now() } },
          last: { lessonId, url, title, at: now() },
        })),
      setRead: (lessonId, fraction) =>
        set((s) => {
          const prev = s.lessons[lessonId]?.read ?? 0;
          if (fraction <= prev + 0.02) return s;
          return { lessons: { ...s.lessons, [lessonId]: { ...s.lessons[lessonId], read: Math.min(1, fraction) } } };
        }),
      setCompleted: (lessonId, done) =>
        set((s) => ({
          lessons: { ...s.lessons, [lessonId]: { ...s.lessons[lessonId], completedAt: done ? now() : undefined } },
        })),
      recordExercise: (lessonId, exerciseId, correct) =>
        set((s) => {
          const key = `${lessonId}#${exerciseId}`;
          const prev = s.exercises[key];
          return {
            exercises: {
              ...s.exercises,
              [key]: { correct: correct || !!prev?.correct, attempts: (prev?.attempts ?? 0) + 1, at: now() },
            },
          };
        }),
      setDiagnostic: (moduleId, result) => set((s) => ({ diagnostics: { ...s.diagnostics, [moduleId]: result } })),
      importState: (json) => {
        const data = JSON.parse(json);
        if (!data || typeof data !== 'object' || !data.lessons) throw new Error('El fichero no es un progreso de Oryon Learn válido.');
        set({ lessons: data.lessons ?? {}, exercises: data.exercises ?? {}, diagnostics: data.diagnostics ?? {}, last: data.last });
      },
      reset: () => set({ lessons: {}, exercises: {}, diagnostics: {}, last: undefined }),
    }),
    {
      name: 'atlas-progress',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lessons: s.lessons, exercises: s.exercises, diagnostics: s.diagnostics, last: s.last }),
    },
  ),
);

/** Sincroniza el progreso entre pestañas abiertas. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'atlas-progress') useProgress.persist.rehydrate();
  });
}

export function exportProgress(): string {
  const { lessons, exercises, diagnostics, last } = useProgress.getState();
  return JSON.stringify({ app: 'atlas', version: 1, exportedAt: now(), lessons, exercises, diagnostics, last }, null, 2);
}

/** Evita desajustes de hidratación: el progreso solo existe en el navegador. */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
