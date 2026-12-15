/**
 * Affichage des détails d'un trajet.
 *
 * onlyDriverInfo = true : le passager n'a pas de trajet propre à l'écran, son
 * départ et son arrivée sont ceux du chauffeur (fiche passager « Mon trajet »,
 * fiche chauffeur « Demandes acceptées », cartes). Les autres informations
 * (date, prix, places, distance, statut) restent affichées.
 *
 * Valeur par défaut de tous les sheets de détail ; chaque sheet accepte aussi
 * le paramètre `onlyDriverInfo` pour être réglé séparément. Passer à false
 * réaffiche les points de prise en charge / dépose propres à chaque passager.
 */
export const ONLY_DRIVER_INFO_DEFAULT = true;
