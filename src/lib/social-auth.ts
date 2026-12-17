import { authClient } from "./auth-client";

/**
 * Connexion / inscription Google (Better Auth crée le compte au besoin).
 * Lève une erreur lisible si l'utilisateur annule ou si la session est absente.
 */
export async function signInWithGoogle(): Promise<void> {
  const response = await authClient.signIn.social({
    provider: "google",
    callbackURL: "/(tabs)",
  });
  if (response.error) {
    throw new Error(
      response.error.message ?? "Erreur lors de la connexion Google",
    );
  }
  const session = await authClient.getSession();
  if (session.error || !session.data?.user) {
    throw new Error("Connexion annulée ou session introuvable.");
  }
}

export const APPLE_UNAVAILABLE_MESSAGE =
  "La connexion avec Apple sera bientôt disponible. Utilisez votre numéro pour continuer.";
