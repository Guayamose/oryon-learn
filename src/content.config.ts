import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const source = z.object({
  title: z.string(),
  authors: z.string().optional(),
  year: z.number().optional(),
  kind: z.enum(['book', 'paper', 'course', 'notes', 'video', 'docs']),
  url: z.string().optional(),
  note: z.string().optional(),
});

const lessonSpec = z.object({
  id: z.string(),
  order: z.number(),
  slug: z.string(),
  title: z.string(),
  titleEn: z.string(),
  level: z.enum(['repaso', 'core', 'avanzado', 'investigacion']),
  estimatedMinutes: z.number(),
  summary: z.string(),
  objectives: z.array(z.string()),
  concepts: z.array(z.string()),
  requires: z.array(z.string()),
  requiresExternal: z.array(z.object({ module: z.string(), text: z.string() })).optional(),
  outline: z.array(z.string()),
  interactives: z.array(
    z.object({ id: z.string(), title: z.string(), kind: z.string(), description: z.string() }),
  ),
  codeLabs: z.array(
    z.object({
      title: z.string(),
      runtime: z.enum(['pyodide', 'local']),
      fromScratch: z.boolean().optional(),
      description: z.string(),
    }),
  ),
  exercises: z.array(z.object({ type: z.enum(['quiz', 'numeric', 'code', 'proof']), description: z.string() })),
  pitfalls: z.array(z.string()),
  connections: z.array(z.object({ target: z.string(), text: z.string() })),
  sources: z.array(source),
});

// Temario: un JSON por módulo o proyecto (src/content/modules/<id>-<slug>.json).
const modules = defineCollection({
  loader: glob({
    pattern: '*.json',
    base: './src/content/modules',
    generateId: ({ entry }) => entry.replace(/-.*$/, ''),
  }),
  schema: z.object({
    id: z.string(),
    number: z.number(),
    slug: z.string(),
    block: z.enum(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'bp']),
    title: z.string(),
    titleEn: z.string(),
    centralQuestion: z.string(),
    summary: z.string(),
    whyItMatters: z.string(),
    moduleRequires: z.array(z.string()),
    estimatedHours: z.number(),
    diagnostic: z.array(z.object({ skill: z.string(), lesson: z.string().optional() })),
    concepts: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        nameEn: z.string(),
        lesson: z.string(),
        description: z.string(),
      }),
    ),
    lessons: z.array(lessonSpec),
    capstone: z
      .object({ title: z.string(), runtime: z.enum(['pyodide', 'local']).optional(), description: z.string() })
      .optional(),
    sources: z.array(source).default([]),
  }),
});

// Contenido de las lecciones: src/content/lessons/<módulo>/<lNN>-<slug>.mdx con frontmatter { lesson: "m02-l09" }.
const lessons = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/lessons',
    generateId: ({ data, entry }) => (typeof data.lesson === 'string' ? data.lesson : entry),
  }),
  schema: z.object({
    lesson: z.string().regex(/^(m|p)\d{2}-l\d{2}$/),
    status: z.enum(['borrador', 'revision', 'completa']).default('borrador'),
    updated: z.string().optional(),
  }),
});

// Páginas de guía (referencia de componentes, ayuda): src/content/guide/<slug>.mdx
const guide = defineCollection({
  loader: glob({ pattern: '*.mdx', base: './src/content/guide' }),
  schema: z.object({ title: z.string(), description: z.string().optional() }),
});

export const collections = { modules, lessons, guide };
