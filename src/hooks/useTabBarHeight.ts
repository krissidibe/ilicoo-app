import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Hauteur utile de la barre d'onglets (icône + libellé), hors zone système. */
export const TAB_BAR_CONTENT_HEIGHT = 56;

/**
 * Hauteur réelle de la barre d'onglets : contenu + zone système du bas
 * (barre de navigation Android à 3 boutons ou gestuelle, indicateur iOS).
 * Une hauteur fixe fait passer les libellés sous la barre système Android.
 */
export function useTabBarHeight(): { height: number; bottomInset: number } {
  const { bottom } = useSafeAreaInsets();
  return { height: TAB_BAR_CONTENT_HEIGHT + bottom, bottomInset: bottom };
}
