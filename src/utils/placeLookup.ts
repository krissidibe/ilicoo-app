/**
 * Résolution d'adresses (Google Places / Geocoding + repli OpenStreetMap).
 *
 * Avant, un seul appel « Place Details » était fait par la librairie
 * d'autocomplétion : s'il échouait (réseau instable, timeout, quota…), rien
 * n'était signalé et le point restait vide (« Aucun »). Ici chaque étape est
 * limitée dans le temps, réessayée, puis relayée par une autre source.
 */

import Constants from "expo-constants";

const GOOGLE_API_BASE = "https://maps.googleapis.com/maps/api";
const REQUEST_TIMEOUT_MS = 8000;

const getGoogleApiKey = (): string =>
  (Constants.expoConfig?.extra?.googleMapsApiKey as string | undefined) ??
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ??
  "";

export type ResolvedPlace = {
  latitude: number;
  longitude: number;
  formattedAddress?: string;
};

const isValidCoord = (lat: unknown, lng: unknown): boolean =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  !(lat === 0 && lng === 0);

const fetchJson = async (
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<any | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const fromGoogleLocation = (
  location: { lat?: number; lng?: number } | undefined,
  formattedAddress?: string,
): ResolvedPlace | null => {
  if (!location || !isValidCoord(location.lat, location.lng)) return null;
  return {
    latitude: location.lat as number,
    longitude: location.lng as number,
    formattedAddress: formattedAddress?.trim() || undefined,
  };
};

const placeDetails = async (placeId: string): Promise<ResolvedPlace | null> => {
  const params = new URLSearchParams({
    place_id: placeId,
    key: getGoogleApiKey(),
    fields: "geometry,formatted_address,name",
    language: "fr",
  });
  const data = await fetchJson(
    `${GOOGLE_API_BASE}/place/details/json?${params.toString()}`,
  );
  if (data?.status !== "OK") return null;
  return fromGoogleLocation(
    data.result?.geometry?.location,
    data.result?.formatted_address ?? data.result?.name,
  );
};

const geocode = async (
  query: Record<string, string>,
): Promise<ResolvedPlace | null> => {
  const params = new URLSearchParams({
    ...query,
    key: getGoogleApiKey(),
    language: "fr",
  });
  const data = await fetchJson(
    `${GOOGLE_API_BASE}/geocode/json?${params.toString()}`,
  );
  if (data?.status !== "OK") return null;
  const first = data.results?.[0];
  return fromGoogleLocation(first?.geometry?.location, first?.formatted_address);
};

const nominatimSearch = async (
  text: string,
  countryCode: string,
): Promise<ResolvedPlace | null> => {
  const params = new URLSearchParams({
    q: text,
    format: "jsonv2",
    limit: "1",
    countrycodes: countryCode,
    "accept-language": "fr",
  });
  const data = await fetchJson(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
  );
  const first = Array.isArray(data) ? data[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!isValidCoord(lat, lng)) return null;
  return {
    latitude: lat,
    longitude: lng,
    formattedAddress: first.display_name,
  };
};

/**
 * Coordonnées d'une ligne choisie dans l'autocomplétion.
 * Ordre : Place Details (2 essais) → Geocoding par place_id → Geocoding par
 * texte → OpenStreetMap. Retourne null seulement si tout a échoué.
 */
export const resolvePlace = async (params: {
  placeId?: string | null;
  description?: string | null;
  countryCode?: string;
}): Promise<ResolvedPlace | null> => {
  const placeId = params.placeId?.trim();
  const description = params.description?.trim();
  const countryCode = (params.countryCode ?? "ml").toLowerCase();

  if (placeId) {
    const first = (await placeDetails(placeId)) ?? (await placeDetails(placeId));
    if (first) return first;

    const byId = await geocode({ place_id: placeId });
    if (byId) return byId;
  }

  if (description) {
    const byText = await geocode({
      address: description,
      components: `country:${countryCode.toUpperCase()}`,
    });
    if (byText) return byText;

    const osm = await nominatimSearch(description, countryCode);
    if (osm) return osm;
  }

  return null;
};

/**
 * Adresse lisible d'un point (appui sur la carte, « Ma position »).
 * Google d'abord (fiable), OpenStreetMap ensuite. Retourne null si introuvable :
 * l'appelant affiche alors les coordonnées plutôt qu'un message d'erreur.
 */
export const reverseGeocode = async (
  latitude: number,
  longitude: number,
): Promise<string | null> => {
  const google = await geocode({ latlng: `${latitude},${longitude}` });
  if (google?.formattedAddress) return google.formattedAddress;

  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    "accept-language": "fr",
  });
  const data = await fetchJson(
    `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
  );
  const name =
    typeof data?.display_name === "string" ? data.display_name.trim() : "";
  return name || null;
};
