// Filtres des nids, partagés entre la liste et la carte. Gardés dans l'URL pour pouvoir
// revenir en arrière ou partager une recherche.
import { bilanSaison, dernierControle, especesConnues, estActif } from './regles.js';
import { ETATS, STATUTS_BOISEMENT } from './constantes.js';

export const FILTRES_VIDES = {
	q: '',
	espece: '',
	commune: '',
	etat: 'actifs',
	statut: '',
	decouvreur: '',
	bilan: '',
	aControler: '',
	tri: 'code'
};

/** Choix du filtre « bilan de la saison » */
export const FILTRE_BILAN = {
	non_controle: 'Pas encore contrôlé',
	controle: 'Contrôlé',
	occupe: 'Occupé (avec ou sans jeunes)',
	jeunes: 'Jeunes au nid',
	couple: 'Occupé, sans jeunes au nid',
	autre: 'Contrôlé, non occupé'
};
/** Choix du filtre « état du nid » qui regroupent plusieurs états */
export const FILTRE_ETAT = { actifs: 'En place ou à rechercher', inactifs: 'Disparus ou archivés', tous: 'Tous les nids' };

/** Critères actifs en clair, pour garder dans un export ce qui a été sélectionné */
export function decrireFiltres(f, annee) {
	return [
		['Recherche', f.q?.trim()],
		['Espèce déjà vue sur le nid', f.espece === '__inconnue' ? 'Aucune espèce notée' : f.espece],
		['État du nid', FILTRE_ETAT[f.etat] ?? ETATS[f.etat]?.libelle ?? f.etat],
		['Commune', f.commune],
		['Statut du boisement', STATUTS_BOISEMENT[f.statut] ?? f.statut],
		['Découvert par', f.decouvreur],
		[`Bilan de la saison ${annee}`, FILTRE_BILAN[f.bilan] ?? f.bilan],
		['Marqués « à contrôler »', f.aControler === '1' ? 'Oui' : '']
	].filter(([, v]) => v);
}

export function lireFiltres(url) {
	const f = { ...FILTRES_VIDES };
	for (const k of Object.keys(f)) {
		const v = url.searchParams.get(k);
		if (v != null) f[k] = v;
	}
	return f;
}

export function versRecherche(f) {
	const p = new URLSearchParams();
	for (const [k, v] of Object.entries(f)) if (v && v !== FILTRES_VIDES[k]) p.set(k, v);
	const s = p.toString();
	return s ? `?${s}` : '';
}

const norm = (s) =>
	(s || '')
		.toString()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase();

/** annee : saison utilisée pour le filtre « bilan de la saison » (sélecteur de la barre du haut) */
export function filtrerNids(nids, f, { controlesParNid, config, annee = new Date().getFullYear() }) {
	const q = norm(f.q).trim();
	const res = [];
	for (const n of nids) {
		if (f.etat === 'actifs' && !estActif(n)) continue;
		if (f.etat === 'inactifs' && estActif(n)) continue;
		if (f.etat && !['actifs', 'inactifs', 'tous'].includes(f.etat) && n.etat !== f.etat) continue;
		if (f.commune && n.commune !== f.commune) continue;
		if (f.statut && n.statutBoisement !== f.statut) continue;
		if (f.decouvreur && !(n.decouvreurs || []).includes(f.decouvreur)) continue;
		if (f.aControler === '1' && !n.aControler) continue;
		const ctrl = controlesParNid.get(n.id) || [];
		// un nid peut avoir servi à plusieurs espèces : il suffit que l'une d'elles corresponde
		const especes = especesConnues(n, ctrl);
		if (f.espece === '__inconnue' ? especes.length : f.espece && !especes.includes(f.espece)) continue;
		if (f.bilan) {
			const b = bilanSaison(n, ctrl, annee, config);
			if (f.bilan === 'non_controle' && b) continue;
			if (f.bilan === 'controle' && !b) continue;
			if (f.bilan === 'occupe' && !b?.occupe) continue;
			if (['jeunes', 'couple', 'autre'].includes(f.bilan) && b?.categorie !== f.bilan) continue;
		}
		if (q) {
			const texte = norm(
				[n.code, n.id, n.commune, n.lieuDit, n.boisement, n.remarque, ...especes, ...(n.decouvreurs || [])].join(' ')
			);
			if (!q.split(/\s+/).every((mot) => texte.includes(mot))) continue;
		}
		res.push({ nid: n, dernier: dernierControle(ctrl), controleCetteSaison: ctrl.some((o) => o.annee === annee) });
	}
	const cleDernier = (r) => r.dernier?.date || (r.dernier ? `${r.dernier.annee}` : '');
	if (f.tri === 'commune') res.sort((a, b) => (a.nid.commune || '').localeCompare(b.nid.commune || '', 'fr') || a.nid.code.localeCompare(b.nid.code));
	else if (f.tri === 'recent') res.sort((a, b) => cleDernier(b).localeCompare(cleDernier(a)));
	else if (f.tri === 'a_faire')
		res.sort((a, b) => a.controleCetteSaison - b.controleCetteSaison || b.nid.aControler - a.nid.aControler || a.nid.code.localeCompare(b.nid.code));
	else if (f.tri === 'ancien') res.sort((a, b) => cleDernier(a).localeCompare(cleDernier(b)));
	else res.sort((a, b) => a.nid.code.localeCompare(b.nid.code));
	return res;
}

export function valeursDistinctes(nids, champ) {
	const s = new Set();
	for (const n of nids) {
		const v = n[champ];
		if (Array.isArray(v)) v.forEach((x) => x && s.add(x));
		else if (v) s.add(v);
	}
	return [...s].sort((a, b) => a.localeCompare(b, 'fr'));
}
