import { apiFetch } from "./apiFetch";
import { queryOptions } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";

type RatingApi = {
  id: string;
  fromUserId: string;
  toUserId: string;
  routeId: string;
  stars: number;
  comment?: string | null;
  createdAt: string;
  fromUser?: {
    id: string;
    name: string;
    image: string | null;
    isVerified?: boolean;
  };
};

type RatingResponse = {
  ratings: RatingApi[];
  /** Profil de l’utilisateur dont on consulte les avis */
  profileUser?: {
    id: string;
    name: string;
    image: string | null;
    isVerified: boolean;
  } | null;
  averageRating: number;
  totalRatings: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
};

const extractData = async <T>(res: Promise<{ success: boolean; data?: T }>) => {
  const json = await res;
  if (!json.success || json.data === undefined) {
    throw new Error((json as { error?: string }).error ?? "Erreur API");
  }
  return json.data;
};

export const getUserRatings = (userId: string) => {
  return queryOptions({
    queryKey: ["ratings", userId],
    queryFn: () =>
      extractData<RatingResponse>(
        apiFetch(`ratings?userId=${userId}`) as Promise<{
          success: boolean;
          data?: RatingResponse;
        }>,
      ),
    enabled: !!userId,
  });
};

export const getUserRatingsPage = async (
  userId: string,
  page = 1,
  limit = 10,
) => {
  return extractData<RatingResponse>(
    apiFetch(`ratings?userId=${userId}&page=${page}&limit=${limit}`) as Promise<{
      success: boolean;
      data?: RatingResponse;
    }>,
  );
};

export type CreateRatingParams = {
  routeId: string;
  toUserId: string;
  stars: number;
  comment?: string;
};

export const createRating = async (params: CreateRatingParams) => {
  const res = await apiFetch("ratings", {
    method: "POST",
    body: JSON.stringify(params),
  });
  const json = res as { success: boolean; data?: RatingApi };
  if (!json.success || json.data === undefined) {
    throw new Error((json as { error?: string }).error ?? "Erreur API");
  }
  await markTripAsRated(params.routeId);
  return json.data;
};

const RATED_TRIPS_KEY = "ilicoo_rated_trips";

export const getRatedTripIds = async (): Promise<string[]> => {
  try {
    const stored = await SecureStore.getItemAsync(RATED_TRIPS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
};

export const markTripAsRated = async (routeId: string): Promise<void> => {
  const ids = await getRatedTripIds();
  if (!ids.includes(routeId)) {
    ids.push(routeId);
    await SecureStore.setItemAsync(RATED_TRIPS_KEY, JSON.stringify(ids));
  }
};

/** Petites listes persistées localement (SecureStore), bornées en taille. */
const readStoredList = async (storageKey: string): Promise<string[]> => {
  try {
    const stored = await SecureStore.getItemAsync(storageKey);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const addToStoredList = async (
  storageKey: string,
  value: string,
  max = 100,
): Promise<void> => {
  const list = await readStoredList(storageKey);
  if (list.includes(value)) return;
  list.push(value);
  await SecureStore.setItemAsync(storageKey, JSON.stringify(list.slice(-max)));
};

const removeFromStoredList = async (
  storageKey: string,
  value: string,
): Promise<void> => {
  const list = await readStoredList(storageKey);
  if (!list.includes(value)) return;
  await SecureStore.setItemAsync(
    storageKey,
    JSON.stringify(list.filter((v) => v !== value)),
  );
};

/**
 * Passager : trajets confirmés dont l'étape « note / commentaire » n'a pas encore été
 * validée (« Envoyer ») ni passée (« Passer »). Tant qu'un trajet est dans cette
 * liste, la pop-up de notation reste affichée, même après un redémarrage de l'app.
 */
const PASSENGER_AWAITING_RATING_KEY = "ilicoo_passenger_awaiting_rating";

export const getPassengerAwaitingRatingRouteIds = (): Promise<string[]> =>
  readStoredList(PASSENGER_AWAITING_RATING_KEY);

export const markPassengerAwaitingRating = (routeId: string): Promise<void> =>
  addToStoredList(PASSENGER_AWAITING_RATING_KEY, routeId);

/** Passager : étape notation terminée (note envoyée ou passée). */
export const closePassengerRatingStep = async (
  routeId: string,
): Promise<void> => {
  await markTripAsRated(routeId);
  await removeFromStoredList(PASSENGER_AWAITING_RATING_KEY, routeId);
};

/** Conducteur : passagers déjà traités à la fin d'un trajet (clé `routeId:passengerUserId`). */
const DRIVER_HANDLED_PASSENGERS_KEY = "ilicoo_driver_handled_passengers";
/** Conducteur : passagers confirmés, étape notation pas encore envoyée / passée. */
const DRIVER_AWAITING_RATING_KEY = "ilicoo_driver_awaiting_rating";
/** Conducteur : trajets dont le récapitulatif passagers / prix a été fermé. */
const DRIVER_SUMMARY_SEEN_KEY = "ilicoo_driver_summary_seen";

export const driverPassengerKey = (routeId: string, passengerUserId: string) =>
  `${routeId}:${passengerUserId}`;

export const getDriverHandledPassengerKeys = (): Promise<string[]> =>
  readStoredList(DRIVER_HANDLED_PASSENGERS_KEY);

export type DriverEndTripLocalState = {
  handled: string[];
  awaitingRating: string[];
  summarySeen: string[];
};

export const getDriverEndTripLocalState =
  async (): Promise<DriverEndTripLocalState> => {
    const [handled, awaitingRating, summarySeen] = await Promise.all([
      readStoredList(DRIVER_HANDLED_PASSENGERS_KEY),
      readStoredList(DRIVER_AWAITING_RATING_KEY),
      readStoredList(DRIVER_SUMMARY_SEEN_KEY),
    ]);
    return { handled, awaitingRating, summarySeen };
  };

export const markDriverSummarySeen = (routeId: string): Promise<void> =>
  addToStoredList(DRIVER_SUMMARY_SEEN_KEY, routeId, 60);

/** Conducteur : trajet confirmé avec ce passager, étape notation à suivre. */
export const markDriverPassengerAwaitingRating = (
  routeId: string,
  passengerUserId: string,
): Promise<void> =>
  addToStoredList(
    DRIVER_AWAITING_RATING_KEY,
    driverPassengerKey(routeId, passengerUserId),
  );

/** Conducteur : passager entièrement traité (note envoyée / passée, ou signalement envoyé). */
export const markDriverPassengerHandled = async (
  routeId: string,
  passengerUserId: string,
): Promise<void> => {
  const key = driverPassengerKey(routeId, passengerUserId);
  await addToStoredList(DRIVER_HANDLED_PASSENGERS_KEY, key);
  await removeFromStoredList(DRIVER_AWAITING_RATING_KEY, key);
};

/** Clé react-query de l'état local « fin de trajet » du conducteur. */
export const DRIVER_END_TRIP_LOCAL_QUERY_KEY = [
  "driver-end-trip-local",
] as const;
