// Export Excel (tous les rôles), sauvegarde et restauration complètes (administrateurs).
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase.js';
import { usage } from './usage.js';
import { noterExport, noterSaisie } from './journal.js';
import { donnees } from './donnees.svelte.js';
import { libelleBilan } from './affichage.js';
import { versLambert93 } from './geo.js';
import {
	CATEGORIES,
	CERTITUDES,
	ETATS,
	INDICES,
	OUI_NON,
	PRECISIONS_EFFECTIF,
	STATUTS_BOISEMENT,
	TAILLES
} from './constantes.js';
import {
	anneesSuivies,
	bilanSaison,
	categorieControle,
	cleDate,
	dernierControle,
	derniereEspece,
	derniereOccupation,
	especesObservees,
	trierParDate
} from './regles.js';

const date = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null);

/** Qui a saisi la donnée : le nom enregistré à la saisie, ou la personne d'origine pour l'import */
const saisiPar = (o) => o.saisiPar || (o.auteurImport ? `${o.auteurImport} (import)` : null);

function telechargerFichier(blob, nom) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = nom;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function horodatage() {
	return new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h');
}

/**
 * Classeur Excel : une feuille par type d'objet, une information par colonne.
 * selection : { nids, criteres } pour n'exporter que ces nids (dans l'ordre donné) avec leurs observations et leurs
 * états ; `criteres` ([[nom, valeur]]) est recopié dans une feuille « Sélection ». Sans selection : toute la base.
 */
export async function exporterExcel(selection = null) {
	const XLSX = await import('xlsx');
	const ids = selection && new Set(selection.nids.map((n) => n.id));
	const garder = (liste) => (ids ? liste.filter((x) => ids.has(x.nidId)) : liste);
	const nids = selection?.nids ?? [...donnees.nids].sort((a, b) => a.code.localeCompare(b.code));
	const observations = garder(donnees.observations);
	const etats = garder(donnees.etats);
	const { coords, config, controlesParNid, nidsParId, estParticipant } = donnees;
	const essences = new Map(config.essences.map((e) => [e.code, e.nom]));

	const lignesNids = nids.map((n) => {
		const ctrl = controlesParNid.get(n.id) || [];
		const dernier = dernierControle(ctrl);
		const esp = derniereEspece(n, ctrl);
		const c = coords.get(n.id);
		const l93 = c ? versLambert93(c.lat, c.lon) : null;
		const ligne = {
			Code: n.code,
			Commune: n.commune,
			'Lieu-dit': n.lieuDit,
			'Nom du boisement': n.boisement,
			'Statut du boisement': STATUTS_BOISEMENT[n.statutBoisement] ?? null,
			Parcelle: n.parcelle
		};
		if (estParticipant) {
			Object.assign(ligne, {
				Latitude: c?.lat ?? null,
				Longitude: c?.lon ?? null,
				'X Lambert 93': l93 ? Math.round(l93.x) : null,
				'Y Lambert 93': l93 ? Math.round(l93.y) : null,
				'Précision GPS (m)': c?.precisionM ?? null
			});
		}
		Object.assign(ligne, {
			'Arbre porteur': essences.get(n.arbre) || n.arbre,
			'Découvert par': (n.decouvreurs || []).join(', '),
			'Découvert le': date(n.dateDecouverte),
			'Découvert en': n.anneeDecouverte,
			'Découverte (texte d’origine)': n.dateDecouverteTexte,
			'Taille du nid': TAILLES[n.taille] ?? null,
			'Hauteur (m)': n.hauteurM,
			Topographie: n.topographie,
			Orientation: n.orientation,
			Lierre: OUI_NON[n.lierre] ?? null,
			'Indices d’occupation à la découverte du nid': OUI_NON[n.occupationDecouverte] ?? null,
			'Dernière espèce vue': esp && !esp.origine ? esp.espece : null,
			'Vue en': esp?.annee ?? null,
			'Espèces observées': especesObservees(ctrl).map((e) => `${e.espece} (${e.annees.join(', ')})`).join(' ; ') || null,
			'Espèce du fichier d’origine': n.espece ?? null,
			'Certitude (fichier d’origine)': n.espece ? (CERTITUDES[n.certitudeEspece] ?? null) : null,
			État: ETATS[n.etat]?.libelle ?? n.etat,
			'Date de l’état': date(n.etatDate),
			'Commentaire état': n.etatCommentaire,
			'Nombre de contrôles': ctrl.length,
			'Dernier contrôle': dernier ? date(dernier.date) || dernier.annee : null,
			'Dernière année occupée': derniereOccupation(n, ctrl, config),
			'À contrôler': n.aControler ? 'Oui' : null,
			Remarque: n.remarque,
			'Saisi par': saisiPar(n)
		});
		return ligne;
	});

	const lignesControles = trierParDate(observations, false).map((o) => {
		const n = nidsParId.get(o.nidId);
		return {
			Nid: donnees.codeNid(o.nidId),
			Date: date(o.date),
			Année: o.annee,
			Commune: n?.commune ?? null,
			'Nom du boisement': n?.boisement ?? null,
			'Statut du boisement': STATUTS_BOISEMENT[n?.statutBoisement] ?? null,
			'Espèce observée': o.espece,
			Observateurs: (o.observateurs || []).join(', '),
			'Saisi par': saisiPar(o),
			'Indice de reproduction': o.indiceRepro,
			'Libellé de l’indice': INDICES[o.indiceRepro] ?? null,
			'Non occupé / nid vide': o.nonOccupe ? 'Oui' : null,
			'Nb poussins': o.nbPoussins,
			'Précision poussins': PRECISIONS_EFFECTIF[o.nbPoussinsPrecision] ?? null,
			'Nb jeunes à l’envol': o.nbJeunesEnvol,
			'Précision jeunes': PRECISIONS_EFFECTIF[o.nbJeunesEnvolPrecision] ?? null,
			Catégorie: libelleBilan(categorieControle(o, config), o.nonOccupe),
			Remarque: o.remarque
		};
	});

	const annees = anneesSuivies(observations);
	const lignesSaisons = [];
	for (const n of nids) {
		const ctrl = controlesParNid.get(n.id) || [];
		for (const a of annees) {
			const b = bilanSaison(n, ctrl, a, config);
			if (!b) continue;
			lignesSaisons.push({
				Nid: n.code,
				Année: a,
				Commune: n.commune,
				Espèce: b.espece,
				Bilan: libelleBilan(b.categorie, b.vide),
				Occupé: b.occupe ? 'Oui' : 'Non',
				'Indice max': b.indiceMax,
				'Poussins (max)': b.poussins?.n ?? null,
				'Jeunes à l’envol (max)': b.jeunes?.n ?? null,
				'Nb contrôles': b.nbControles,
				'Dernier contrôle': date(b.dernierControle.date)
			});
		}
	}
	lignesSaisons.sort((x, y) => y.Année - x.Année || x.Nid.localeCompare(y.Nid));

	const lignesEtats = [...etats]
		.sort((a, b) => (a.nidId + a.date).localeCompare(b.nidId + b.date))
		.map((e) => ({
			Nid: donnees.codeNid(e.nidId),
			Date: date(e.date),
			État: ETATS[e.etat]?.libelle ?? e.etat,
			Commentaire: e.commentaire,
			Par: e.par
		}));

	const lignesIndices = Object.entries(INDICES).map(([k, v]) => ({
		Code: Number(k),
		Libellé: v,
		Catégorie: config.codesJeunes.includes(Number(k))
			? CATEGORIES.jeunes.libelle
			: config.codesCouple.includes(Number(k))
				? CATEGORIES.couple.libelle
				: 'Pas un indice d’occupation'
	}));

	const wb = XLSX.utils.book_new();
	const ajouter = (lignes, nom) => {
		if (!lignes.length) return; // sélection sans observation, par exemple
		const ws = XLSX.utils.json_to_sheet(lignes, { cellDates: true, dateNF: 'dd/mm/yyyy' });
		const entetes = Object.keys(lignes[0] || {});
		ws['!cols'] = entetes.map((h) => ({
			wch: Math.min(50, Math.max(h.length + 2, ...lignes.slice(0, 200).map((l) => String(l[h] ?? '').length)))
		}));
		ws['!autofilter'] = { ref: ws['!ref'] };
		XLSX.utils.book_append_sheet(wb, ws, nom);
	};
	ajouter(lignesNids, 'Nids');
	ajouter(lignesControles, 'Contrôles');
	ajouter(lignesSaisons, 'Bilans par saison');
	ajouter(lignesEtats, 'Historique des états');
	ajouter(lignesIndices, 'Indices de reproduction');
	if (selection) {
		ajouter(
			[...selection.criteres, ['Nombre de nids', nids.length], ['Exporté le', new Date().toLocaleDateString('fr-FR')]].map(
				([Critère, Valeur]) => ({ Critère, Valeur })
			),
			'Sélection'
		);
	}
	const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true });
	telechargerFichier(
		new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
		`nids-rapaces${selection ? '_selection' : ''}_${horodatage()}.xlsx`
	);
	const contenu = `${lignesNids.length} nids, ${lignesControles.length} observations, ${estParticipant ? 'avec' : 'sans'} les positions`;
	const criteres = selection?.criteres.map(([, v]) => v).join(', ');
	noterExport(donnees.profil, 'excel', selection ? `Sélection : ${contenu} (${criteres})` : `Tout : ${contenu}`);
	return { nids: lignesNids.length, controles: lignesControles.length };
}

// ---------------------------------------------------------------- sauvegarde / restauration

export const COLLECTIONS_SAUVEGARDE = ['nids', 'coords', 'observations', 'etats', 'config', 'users', 'invitations'];

/** Un tableau simple (résultat d'une requête) dans un classeur Excel. `lignes` : tableau de tableaux, en-têtes compris */
export async function exporterTableau(lignes, titre) {
	const XLSX = await import('xlsx');
	const wb = XLSX.utils.book_new();
	const ws = XLSX.utils.aoa_to_sheet(lignes);
	ws['!cols'] = lignes[0].map((_, i) => ({ wch: Math.min(40, Math.max(...lignes.map((l) => String(l[i] ?? '').length)) + 2) }));
	XLSX.utils.book_append_sheet(wb, ws, 'Requête');
	const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
	telechargerFichier(
		new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
		`requete-${titre}_${horodatage()}.xlsx`
	);
	noterExport(donnees.profil, 'requete', titre);
}

/** Sauvegarde complète lue directement sur le serveur (administrateurs) */
export async function sauvegarder() {
	const collections = {};
	for (const nom of COLLECTIONS_SAUVEGARDE) {
		const s = await getDocs(collection(db, nom));
		usage.ajouter('lectures', Math.max(1, s.size));
		collections[nom] = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
	}
	const dump = {
		format: 'suivi-nids-sauvegarde',
		version: 1,
		exporteLe: new Date().toISOString(),
		collections
	};
	telechargerFichier(
		new Blob([JSON.stringify(dump, null, 1)], { type: 'application/json' }),
		`sauvegarde-nids-rapaces_${horodatage()}.json`
	);
	noterExport(donnees.profil, 'sauvegarde', 'toute la base, avec les positions et les comptes');
	return Object.fromEntries(Object.entries(collections).map(([k, v]) => [k, Object.keys(v).length]));
}

export function lireSauvegarde(texte) {
	const d = JSON.parse(texte);
	if (d.format !== 'suivi-nids-sauvegarde' || !d.collections) throw new Error('Ce fichier n’est pas une sauvegarde de l’appli.');
	return d;
}

/**
 * Restaure une sauvegarde.
 * mode 'fusion' : écrit les documents du fichier, garde les autres.
 * mode 'remplacement' : en plus, supprime les documents absents du fichier (collections choisies).
 */
export async function restaurer(dump, { collections, mode, progres }) {
	noterSaisie(
		donnees.profil,
		'restauration',
		null,
		() =>
			`${mode === 'remplacement' ? 'remplacement' : 'fusion'} · ${collections.join(', ')}` +
			(dump.exporteLe ? ` · sauvegarde du ${new Date(dump.exporteLe).toLocaleDateString('fr-FR')}` : '')
	);
	const ops = [];
	for (const nom of collections) {
		const docs = dump.collections[nom] || {};
		for (const [id, data] of Object.entries(docs)) ops.push({ type: 'set', ref: doc(db, nom, id), data });
		if (mode === 'remplacement') {
			const existants = await getDocs(collection(db, nom));
			for (const d of existants.docs) if (!(d.id in docs)) ops.push({ type: 'delete', ref: d.ref });
		}
	}
	for (let i = 0; i < ops.length; i += 400) {
		const b = writeBatch(db);
		for (const op of ops.slice(i, i + 400)) {
			if (op.type === 'set') b.set(op.ref, op.data);
			else b.delete(op.ref);
		}
		await b.commit();
		usage.ajouter('ecritures', Math.min(400, ops.length - i));
		progres?.(Math.min(i + 400, ops.length), ops.length);
	}
	return ops.length;
}

export { cleDate };
