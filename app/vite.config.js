import { execSync } from 'node:child_process';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

// Version affichée en bas de page : le tag déployé, ou celui du dépôt en local
function version() {
	if (process.env.GITHUB_REF_TYPE === 'tag') return process.env.GITHUB_REF_NAME;
	try {
		return execSync('git describe --tags', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
	} catch {
		return 'dev';
	}
}

export default defineConfig({
	define: { __VERSION_APPLI__: JSON.stringify(version()) },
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
