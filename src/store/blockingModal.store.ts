import { create } from "zustand";

/**
 * Pop-ups bloquantes de l'app, par ordre de priorité décroissante.
 * Deux Modal React Native affichées en même temps se gênent (iOS n'en présente
 * qu'une) : chaque pop-up déclare ici qu'elle « veut » s'afficher et ne se montre
 * que si aucune pop-up plus prioritaire n'est demandée.
 */
export const BLOCKING_MODAL_PRIORITY = [
  "tripGate", // démarrer / terminer le trajet (conducteur)
  "driverEndTrip", // récap + confirmation / signalement (conducteur)
  "passengerEndTrip", // confirmation / signalement (passager)
] as const;

export type BlockingModalKey = (typeof BLOCKING_MODAL_PRIORITY)[number];

type BlockingModalState = {
  wants: Record<BlockingModalKey, boolean>;
  setWants: (key: BlockingModalKey, value: boolean) => void;
};

export const useBlockingModalStore = create<BlockingModalState>((set) => ({
  wants: { tripGate: false, driverEndTrip: false, passengerEndTrip: false },
  setWants: (key, value) =>
    set((state) =>
      state.wants[key] === value
        ? state
        : { wants: { ...state.wants, [key]: value } },
    ),
}));

/** Vrai si une pop-up plus prioritaire que `key` demande à s'afficher. */
export const isPreemptedSelector =
  (key: BlockingModalKey) =>
  (state: BlockingModalState): boolean => {
    for (const other of BLOCKING_MODAL_PRIORITY) {
      if (other === key) return false;
      if (state.wants[other]) return true;
    }
    return false;
  };

/** Vrai si au moins une pop-up bloquante est demandée (ex. masquer la pop-up commission). */
export const anyBlockingModalSelector = (state: BlockingModalState): boolean =>
  BLOCKING_MODAL_PRIORITY.some((key) => state.wants[key]);

/**
 * Écrans sur lesquels les pop-ups bloquantes s'effacent :
 * la carte du trajet en cours (on y termine avec le bouton) et les écrans de
 * signalement ouverts depuis ces pop-ups.
 */
export const isBlockingModalHiddenOnScreen = (
  segments: readonly string[],
): boolean => {
  if (segments[0] === "(auth)") return true;
  const last = segments[segments.length - 1];
  return (
    last === "active-trip" || last === "report" || last === "report-passenger"
  );
};
