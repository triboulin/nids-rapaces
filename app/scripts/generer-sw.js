// Après `vite build` : liste les fichiers de build/ et écrit build/sw.js
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const DOSSIER = 'build';

// Garde-fou : aucune donnée (sauvegarde, import) ne doit être publiée avec l'appli
for (const f of readdirSync(DOSSIER)) {
	if (f.endsWith('.json') && f !== 'manifest.webmanifest') {
		console.error(`ERREUR : ${f} se trouve dans build/. Retirez-le de static/ avant de publier.`);
		process.exit(1);
	}
}
const fichiers = [];
const hash = createHash('sha256');
(function parcourir(d) {
	for (const f of readdirSync(d)) {
		const p = join(d, f);
		if (statSync(p).isDirectory()) parcourir(p);
		else if (!/\.(map|br|gz)$/.test(f) && f !== 'sw.js') {
			fichiers.push('/' + relative(DOSSIER, p).split('\\').join('/'));
			hash.update(readFileSync(p));
		}
	}
})(DOSSIER);
fichiers.sort();
const version = hash.digest('hex').slice(0, 12);
const modele = readFileSync('scripts/sw-modele.js', 'utf8');
writeFileSync(
	join(DOSSIER, 'sw.js'),
	modele.replace('__VERSION__', version).replace('__FICHIERS__', JSON.stringify(fichiers, null, 1))
);
console.log(`sw.js : ${fichiers.length} fichiers, version ${version}`);
