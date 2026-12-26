// Requêtes croisées sur les nids (page /requetes). Sans dépendance à Firebase ni à l'interface.
import { ETATS, OUI_NON, ORIENTATIONS, STATUTS_BOISEMENT, TAILLES, TOPOGRAPHIES } from './constantes.js';
import { anneesSuivies, bilanSaison, especesConnues, parNid } from './regles.js';

export const SOURCES = {
	saisons: { nom: 'Contrôles, saison par saison', aide: 'Un nid compte une fois pour chaque année où il a été contrôlé.' },
	nids: { nom: 'Nids', aide: 'Chaque nid compte une fois, contrôlé ou non, disparus et archivés compris.' }
};

const BILANS = { jeunes: 'Avec jeunes', couple: 'Occupé, sans jeunes repérés', autre: 'Contrôlé, non occupé' };
const propre = (s) => s?.toString().trim() || null;
const tranche = (h) => {
	if (h == null || h === '') return null;
	const d = Math.floor(Number(h) / 5) * 5;
	return `${d} à ${d + 4} m`;
};

/**
 * Caractéristiques que l'on peut croiser. `val` retourne un texte, une liste de textes, ou null si non renseigné.
 * `ordre` : ordre fixe des valeurs ; `tri: 'valeur'` : ordre alphabétique ou numérique ; sinon, du plus au moins fréquent.
 */
export const DIMENSIONS = {
	espece: {
		nom: 'Espèce',
		tri: 'valeur',
		// l'espèce vient des observations de la saison ; pour un nid entier, toutes celles qu'on y connaît
		val: (l) => (l.bilan ? l.bilan.especes : especesConnues(l.nid, l.controles))
	},
	annee: { nom: 'Saison', source: 'saisons', tri: 'valeur', val: (l) => String(l.bilan.annee) },
	bilan: { nom: 'Bilan de la saison', source: 'saisons', ordre: Object.values(BILANS), val: (l) => BILANS[l.bilan.categorie] },
	arbre: { nom: 'Arbre porteur', val: (l, c) => c.essences?.get(l.nid.arbre) || propre(l.nid.arbre) },
	hauteur: { nom: 'Hauteur du nid', tri: 'valeur', val: (l) => tranche(l.nid.hauteurM) },
	taille: { nom: 'Taille du nid', ordre: Object.values(TAILLES), val: (l) => TAILLES[l.nid.taille] },
	topographie: { nom: 'Topographie', ordre: TOPOGRAPHIES, val: (l) => propre(l.nid.topographie) },
	orientation: { nom: 'Orientation', ordre: ORIENTATIONS, val: (l) => propre(l.nid.orientation) },
	lierre: { nom: 'Lierre', ordre: Object.values(OUI_NON), val: (l) => OUI_NON[l.nid.lierre] },
	statutBoisement: { nom: 'Statut du boisement', val: (l) => STATUTS_BOISEMENT[l.nid.statutBoisement] },
	boisement: { nom: 'Nom du boisement', val: (l) => propre(l.nid.boisement) },
	commune: { nom: 'Commune', val: (l) => propre(l.nid.commune) },
	etat: { nom: 'État actuel du nid', ordre: Object.values(ETATS).map((e) => e.libelle), val: (l) => ETATS[l.nid.etat]?.libelle },
	anneeDecouverte: { nom: 'Année de découverte', tri: 'valeur', val: (l) => propre(l.nid.anneeDecouverte) },
	decouvreur: { nom: 'Découvert par', val: (l) => l.nid.decouvreurs || [] }
};

const occupe = (l) => l.bilan.occupe;
const part = (num, den) => ({ valeur: den ? num / den : null, detail: `${num}/${den}`, pourcent: true });
const moyenne = (vals) => ({ valeur: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, detail: `sur ${vals.length}` });

export const MESURES = {
	nombre: { nom: 'Nombre', calcul: (ls) => ({ valeur: ls.length, detail: null }) },
	occupation: {
		nom: 'Taux d’occupation (parmi les contrôlés)',
		source: 'saisons',
		// un nid vide n'appartient à aucune espèce : le taux n'aurait pas de sens
		sansEspece: true,
		calcul: (ls) => part(ls.filter(occupe).length, ls.length)
	},
	jeunes: {
		nom: 'Part avec jeunes (parmi les occupés)',
		source: 'saisons',
		calcul: (ls) => part(ls.filter((l) => l.bilan.categorie === 'jeunes').length, ls.filter(occupe).length)
	},
	envol: {
		nom: 'Jeunes à l’envol, moyenne par nid (quand c’est noté)',
		source: 'saisons',
		calcul: (ls) => moyenne(ls.map((l) => l.bilan.jeunes?.n).filter((n) => n != null))
	},
	hauteur: {
		nom: 'Hauteur moyenne du nid (m)',
		calcul: (ls) => moyenne(ls.map((l) => l.nid.hauteurM).filter((h) => h != null && h !== '').map(Number))
	}
};

export const EXEMPLES = [
	{ nom: 'Arbres par espèce', source: 'saisons', ligne: 'espece', colonne: 'arbre', mesure: 'nombre' },
	{ nom: 'Hauteur par espèce', source: 'saisons', ligne: 'espece', colonne: 'hauteur', mesure: 'nombre' },
	{ nom: 'Réussite par espèce et saison', source: 'saisons', ligne: 'espece', colonne: 'annee', mesure: 'jeunes' },
	{ nom: 'Occupation selon le boisement', source: 'saisons', ligne: 'statutBoisement', colonne: 'annee', mesure: 'occupation' },
	{ nom: 'Taille et arbre', source: 'nids', ligne: 'arbre', colonne: 'taille', mesure: 'nombre' }
];

export const disponible = (x, source) => !x.source || x.source === source;

/** Lignes de base : un nid, ou un nid pour une saison contrôlée */
export function lignesDeBase(source, nids, observations, config) {
	const groupes = parNid(observations);
	const res = [];
	for (const nid of nids) {
		const controles = groupes.get(nid.code) || [];
		if (source === 'nids') res.push({ nid, controles, bilan: null });
		else for (const a of anneesSuivies(controles)) res.push({ nid, controles, bilan: bilanSaison(nid, controles, a, config) });
	}
	return res;
}

/** Valeurs d'une caractéristique pour une ligne ; [null] si elle n'est pas renseignée */
function valeurs(dim, l, ctx) {
	const v = DIMENSIONS[dim].val(l, ctx);
	const liste = [...new Set((Array.isArray(v) ? v : [v]).filter(Boolean))];
	return liste.length ? liste : [null];
}

/** filtres : [{ dim, valeur }]. Deux valeurs d'une même caractéristique s'ajoutent, deux caractéristiques se croisent. */
export function filtrer(lignes, filtres, ctx = {}) {
	const parDim = Map.groupBy
		? Map.groupBy(filtres, (f) => f.dim)
		: filtres.reduce((m, f) => m.set(f.dim, [...(m.get(f.dim) || []), f]), new Map());
	return lignes.filter((l) =>
		[...parDim].every(([dim, fs]) => {
			const v = valeurs(dim, l, ctx);
			return fs.some((f) => v.includes(f.valeur));
		})
	);
}

/** Valeurs existantes d'une caractéristique, triées, « non renseigné » (null) en dernier */
export function valeursTriees(dim, lignes, ctx = {}) {
	const n = new Map();
	for (const l of lignes) for (const v of valeurs(dim, l, ctx)) n.set(v, (n.get(v) || 0) + 1);
	const { ordre, tri } = DIMENSIONS[dim];
	const rang = (v) => (ordre.includes(v) ? ordre.indexOf(v) : ordre.length);
	const alpha = (a, b) => a.localeCompare(b, 'fr', { numeric: true });
	return [...n.keys()].sort((a, b) => {
		if (a === null || b === null) return (a === null) - (b === null);
		if (ordre) return rang(a) - rang(b) || alpha(a, b);
		if (tri === 'valeur') return alpha(a, b);
		return n.get(b) - n.get(a) || alpha(a, b);
	});
}

/**
 * Tableau croisé. Une ligne de base qui a plusieurs valeurs (deux espèces, deux découvreurs) compte dans chacune,
 * mais une seule fois dans les totaux.
 */
export function croiser(lignes, { ligne, colonne = '', mesure = 'nombre', sansVides = false }, ctx = {}) {
	const dims = [ligne, colonne].filter(Boolean);
	const base = sansVides ? lignes.filter((l) => dims.every((d) => valeurs(d, l, ctx)[0] !== null)) : lignes;
	const cellule = (ls) => ({ ...MESURES[mesure].calcul(ls), lignes: ls });
	const colonnes = colonne ? valeursTriees(colonne, base, ctx) : [];
	const rangees = valeursTriees(ligne, base, ctx).map((v) => {
		const ls = base.filter((l) => valeurs(ligne, l, ctx).includes(v));
		return {
			valeur: v,
			cellules: colonnes.map((c) => cellule(ls.filter((l) => valeurs(colonne, l, ctx).includes(c)))),
			total: cellule(ls)
		};
	});
	return {
		colonnes,
		rangees,
		totaux: colonnes.map((c) => cellule(base.filter((l) => valeurs(colonne, l, ctx).includes(c)))),
		general: cellule(base)
	};
}
