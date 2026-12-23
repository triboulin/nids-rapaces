// Tests des règles Firestore : lancés par `npm run test:regles` (émulateur requis)
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/regles/**/*.test.js'], fileParallelism: false } });
