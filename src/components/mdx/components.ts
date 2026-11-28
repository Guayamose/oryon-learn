// Componentes disponibles en todas las lecciones MDX sin necesidad de importarlos.
// Ver docs/CONTENT_GUIDE.md para la referencia de uso de cada uno.
import CodeCell from '@/components/code/CodeCell.astro';
import Definition from '@/components/lesson/Definition.astro';
import Theorem from '@/components/lesson/Theorem.astro';
import Proof from '@/components/lesson/Proof.astro';
import Intuition from '@/components/lesson/Intuition.astro';
import Warning from '@/components/lesson/Warning.astro';
import Example from '@/components/lesson/Example.astro';
import Connection from '@/components/lesson/Connection.astro';
import Note from '@/components/lesson/Note.astro';
import MarginNote from '@/components/lesson/MarginNote.astro';
import Figure from '@/components/lesson/Figure.astro';
import KeyIdea from '@/components/lesson/KeyIdea.astro';
import Concept from '@/components/lesson/Concept.astro';
import Ref from '@/components/lesson/Ref.astro';
import Quiz from '@/components/exercises/Quiz.astro';
import NumericExercise from '@/components/exercises/NumericExercise.astro';
import CodeExercise from '@/components/exercises/CodeExercise.astro';
import ProofExercise from '@/components/exercises/ProofExercise.astro';
import Derivation from '@/components/exercises/Derivation.astro';
import LocalizedLink from '@/components/mdx/LocalizedLink.astro';

export const mdxComponents = {
  a: LocalizedLink,
  CodeCell,
  Definition,
  Theorem,
  Proof,
  Intuition,
  Warning,
  Example,
  Connection,
  Note,
  MarginNote,
  Figure,
  KeyIdea,
  Concept,
  Ref,
  Quiz,
  NumericExercise,
  CodeExercise,
  ProofExercise,
  Derivation,
};
