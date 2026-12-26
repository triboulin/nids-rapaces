import { CATEGORIES, CATEGORIES_CARTE, CERTITUDES } from './constantes.js';
import { bilanSaison, derniereEspece, estActif, formatEffectif } from './regles.js';

/** Dernière espèce vue sur le nid, toujours avec sa date ou sa provenance : « Buse variable (2025) » */
export function libelleEspece(nid, controles = []) {
	const d = derniereEspece(nid, controles);
	if (!d) return 'Aucune espèce notée';
	return `${d.espece} (${d.origine ? `fichier d’origine${d.supposee ? ', supposée' : ''}` : d.annee})`;
}

/** Résultat d'un contrôle ou d'une saison ; distingue le nid noté vide de celui où rien n'a été relevé */
export function libelleBilan(categorie, vide) {
	return categorie === 'autre' && !vide ? 'Contrôlé, sans indice d’occupation' : CATEGORIES[categorie].bilan;
}

export function libelleLieu(nid) {
	return [nid.commune, nid.lieuDit, nid.boisement].filter(Boolean).join(' · ');
}

/**
 * Points de carte colorés selon le bilan de l'année :
 * jeunes repérés, nid occupé, contrôlé mais non occupé, ou non contrôlé (plus discret).
 */
export function pointsAnnee({ nids, coords, controlesParNid, config, annee, inactifs = false }) {
	const res = [];
	for (const n of nids) {
		if (!inactifs && !estActif(n)) continue;
		const c = coords.get(n.code);
		if (!c) continue;
		const ctrl = controlesParNid.get(n.code) || [];
		const b = bilanSaison(n, ctrl, annee, config);
		const cat = b?.categorie ?? 'non_controle';
		const discret = cat === 'non_controle';
		res.push({
			code: n.code,
			lat: c.lat,
			lon: c.lon,
			categorie: cat,
			couleur: CATEGORIES_CARTE[cat].couleur,
			rayon: discret ? 5 : 8,
			opacite: discret ? 0.55 : 0.95,
			attente: n._attente || c._attente,
			titre: n.code,
			sousTitre: b
				? [`${libelleBilan(cat, b.vide)} en ${annee}`, b.espece].filter(Boolean).join(' · ')
				: `Pas de contrôle en ${annee} · dernière espèce : ${libelleEspece(n, ctrl)}`
		});
	}
	// les nids importants sont dessinés au-dessus
	const ordre = { non_controle: 0, autre: 1, couple: 2, jeunes: 3 };
	return res.sort((a, b) => ordre[a.categorie] - ordre[b.categorie]);
}

export { CATEGORIES, CERTITUDES };

const pluriel = (n, precision) => (n > 1 || precision === 'au_moins' ? 's' : '');

/** « 2 jeunes à l’envol », « ≥ 1 poussin » ; null si l'effectif n'est pas connu */
export function texteJeunes(n, precision) {
	if (n == null) return null;
	return `${formatEffectif(n, precision)} jeune${pluriel(n, precision)} à l’envol`;
}
export function textePoussins(n, precision) {
	if (n == null) return null;
	return `${formatEffectif(n, precision)} poussin${pluriel(n, precision)}`;
}

/** Résumé d'une observation en une ligne, sans les valeurs inconnues */
export function resumeObservation(o, { observateurs = true } = {}) {
	return [
		o.espece,
		o.indiceRepro ? `indice ${o.indiceRepro}` : null,
		o.nonOccupe ? 'nid non occupé' : null,
		textePoussins(o.nbPoussins, o.nbPoussinsPrecision),
		texteJeunes(o.nbJeunesEnvol, o.nbJeunesEnvolPrecision),
		observateurs ? (o.observateurs || []).join(', ') : null
	]
		.filter(Boolean)
		.join(' · ');
}
