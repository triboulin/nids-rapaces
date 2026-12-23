// Connexion en cours (fenêtre Google ouverte, mot de passe envoyé) : la mise à jour automatique
// de l'appli attend la fin, sinon le rechargement de la page interromprait la connexion.
export const etatConnexion = $state({ enCours: false });
