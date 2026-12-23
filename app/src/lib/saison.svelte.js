// Saison affichée (sélecteur de la barre du haut), partagée par la synthèse, la liste des nids et la carte.
// Gardée pour la session seulement : à chaque ouverture de l'appli on revient à l'année en cours.
const CLE = 'nids71.saison';
const stockage = typeof sessionStorage !== 'undefined' ? sessionStorage : null;

class Saison {
	courante = new Date().getFullYear();
	annee = $state(Number(stockage?.getItem(CLE)) || new Date().getFullYear());

	choisir(a) {
		this.annee = Number(a);
		stockage?.setItem(CLE, String(this.annee));
	}
}

export const saison = new Saison();
