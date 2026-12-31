// Listes fixes de l'application. Les listes modifiables (espèces, personnes, essences, seuils)
// sont dans le document Firestore config/app, éditable depuis l'administration.

export const ROLES = {
	lecteur: 'Lecteur externe',
	participant: 'Participant',
	admin: 'Administrateur'
};
// Du moins au plus de droits
export const NIVEAUX = ['lecteur', 'participant', 'admin'];

export const ETATS = {
	a_rechercher: { libelle: 'Aire à rechercher', couleur: '#8a6d3b' },
	present: { libelle: 'En place', couleur: '#2f6b45' },
	degrade: { libelle: 'Dégradé', couleur: '#b7791f' },
	disparu: { libelle: 'Disparu', couleur: '#9b2c2c' },
	archive: { libelle: 'Archivé', couleur: '#6b6b6b' }
};
// États pour lesquels le nid n'apparaît plus sur la carte par défaut
export const ETATS_INACTIFS = ['disparu', 'archive'];

export const CERTITUDES = {
	certaine: 'Certaine',
	supposee: 'Supposée',
	inconnue: 'Inconnue'
};

export const TAILLES = {
	petit: 'Petit',
	petit_moyen: 'Petit à moyen',
	moyen: 'Moyen',
	moyen_gros: 'Moyen à gros',
	gros: 'Gros',
	tres_gros: 'Très gros'
};

export const STATUTS_BOISEMENT = {
	domanial: 'Domanial',
	communal: 'Communal',
	prive: 'Privé',
	sectional: 'Sectional'
};

export const OUI_NON = { O: 'Oui', N: 'Non', NSP: 'Ne sait pas' };

export const TOPOGRAPHIES = ['haut de pente', 'mi-pente', 'bas de pente', 'plateau', 'plaine'];
export const ORIENTATIONS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest', 'plat'];

export const PRECISIONS_EFFECTIF = {
	exact: 'exact',
	au_moins: 'au moins',
	incertain: 'incertain'
};

// Codes atlas des indices de reproduction (liste du fichier d'origine)
export const INDICES = {
	1: 'Espèce observée en période de reproduction dans un habitat favorable',
	2: 'Mâle chanteur (ou cris de nidification) en période de reproduction',
	3: 'Couple observé dans un habitat favorable',
	4: 'Comportement territorial 2 jours différents à 7 jours ou plus d’intervalle',
	5: 'Parades nuptiales, accouplement ou échange de nourriture entre adultes',
	6: 'Fréquentation d’un site de nid potentiel',
	7: 'Signes ou cris d’inquiétude d’un adulte',
	8: 'Plaque incubatrice (oiseau en main)',
	9: 'Construction d’un nid',
	10: 'Adulte feignant une blessure ou détournant l’attention',
	11: 'Nid utilisé récemment ou coquilles vides',
	12: 'Jeunes fraîchement envolés ou poussins',
	13: 'Adulte entrant ou quittant un site de nid',
	14: 'Adulte transportant sacs fécaux ou nourriture pour les jeunes',
	15: 'Nid avec adulte couvant ou contenant des œufs',
	16: 'Nid avec jeunes (vus ou entendus)'
};

export const CATEGORIES = {
	// libelle : légende des cartes ; bilan : résultat d'un contrôle ou d'une saison pour un nid ;
	// texte : couleur du texte posé sur la couleur, blanc par défaut
	jeunes: { libelle: 'Jeunes au nid', bilan: 'Jeunes au nid', couleur: '#2b8a3e' },
	couple: { libelle: 'Nid occupé', bilan: 'Nid occupé', couleur: '#e03131' },
	autre: { libelle: 'Contrôlé, non occupé', bilan: 'Contrôlé, non occupé', couleur: '#f2b705', texte: '#3d2f00' }
};
// Sur les cartes, s'ajoutent les nids sans contrôle dans la saison. L'ordre est celui des légendes.
export const CATEGORIES_CARTE = {
	non_controle: { libelle: 'Non contrôlé', couleur: '#5c7c9c' },
	autre: CATEGORIES.autre,
	couple: CATEGORIES.couple,
	jeunes: CATEGORIES.jeunes
};

// Valeurs par défaut si config/app n'existe pas encore
export const CONFIG_DEFAUT = {
	especes: [
		'Aigle botté', 'Autour des palombes', 'Bondrée apivore', 'Buse variable', 'Circaète Jean-le-Blanc',
		'Elanion blanc', "Epervier d'Europe", 'Faucon crécerelle', 'Faucon hobereau', 'Grand corbeau',
		'Milan noir', 'Milan royal'
	],
	essences: [],
	personnes: [],
	codesJeunes: [12, 14, 16],
	codesCouple: [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15],
	nonRevusAnnees: 2,
	// rôle minimal pour voir la page Requêtes
	accesRequetes: 'admin',
	periodesSensibles: {}
};

/** Serveur qui garde les commentaires des testeurs (dépôt privé triboulin/retours) */
export const ADRESSE_RETOURS = import.meta.env.VITE_RETOURS || 'https://retours.k3s.triboulin.fr';
