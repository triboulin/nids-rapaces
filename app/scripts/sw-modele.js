// Service worker de l'application — généré au build par scripts/generer-sw.js
const VERSION = '__VERSION__';
const FICHIERS = __FICHIERS__;
const CACHE_APP = `app-${VERSION}`;
const CACHE_TUILES = 'tuiles-ign';

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE_APP).then((c) => c.addAll(FICHIERS)));
});

self.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((cles) => Promise.all(cles.filter((k) => k.startsWith('app-') && k !== CACHE_APP).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('message', (e) => {
	if (e.data === 'ACTIVER') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
	const req = e.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);

	// Tuiles IGN : le cache d'abord (cartes pré-téléchargées), puis le réseau
	if (url.hostname === 'data.geopf.fr') {
		e.respondWith(
			caches.open(CACHE_TUILES).then(async (cache) => {
				const enCache = await cache.match(req.url, { ignoreVary: true });
				if (enCache) return enCache;
				try {
					const r = await fetch(req);
					if (r.ok || r.type === 'opaque') cache.put(req.url, r.clone());
					return r;
				} catch {
					return new Response('', { status: 504 });
				}
			})
		);
		return;
	}

	if (url.origin !== self.location.origin) return; // Firebase et le reste : non interceptés
	if (url.pathname.startsWith('/__/')) return; // pages de connexion Firebase (Google)

	// Pages : toujours l'appli (une seule page), depuis le réseau si possible
	if (req.mode === 'navigate') {
		e.respondWith(
			fetch(req)
				.then((r) => (r.ok ? r : caches.match('/index.html')))
				.catch(() => caches.match('/index.html'))
		);
		return;
	}

	// Fichiers de l'appli : depuis le cache
	e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});
