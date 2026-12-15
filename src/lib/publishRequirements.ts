import type { UserApi, VehicleTypeApi } from "@/src/types/api";

/**
 * Règles de publication d'un trajet, vérifiées juste après le choix du véhicule.
 * Mêmes règles que le serveur (ilicoo-web : src/lib/driver-documents.ts) : le
 * conducteur est bloqué dès l'étape « Véhicule » au lieu de l'être à la fin.
 *
 *  A) Voiture : permis de conduire obligatoire (et validé), même si le compte
 *     est déjà vérifié.
 *  B) Moto    : pas de permis demandé, mais le compte doit être vérifié.
 */
export type PublishRestrictionCode =
  | "PERMIT_MISSING"
  | "PERMIT_PENDING"
  | "ACCOUNT_DOCUMENTS_MISSING"
  | "ACCOUNT_PENDING";

export type PublishRestriction = {
  code: PublishRestrictionCode;
  title: string;
  message: string;
  /** Libellé du bouton d'action ; absent quand il n'y a qu'à patienter. */
  actionLabel?: string;
};

type Profile = Pick<
  UserApi,
  "isVerified" | "isPermitVerified" | "permitPhoto" | "identityPhoto" | "image"
>;

const hasText = (value?: string | null): boolean => Boolean(value?.trim());

export const getPublishRestriction = (
  profile: Profile | null | undefined,
  vehicleType: VehicleTypeApi,
): PublishRestriction | null => {
  if (vehicleType === "CAR") {
    if (!hasText(profile?.permitPhoto)) {
      return {
        code: "PERMIT_MISSING",
        title: "Permis de conduire requis",
        message:
          "Pour publier un trajet en voiture, vous devez renseigner votre permis de conduire, même si votre compte est déjà vérifié.",
        actionLabel: "Ajouter mon permis",
      };
    }
    if (!profile?.isPermitVerified) {
      return {
        code: "PERMIT_PENDING",
        title: "Permis en cours de validation",
        message:
          "Votre permis de conduire est en cours de validation par l'administrateur. Vous pourrez publier un trajet en voiture dès qu'il sera validé.",
      };
    }
  }

  if (profile?.isVerified) return null;

  const hasDocuments =
    hasText(profile?.identityPhoto) && hasText(profile?.image);

  if (!hasDocuments) {
    return {
      code: "ACCOUNT_DOCUMENTS_MISSING",
      title: "Compte non vérifié",
      message:
        vehicleType === "MOTORCYCLE"
          ? "Pour publier un trajet à moto, votre compte doit être vérifié. Ajoutez votre pièce d'identité et votre photo de profil (le permis n'est pas nécessaire)."
          : "Pour publier un trajet, votre compte doit être vérifié. Ajoutez votre pièce d'identité et votre photo de profil.",
      actionLabel: "Compléter mes documents",
    };
  }

  return {
    code: "ACCOUNT_PENDING",
    title: "Compte en cours de vérification",
    message:
      "Vos documents sont en cours de vérification par les administrateurs. Vous pourrez publier un trajet dès que votre compte sera vérifié.",
  };
};
