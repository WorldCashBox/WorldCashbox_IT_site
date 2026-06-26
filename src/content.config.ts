import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const cases = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/cases' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    task: z.string(),
    solution: z.string(),
    deliverables: z.array(z.string()),
    results: z.array(z.string()),
    testimonial: z.object({
      quote: z.string(),
      author: z.string(),
    }),
    industry: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

const websiteProjects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects/websites' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    url: z.string().url(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { cases, 'projects-websites': websiteProjects };
