import { initializeApp } from 'firebase/app';
import {
	initializeAuth,
	browserPopupRedirectResolver,
	indexedDBLocalPersistence,
	browserLocalPersistence,
	connectAuthEmulator
} from 'firebase/auth';
import {
	initializeFirestore,
	persistentLocalCache,
	persistentMultipleTabManager,
	connectFirestoreEmulator
} from 'firebase/firestore';

const env = import.meta.env;
export const emulateurs = env.VITE_EMULATEURS === '1';

const config = emulateurs
	? { apiKey: 'demo', authDomain: 'demo-nids.firebaseapp.com', projectId: 'demo-nids', appId: 'demo' }
	: {
			apiKey: env.VITE_FIREBASE_API_KEY,
			authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
			projectId: env.VITE_FIREBASE_PROJECT_ID,
			storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
			messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
			appId: env.VITE_FIREBASE_APP_ID
		};

const reelle = Boolean(config.apiKey && config.projectId);
export const configuree = reelle || Boolean(import.meta.env.DEV && env.VITE_DEMO);

export const app = initializeApp(reelle ? config : { apiKey: 'absent', projectId: 'absent', appId: 'absent' });

// La session reste ouverte sur l'appareil (y compris hors ligne) jusqu'à la déconnexion
// le résolveur traite aussi le retour d'une connexion Google par redirection
export const auth = initializeAuth(app, {
	persistence: [indexedDBLocalPersistence, browserLocalPersistence],
	popupRedirectResolver: browserPopupRedirectResolver
});

// Cache local persistant : toutes les données lues restent consultables hors ligne,
// et les saisies hors ligne sont conservées puis envoyées au retour du réseau.
export const db = initializeFirestore(app, {
	localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

if (emulateurs) {
	const hote = location.hostname;
	connectAuthEmulator(auth, `http://${hote}:9099`, { disableWarnings: true });
	connectFirestoreEmulator(db, hote, 8080);
}
