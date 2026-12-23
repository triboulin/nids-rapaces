// Messages temporaires affichés en bas de l'écran
class Notifications {
	liste = $state([]);
	#n = 0;

	afficher(message, type = 'info', dureeMs = 5000) {
		const id = ++this.#n;
		this.liste.push({ id, message, type });
		if (dureeMs) setTimeout(() => this.fermer(id), dureeMs);
		return id;
	}

	succes(message) {
		return this.afficher(message, 'succes');
	}

	erreur(message) {
		return this.afficher(message, 'erreur', 10000);
	}

	fermer(id) {
		this.liste = this.liste.filter((t) => t.id !== id);
	}
}

export const notifications = new Notifications();
