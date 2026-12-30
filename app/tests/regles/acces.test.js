// Tests des règles d'accès Firestore (firestore.rules), contre l'émulateur.
// Lancement : npm run test:regles   (nécessite Java pour l'émulateur Firestore)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeApp, deleteApp } from 'firebase/app';
import {
	connectFirestoreEmulator,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	increment,
	collection,
	initializeFirestore,
	serverTimestamp,
	setDoc,
	updateDoc
} from 'firebase/firestore';

const PROJET = 'demo-nids';
const HOTE = '127.0.0.1';
const PORT = 8080;
const apps = [];

/** Client Firestore authentifié avec un jeton factice (accepté par l'émulateur) */
function client(uid, email, verifie = true) {
	const app = initializeApp({ projectId: PROJET, apiKey: 'demo' }, `app-${uid ?? 'anonyme'}-${apps.length}`);
	apps.push(app);
	const db = initializeFirestore(app, {});
	connectFirestoreEmulator(db, HOTE, PORT, uid ? { mockUserToken: { sub: uid, user_id: uid, email, email_verified: verifie } } : {});
	return db;
}

/** Écriture directe en contournant les règles (jeton « owner » de l'émulateur) */
async function amorcer(chemin, data) {
	const url = `http://${HOTE}:${PORT}/v1/projects/${PROJET}/databases/(default)/documents/${chemin}`;
	const fields = Object.fromEntries(
		Object.entries(data).map(([k, v]) => [
			k,
			v === null ? { nullValue: null } : typeof v === 'number' ? { doubleValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }
		])
	);
	const r = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
	if (!r.ok) throw new Error(await r.text());
}

const refuse = (p) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });

let admin, alice, bob, lecteur, inconnu, nonVerifie;

beforeAll(async () => {
	await fetch(`http://${HOTE}:${PORT}/emulator/v1/projects/${PROJET}/databases/(default)/documents`, { method: 'DELETE' });
	await amorcer('users/admin', { email: 'admin@x.fr', nom: 'Admin', role: 'admin' });
	await amorcer('users/alice', { email: 'alice@x.fr', nom: 'Alice', role: 'participant' });
	await amorcer('users/bob', { email: 'bob@x.fr', nom: 'Bob', role: 'participant' });
	await amorcer('users/lecteur', { email: 'lecteur@x.fr', nom: 'Lecteur', role: 'lecteur' });
	await amorcer('nids/ALICE_bo_01', { code: 'ALICE_bo_01', createdBy: 'alice', etat: 'present', commune: 'AUXY' });
	await amorcer('coords/ALICE_bo_01', { lat: 46.9, lon: 4.4, createdBy: 'alice' });
	await amorcer('nids/IMPORT_bo_01', { code: 'IMPORT_bo_01', createdBy: null, etat: 'present', auteurImport: 'Alice A' });
	await amorcer('observations/o1', { nidId: 'ALICE_bo_01', createdBy: 'alice', annee: 2026 });
	await amorcer('invitations/nouveau@x.fr', { email: 'nouveau@x.fr', role: 'participant' });
	await amorcer('config/app', { nonRevusAnnees: 2 });

	admin = client('admin', 'admin@x.fr');
	alice = client('alice', 'alice@x.fr');
	bob = client('bob', 'bob@x.fr');
	lecteur = client('lecteur', 'lecteur@x.fr');
	inconnu = client('inconnu', 'inconnu@x.fr');
	nonVerifie = client('alice', 'alice@x.fr', false);
});

afterAll(async () => {
	await Promise.all(apps.map((a) => deleteApp(a)));
});

describe('lecture', () => {
	it('un participant lit nids, positions, observations', async () => {
		await getDocs(collection(bob, 'nids'));
		await getDocs(collection(bob, 'coords'));
		await getDocs(collection(bob, 'observations'));
	});
	it('un lecteur lit les nids et observations, pas les positions', async () => {
		await getDocs(collection(lecteur, 'nids'));
		await getDocs(collection(lecteur, 'observations'));
		await refuse(getDocs(collection(lecteur, 'coords')));
		await refuse(getDoc(doc(lecteur, 'coords', 'ALICE_bo_01')));
	});
	it('un compte sans profil ne lit rien', async () => {
		await refuse(getDocs(collection(inconnu, 'nids')));
	});
	it('un e-mail non vérifié ne lit rien', async () => {
		await refuse(getDocs(collection(nonVerifie, 'nids')));
	});
	it('on ne lit pas le profil des autres (sauf admin)', async () => {
		await refuse(getDoc(doc(bob, 'users', 'alice')));
		await getDoc(doc(bob, 'users', 'bob'));
		await getDoc(doc(admin, 'users', 'alice'));
	});
});

describe('nids', () => {
	it('un participant crée un nid à son nom, pas au nom d’un autre', async () => {
		await setDoc(doc(bob, 'nids', 'BOB_bo_01'), { code: 'BOB_bo_01', createdBy: 'bob', etat: 'present' });
		await refuse(setDoc(doc(bob, 'nids', 'BOB_bo_02'), { code: 'BOB_bo_02', createdBy: 'alice', etat: 'present' }));
	});
	it('un lecteur ne crée rien', async () => {
		await refuse(setDoc(doc(lecteur, 'nids', 'L_bo_01'), { code: 'L_bo_01', createdBy: 'lecteur' }));
	});
	it('un participant change l’état du nid d’un autre, rien d’autre', async () => {
		await updateDoc(doc(bob, 'nids', 'ALICE_bo_01'), { etat: 'degrade', etatDate: '2026-04-01', updatedBy: 'bob' });
		await refuse(updateDoc(doc(bob, 'nids', 'ALICE_bo_01'), { commune: 'SULLY' }));
	});
	it('l’auteur modifie sa fiche et son code, mais pas son auteur ; un autre participant non', async () => {
		await updateDoc(doc(alice, 'nids', 'ALICE_bo_01'), { commune: 'SULLY', code: 'SULLY_bo_01' });
		await refuse(updateDoc(doc(bob, 'nids', 'ALICE_bo_01'), { code: 'BOB_bo_09' }));
		await refuse(updateDoc(doc(alice, 'nids', 'ALICE_bo_01'), { createdBy: 'bob' }));
	});
	it('personne ne déplace le nid d’un autre ; l’auteur et l’admin oui', async () => {
		await refuse(updateDoc(doc(bob, 'coords', 'ALICE_bo_01'), { lat: 47 }));
		await updateDoc(doc(alice, 'coords', 'ALICE_bo_01'), { lat: 46.91 });
		await updateDoc(doc(admin, 'coords', 'ALICE_bo_01'), { lat: 46.92 });
	});
	it('un nid importé (sans auteur) n’est modifiable que par un admin', async () => {
		await refuse(updateDoc(doc(alice, 'nids', 'IMPORT_bo_01'), { commune: 'X' }));
		await updateDoc(doc(admin, 'nids', 'IMPORT_bo_01'), { createdBy: 'alice' });
		await updateDoc(doc(alice, 'nids', 'IMPORT_bo_01'), { commune: 'X' });
	});
	it('seul un admin supprime un nid', async () => {
		await refuse(deleteDoc(doc(alice, 'nids', 'ALICE_bo_01')));
	});
});

describe('observations', () => {
	it('un participant ajoute une observation sur le nid d’un autre', async () => {
		await setDoc(doc(bob, 'observations', 'o2'), { nidId: 'ALICE_bo_01', createdBy: 'bob', annee: 2026 });
	});
	it('il ne modifie pas celle d’un autre ; l’auteur et l’admin oui', async () => {
		await refuse(updateDoc(doc(bob, 'observations', 'o1'), { remarque: 'x' }));
		await updateDoc(doc(alice, 'observations', 'o1'), { remarque: 'corrigé' });
		await updateDoc(doc(admin, 'observations', 'o1'), { remarque: 'corrigé par admin' });
	});
	it('les observateurs sont libres, mais pas le nom de qui a saisi', async () => {
		await updateDoc(doc(alice, 'observations', 'o1'), { observateurs: ['Alice A', 'Un ami de passage'] });
		await refuse(updateDoc(doc(alice, 'observations', 'o1'), { saisiPar: 'Quelqu’un d’autre' }));
	});
	it('l’auteur supprime la sienne, pas celle d’un autre', async () => {
		await refuse(deleteDoc(doc(alice, 'observations', 'o2')));
		await deleteDoc(doc(bob, 'observations', 'o2'));
	});
	it('l’historique des états ne se réécrit pas', async () => {
		await setDoc(doc(bob, 'etats', 'e1'), { nidId: 'ALICE_bo_01', etat: 'degrade', createdBy: 'bob' });
		await refuse(updateDoc(doc(bob, 'etats', 'e1'), { etat: 'present' }));
	});
});

describe('comptes et invitations', () => {
	it('un invité crée son profil avec le rôle de l’invitation, pas un autre', async () => {
		const nouveau = client('nouveau', 'nouveau@x.fr');
		await refuse(setDoc(doc(nouveau, 'users', 'nouveau'), { email: 'nouveau@x.fr', nom: 'N', role: 'admin', personne: null, createdAt: 'x' }));
		await setDoc(doc(nouveau, 'users', 'nouveau'), { email: 'nouveau@x.fr', nom: 'N', role: 'participant', personne: null, createdAt: 'x' });
		await deleteDoc(doc(nouveau, 'invitations', 'nouveau@x.fr'));
	});
	it('sans invitation, pas de profil', async () => {
		await refuse(setDoc(doc(inconnu, 'users', 'inconnu'), { email: 'inconnu@x.fr', nom: 'I', role: 'lecteur', personne: null, createdAt: 'x' }));
	});
	it('un participant ne change pas son propre rôle', async () => {
		await refuse(updateDoc(doc(bob, 'users', 'bob'), { role: 'admin' }));
		await updateDoc(doc(bob, 'users', 'bob'), { nom: 'Bob B' });
	});
	it('seul un admin invite et modifie les paramètres', async () => {
		await refuse(setDoc(doc(bob, 'invitations', 'z@x.fr'), { email: 'z@x.fr', role: 'admin' }));
		await setDoc(doc(admin, 'invitations', 'z@x.fr'), { email: 'z@x.fr', role: 'lecteur' });
		await refuse(setDoc(doc(bob, 'config', 'app'), { nonRevusAnnees: 5 }, { merge: true }));
		await setDoc(doc(admin, 'config', 'app'), { nonRevusAnnees: 3 }, { merge: true });
	});
});


describe('réparation d’une invitation mal enregistrée', () => {
	it('un identifiant aléatoire bloque l’invité, la réparation par un admin le débloque', async () => {
		await amorcer('invitations/idAleatoire', { email: 'casse@x.fr', role: 'lecteur' });
		const casse = client('casse', 'casse@x.fr');
		const profil = { email: 'casse@x.fr', nom: 'C', role: 'lecteur', personne: null, createdAt: 'x' };
		await refuse(setDoc(doc(casse, 'users', 'casse'), profil));
		await setDoc(doc(admin, 'invitations', 'casse@x.fr'), { email: 'casse@x.fr', role: 'lecteur' });
		await deleteDoc(doc(admin, 'invitations', 'idAleatoire'));
		await setDoc(doc(casse, 'users', 'casse'), profil);
	});
});

describe('compteurs de consommation', () => {
	const envoi = (uid, n = 10) => ({
		jour: '2026-12-26',
		ouvertures: increment(1),
		lectures: increment(n),
		ecritures: increment(1),
		personnes: { [uid]: true }
	});
	const ref = (db) => doc(db, 'usage', '2026-12-26');
	it('chacun ajoute les siens, lecteurs compris ; les totaux se cumulent', async () => {
		await setDoc(ref(alice), envoi('alice'), { merge: true });
		await setDoc(ref(lecteur), envoi('lecteur', 5), { merge: true });
		const d = (await getDoc(ref(admin))).data();
		expect(d.lectures).toBe(15);
		expect(d.ouvertures).toBe(2);
		expect(Object.keys(d.personnes).sort()).toEqual(['alice', 'lecteur']);
	});
	it('on ne diminue pas un compteur et on n’inscrit personne d’autre', async () => {
		await refuse(setDoc(ref(alice), envoi('alice', -10), { merge: true }));
		await refuse(setDoc(ref(alice), envoi('bob'), { merge: true }));
		await refuse(setDoc(ref(inconnu), envoi('inconnu'), { merge: true }));
	});
	it('seul un admin les lit', async () => {
		await refuse(getDoc(ref(alice)));
	});
});

describe('journal des connexions et des exports', () => {
	const entree = (uid, type, plus = {}) => ({ uid, nom: uid, appareil: 'Android', le: new Date().toISOString(), recu: serverTimestamp(), type, ...plus });
	it('chaque membre note ses connexions et ses exports, lecteurs compris', async () => {
		await setDoc(doc(alice, 'journalConnexions', 'c1'), entree('alice', 'connexion'));
		await setDoc(doc(lecteur, 'journalConnexions', 'c2'), entree('lecteur', 'ouverture'));
		await setDoc(doc(lecteur, 'journalExports', 'e1'), entree('lecteur', 'excel', { detail: '194 nids' }));
		expect((await getDocs(collection(admin, 'journalConnexions'))).size).toBe(2);
		expect((await getDoc(doc(admin, 'journalExports', 'e1'))).data().detail).toBe('194 nids');
	});
	it('pas au nom d’un autre, pas antidaté, pas sans profil, pas de type inventé', async () => {
		await refuse(setDoc(doc(alice, 'journalConnexions', 'x1'), entree('bob', 'connexion')));
		await refuse(setDoc(doc(alice, 'journalConnexions', 'x2'), entree('alice', 'connexion', { recu: new Date(2020, 0, 1) })));
		await refuse(setDoc(doc(inconnu, 'journalConnexions', 'x3'), entree('inconnu', 'connexion')));
		await refuse(setDoc(doc(alice, 'journalExports', 'x4'), entree('alice', 'autre')));
	});
	it('seul un admin lit, et personne ne modifie ni n’efface une entrée récente', async () => {
		await refuse(getDocs(collection(alice, 'journalConnexions')));
		await refuse(getDocs(collection(lecteur, 'journalExports')));
		await refuse(updateDoc(doc(alice, 'journalConnexions', 'c1'), { nom: 'x' }));
		await refuse(updateDoc(doc(admin, 'journalConnexions', 'c1'), { nom: 'x' }));
		await refuse(deleteDoc(doc(alice, 'journalConnexions', 'c1')));
		await refuse(deleteDoc(doc(admin, 'journalConnexions', 'c1')));
	});
	it('un admin peut effacer une entrée de plus d’un an', async () => {
		const url = `http://${HOTE}:${PORT}/v1/projects/${PROJET}/databases/(default)/documents/journalConnexions/vieux`;
		const fields = { uid: { stringValue: 'alice' }, recu: { timestampValue: '2020-01-01T00:00:00Z' } };
		const r = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
		expect(r.ok).toBe(true);
		await refuse(deleteDoc(doc(alice, 'journalConnexions', 'vieux')));
		await deleteDoc(doc(admin, 'journalConnexions', 'vieux'));
	});
});

describe('journal des saisies', () => {
	const entree = (uid, type, plus = {}) => ({
		uid, nom: uid, appareil: 'Android', le: new Date().toISOString(), recu: serverTimestamp(), type,
		nidId: 'ALICE_bo_01', nidCode: 'ALICE_bo_01', detail: 'x', ...plus
	});
	it('un participant note ses saisies, un admin les lit', async () => {
		await setDoc(doc(alice, 'journalSaisies', 's1'), entree('alice', 'nid_cree', { detail: 'é'.repeat(500) }));
		await setDoc(doc(admin, 'journalSaisies', 's2'), entree('admin', 'restauration'));
		expect((await getDocs(collection(admin, 'journalSaisies'))).size).toBe(2);
	});
	it('refusé : lecteur, nom d’un autre, antidaté, type réservé ou inventé, champ en trop', async () => {
		await refuse(setDoc(doc(lecteur, 'journalSaisies', 'x1'), entree('lecteur', 'obs_creee')));
		await refuse(setDoc(doc(alice, 'journalSaisies', 'x2'), entree('bob', 'obs_creee')));
		await refuse(setDoc(doc(alice, 'journalSaisies', 'x3'), entree('alice', 'obs_creee', { recu: new Date(2020, 0, 1) })));
		await refuse(setDoc(doc(alice, 'journalSaisies', 'x4'), entree('alice', 'restauration')));
		await refuse(setDoc(doc(alice, 'journalSaisies', 'x5'), entree('alice', 'autre')));
		await refuse(setDoc(doc(alice, 'journalSaisies', 'x6'), entree('alice', 'obs_creee', { lat: 46 })));
	});
	it('ni lu par un participant, ni modifié, ni effacé avant un an', async () => {
		await refuse(getDocs(collection(alice, 'journalSaisies')));
		await refuse(updateDoc(doc(admin, 'journalSaisies', 's1'), { detail: 'y' }));
		await refuse(deleteDoc(doc(admin, 'journalSaisies', 's1')));
	});
});

describe('bouton de retours réservé aux testeurs', () => {
	it('la clé n’est lisible que par les testeurs et les admins', async () => {
		await setDoc(doc(admin, 'config', 'retours'), { adresse: 'https://x.fr', cle: 'k' });
		await refuse(getDoc(doc(bob, 'config', 'retours')));
		await refuse(getDoc(doc(lecteur, 'config', 'retours')));
		await updateDoc(doc(admin, 'users', 'bob'), { testeur: true });
		expect((await getDoc(doc(bob, 'config', 'retours'))).data().cle).toBe('k');
		expect((await getDoc(doc(lecteur, 'config', 'app'))).exists()).toBe(true);
	});
	it('on ne se déclare pas testeur soi-même, un testeur ne change pas la clé', async () => {
		await refuse(updateDoc(doc(alice, 'users', 'alice'), { testeur: true }));
		await refuse(setDoc(doc(bob, 'config', 'retours'), { cle: 'z' }));
	});
});
