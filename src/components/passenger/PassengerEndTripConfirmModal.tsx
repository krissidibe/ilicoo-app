import { EndTripPopupShell } from "@/src/components/EndTripPopupShell";
import { EndTripRatingStep } from "@/src/components/EndTripRatingStep";
import { VerifiedBadge } from "@/src/components/VerifiedBadge";
import type { RecentTrip } from "@/src/data/recentTrips";
import { mapRoutePassengerToRecentTrip } from "@/src/lib/mappers";
import { queryKeys } from "@/src/services/queryKeys";
import {
  closePassengerRatingStep,
  createRating,
  getPassengerAwaitingRatingRouteIds,
  getRatedTripIds,
  markPassengerAwaitingRating,
} from "@/src/services/rating.service";
import { getReportedRouteIds } from "@/src/services/report.service";
import {
  getRoutePassengers,
  updateRoutePassengerStatus,
} from "@/src/services/routePassenger.service";
import { getUser as getUserProfile } from "@/src/services/user.service";
import {
  isBlockingModalHiddenOnScreen,
  isPreemptedSelector,
  useBlockingModalStore,
} from "@/src/store/blockingModal.store";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useSegments } from "expo-router";
import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

/**
 * État local + signalements du passager. Rangé sous la clé « route-passengers » :
 * tout `invalidateQueries(["route-passengers"])` (ex. après un signalement) le rafraîchit.
 */
export const PASSENGER_END_TRIP_STATE_QUERY_KEY = [
  ...queryKeys.routePassengers.all,
  "end-trip-state",
] as const;

type PassengerEndTripState = {
  rated: string[];
  awaitingRating: string[];
  reported: string[];
};

const getPassengerEndTripState = async (): Promise<PassengerEndTripState> => {
  const [rated, awaitingRating, reported] = await Promise.all([
    getRatedTripIds(),
    getPassengerAwaitingRatingRouteIds(),
    getReportedRouteIds(),
  ]);
  return {
    rated: rated.map(String),
    awaitingRating: awaitingRating.map(String),
    reported: reported.map(String),
  };
};

type PendingStep = { trip: RecentTrip; step: "confirm" | "rating" };

/**
 * Prochaine action obligatoire du passager :
 * - trajet confirmé dont la note n'a été ni envoyée ni passée → étape notation ;
 * - trajet terminé pas encore confirmé ni signalé → confirmation.
 */
const findNextPending = (
  trips: RecentTrip[],
  state: PassengerEndTripState | undefined,
): PendingStep | null => {
  if (!state) return null;
  const rated = new Set(state.rated);
  const awaitingRating = new Set(state.awaitingRating);
  const reported = new Set(state.reported);

  const toRate = trips.find(
    (t) =>
      awaitingRating.has(String(t.id)) &&
      !rated.has(String(t.id)) &&
      Boolean(t.driver?.id),
  );
  if (toRate) return { trip: toRate, step: "rating" };

  const toConfirm = trips.find(
    (t) =>
      t.status === "Termine" &&
      Boolean(t.driver?.id) &&
      t.passengerApiStatus === "ACCEPTED" &&
      !rated.has(String(t.id)) &&
      !reported.has(String(t.id)),
  );
  return toConfirm ? { trip: toConfirm, step: "confirm" } : null;
};

/**
 * Passager : à la fin du trajet, confirmation ou signalement OBLIGATOIRE.
 * Pop-up globale (tous les écrans) et bloquante :
 * - Confirmer → note / commentaire ; elle reste tant qu'on n'a pas cliqué sur
 *   « Envoyer » ou « Passer » (même après redémarrage de l'app)
 * - Non effectué → écran « Signaler un problème » (envoi obligatoire)
 */
export function PassengerEndTripConfirmModal() {
  const queryClient = useQueryClient();
  const segments = useSegments();
  const setWants = useBlockingModalStore((s) => s.setWants);
  const preempted = useBlockingModalStore(
    isPreemptedSelector("passengerEndTrip"),
  );

  const { data: currentUser } = useQuery(getUserProfile());
  const { data: routePassengersData } = useQuery({
    ...getRoutePassengers(),
    refetchInterval: 5000,
  });
  const { data: endTripState, refetch: refetchState } = useQuery({
    queryKey: PASSENGER_END_TRIP_STATE_QUERY_KEY,
    queryFn: getPassengerEndTripState,
    staleTime: 0,
  });

  const trips = (routePassengersData ?? []).map((rp) =>
    mapRoutePassengerToRecentTrip(rp, currentUser?.id),
  );
  const pending = findNextPending(trips, endTripState);

  const confirmMutation = useMutation({
    mutationFn: ({
      routePassengerId,
    }: {
      routePassengerId: string;
      routeId: string;
    }) => updateRoutePassengerStatus(routePassengerId, "COMPLETED"),
    onSuccess: async (_data, { routeId }) => {
      await markPassengerAwaitingRating(routeId);
      await refetchState();
      queryClient.invalidateQueries({
        queryKey: queryKeys.routePassengers.all,
      });
    },
    onError: (e) => {
      Alert.alert(
        "Erreur",
        e instanceof Error ? e.message : "Impossible de confirmer le trajet",
      );
    },
  });

  const ratingMutation = useMutation({
    mutationFn: createRating,
    onError: (e) => {
      Alert.alert(
        "Erreur",
        e instanceof Error ? e.message : "Impossible de noter",
      );
    },
  });

  const hiddenOnScreen = isBlockingModalHiddenOnScreen(
    segments as readonly string[],
  );
  const wantsToShow = pending !== null && !hiddenOnScreen;

  useEffect(() => {
    setWants("passengerEndTrip", wantsToShow);
    return () => setWants("passengerEndTrip", false);
  }, [wantsToShow, setWants]);

  if (!pending) return null;

  const { trip, step } = pending;
  const routeId = String(trip.id);
  const driverName = trip.driver?.name ?? "le chauffeur";
  const visible = wantsToShow && !preempted;

  const handleConfirm = () => {
    if (!trip.routePassengerId) {
      Alert.alert("Erreur", "Impossible d'identifier ce trajet.");
      return;
    }
    confirmMutation.mutate({
      routePassengerId: trip.routePassengerId,
      routeId,
    });
  };

  /** Rien n'est validé ici : le signalement (obligatoire) clôt le trajet côté API. */
  const handleNotDone = () => {
    if (!trip.driver?.id) {
      Alert.alert("Erreur", "Impossible d'identifier le chauffeur.");
      return;
    }
    router.push({
      pathname: "/(stack)/report",
      params: {
        routeId,
        driverId: trip.driver.id,
        driverName: trip.driver.name,
        from: trip.from,
        to: trip.to,
        mode: "non-effectue",
      },
    } as never);
  };

  /** Étape notation terminée (« Envoyer » réussi ou « Passer »). */
  const closeRatingStep = async () => {
    await closePassengerRatingStep(routeId);
    await refetchState();
  };

  const handleSendRating = (stars: number, comment: string) => {
    if (!trip.driver?.id) return;
    ratingMutation.mutate(
      {
        routeId,
        toUserId: trip.driver.id,
        stars,
        comment: comment || undefined,
      },
      {
        onSuccess: async () => {
          await closeRatingStep();
          queryClient.invalidateQueries({
            queryKey: queryKeys.routePassengers.all,
          });
        },
      },
    );
  };

  return (
    <EndTripPopupShell visible={visible}>
      <>
        <MaterialCommunityIcons
          name="check-circle-outline"
          size={48}
          color="#10b981"
          style={{ marginBottom: 8 }}
        />
        <Text className="mb-1 text-lg font-bold text-emerald-700">
          Trajet terminé !
        </Text>
        <Text
          className="mb-1 text-sm text-center text-muted-foreground"
          numberOfLines={3}
        >
          {trip.from} → {trip.to}
        </Text>

        {step === "confirm" ? (
          <>
            <View className="flex-row flex-wrap gap-1 justify-center items-center px-1 mt-2 mb-4">
              <Text className="text-sm text-center text-muted-foreground">
                Confirmez-vous le trajet avec
              </Text>
              <Text className="text-sm font-semibold text-foreground">
                {driverName}
              </Text>
              {trip.driver?.isVerified ? <VerifiedBadge size={16} /> : null}
              <Text className="text-sm text-muted-foreground">?</Text>
            </View>
            <View className="flex-row gap-2 w-full">
              <TouchableOpacity
                onPress={handleNotDone}
                disabled={confirmMutation.isPending}
                className="flex-1 items-center px-3 py-2.5 rounded-xl border border-red-300 bg-red-50"
              >
                <Text className="text-sm font-semibold text-center text-red-600">
                  Non effectué
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirm}
                disabled={confirmMutation.isPending}
                className="flex-1 items-center px-3 py-2.5 rounded-xl bg-emerald-600"
              >
                {confirmMutation.isPending ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text className="text-sm font-semibold text-center text-white">
                    Confirmer
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <EndTripRatingStep
            key={routeId}
            personName={driverName}
            isVerified={Boolean(trip.driver?.isVerified)}
            isSending={ratingMutation.isPending}
            onSend={handleSendRating}
            onSkip={() => void closeRatingStep()}
          />
        )}
      </>
    </EndTripPopupShell>
  );
}
