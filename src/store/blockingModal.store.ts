import { useEffect, useState } from "react";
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

/**
 * Délai avant d'afficher une pop-up bloquante. Fermer une Modal native et en
 * ouvrir une autre au même instant (ex. « Terminer le trajet » → récapitulatif,
 * ou pop-up commission → pop-up de fin de trajet) ou en plein changement
 * d'écran peut laisser l'écran figé : la nouvelle n'apparaît pas mais bloque
 * les touches. On laisse donc la précédente finir de se fermer.
 */
const BLOCKING_MODAL_HANDOFF_MS = 400;

/**
 * Déclare qu'une pop-up bloquante veut s'afficher et renvoie si elle doit
 * réellement être visible : aucune pop-up plus prioritaire demandée, et délai
 * de passage de relais écoulé.
 */
export const useBlockingModalVisible = (
  key: BlockingModalKey,
  wants: boolean,
): boolean => {
  const setWants = useBlockingModalStore((s) => s.setWants);
  const preempted = useBlockingModalStore(isPreemptedSelector(key));
  const eligible = wants && !preempted;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setWants(key, wants);
    return () => setWants(key, false);
  }, [key, wants, setWants]);

  useEffect(() => {
    if (!eligible) return;
    const id = setTimeout(() => setReady(true), BLOCKING_MODAL_HANDOFF_MS);
    return () => {
      clearTimeout(id);
      setReady(false);
    };
  }, [eligible]);

  return eligible && ready;
};
