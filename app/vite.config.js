import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			// Application 100 % côté navigateur : un seul index.html sert toutes les routes
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	test: {
		include: ['tests/**/*.test.js'],
		exclude: ['tests/regles/**']
	}
});
