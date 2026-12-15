import { resolvePlace } from "@/src/utils/placeLookup";
import Constants from "expo-constants";
import React from "react";
import { Alert, Platform } from "react-native";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";

export type PlaceSearchResult = {
  latitude: number;
  longitude: number;
  /** Texte exact de la ligne choisie dans la liste. */
  displayName: string;
};

type Props = {
  placeholder?: string;
  countryCode?: string;
  /** Point choisi dans la liste, coordonnées résolues. */
  onPlaceSelected: (place: PlaceSearchResult) => void;
  /** Texte saisi (sert au filtre des quartiers). */
  onChangeText?: (text: string) => void;
  /** true pendant la récupération des coordonnées de la ligne choisie. */
  onResolvingChange?: (isResolving: boolean) => void;
  /** Focus / saisie / appui sur une ligne : permet d'ignorer un appui carte parasite. */
  onInteraction?: () => void;
};

const QUERY_BASE = {
  language: "fr",
  types: "geocode|establishment",
  radius: 50000,
  location: "12.6392,-8.0029",
};

const REQUEST_URL = {
  useOnPlatform: "all" as const,
  url: "https://maps.googleapis.com/maps/api",
};

const STYLES = {
  container: { flex: 0, zIndex: 1 },
  textInput: {
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0f172a",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  listView: {
    borderRadius: 12,
    marginTop: 4,
    backgroundColor: "white",
    position: "absolute" as const,
    top: 48,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
      },
      android: { elevation: 5 },
    }),
  },
  row: { padding: 12, minHeight: 48 },
  description: { fontSize: 13, color: "#0f172a" },
  separator: { height: 1, backgroundColor: "#f3f4f6" },
};

/**
 * Champ de recherche d'adresse (Google Places) partagé par « Rechercher un
 * trajet » et « Publier un trajet ».
 *
 * Les coordonnées ne sont plus demandées par la librairie (`fetchDetails`) :
 * son unique appel pouvait échouer sans aucun retour. On résout nous-mêmes la
 * ligne choisie (réessais + sources de repli) et on prévient l'utilisateur si
 * vraiment rien ne répond.
 */
export const PlaceSearchInput = ({
  placeholder = "Rechercher un lieu...",
  countryCode = "ml",
  onPlaceSelected,
  onChangeText,
  onResolvingChange,
  onInteraction,
}: Props) => {
  /** Seule la dernière ligne choisie compte si l'utilisateur en touche plusieurs. */
  const requestSeqRef = React.useRef(0);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const query = React.useMemo(
    () => ({
      ...QUERY_BASE,
      key: (Constants.expoConfig?.extra?.googleMapsApiKey as string) ?? "",
      components: `country:${countryCode}`,
    }),
    [countryCode],
  );

  const handlePress = React.useCallback(
    async (data: { place_id?: string; description?: string }) => {
      onInteraction?.();
      const seq = ++requestSeqRef.current;
      onResolvingChange?.(true);
      try {
        const resolved = await resolvePlace({
          placeId: data.place_id,
          description: data.description,
          countryCode,
        });
        if (!mountedRef.current || seq !== requestSeqRef.current) return;

        if (!resolved) {
          Alert.alert(
            "Adresse introuvable",
            "Impossible de récupérer la position de ce lieu. Vérifiez votre connexion internet puis réessayez, ou touchez directement la carte pour placer le point.",
          );
          return;
        }

        onPlaceSelected({
          latitude: resolved.latitude,
          longitude: resolved.longitude,
          displayName:
            data.description?.trim() ||
            resolved.formattedAddress ||
            `${resolved.latitude.toFixed(5)}, ${resolved.longitude.toFixed(5)}`,
        });
      } finally {
        if (mountedRef.current && seq === requestSeqRef.current) {
          onResolvingChange?.(false);
        }
      }
    },
    [countryCode, onInteraction, onPlaceSelected, onResolvingChange],
  );

  const textInputProps = React.useMemo(
    () => ({
      placeholderTextColor: "#9ca3af",
      autoCorrect: false,
      autoCapitalize: "none" as const,
      returnKeyType: "search" as const,
      onChangeText: (text: string) => {
        onInteraction?.();
        onChangeText?.(text);
      },
      onFocus: () => onInteraction?.(),
      onBlur: () => onInteraction?.(),
    }),
    [onChangeText, onInteraction],
  );

  return (
    <GooglePlacesAutocomplete
      placeholder={placeholder}
      fetchDetails={false}
      onPress={(data) => void handlePress(data)}
      onFail={() => {
        /* Échec de l'autocomplétion : la liste reste simplement vide. */
      }}
      debounce={400}
      minLength={2}
      listViewDisplayed="auto"
      keyboardShouldPersistTaps="always"
      query={query}
      styles={STYLES}
      enablePoweredByContainer={false}
      textInputProps={textInputProps}
      requestUrl={REQUEST_URL}
    />
  );
};
