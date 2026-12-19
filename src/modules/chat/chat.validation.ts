import { z } from 'zod';

export const recommendSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Ask a slightly longer question')
    .max(200, 'Keep your question under 200 characters'),
});
