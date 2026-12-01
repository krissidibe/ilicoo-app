import { EndTripPopupShell } from "@/src/components/EndTripPopupShell";
import { EndTripRatingStep } from "@/src/components/EndTripRatingStep";
import { VerifiedBadge } from "@/src/components/VerifiedBadge";
import { mapRouteToMyPublishedTrip } from "@/src/lib/mappers";
import { queryKeys } from "@/src/services/queryKeys";
import {
  createRating,
  DRIVER_END_TRIP_LOCAL_QUERY_KEY,
  driverPassengerKey,
  getDriverEndTripLocalState,
  markDriverPassengerAwaitingRating,
  markDriverPassengerHandled,
  markDriverSummarySeen,
  type DriverEndTripLocalState,
} from "@/src/services/rating.service";
import { getMyRoutes } from "@/src/services/route.service";
import {
  isBlockingModalHiddenOnScreen,
  isPreemptedSelector,
  useBlockingModalStore,
} from "@/src/store/blockingModal.store";
import type { RouteApi, RoutePassengerApi } from "@/src/types/api";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useSegments } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Text, TouchableOpacity, View } from "react-native";

/** Au-delà, un trajet terminé ne déclenche plus la popup (évite de remonter tout l'historique). */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Step = "summary" | "confirm" | "rating";

type PendingConfirmation = {
  route: RouteApi;
  passenger: RoutePassengerApi;
  step: Step;
};

const isTripPassenger = (passenger: RoutePassengerApi): boolean =>
  (passenger.status === "ACCEPTED" || passenger.status === "COMPLETED") &&
  Boolean(passenger.userId);

/**
 * Prochaine action obligatoire du conducteur, dans l'ordre :
 * 1. récapitulatif passagers / prix du trajet terminé (« Fermer ») ;
 * 2. pour chaque passager : confirmation ou signalement ;
 * 3. après « Confirmer » : note / commentaire jusqu'à « Envoyer » ou « Passer ».
 * Tout est dérivé de l'état serveur + de l'état local persisté : rien ne se perd
 * si l'app est fermée au milieu d'une étape.
 */
const findNextPending = (
  routes: RouteApi[] | undefined,
  local: DriverEndTripLocalState | undefined,
  now: number,
): PendingConfirmation | null => {
  if (!local) return null;
  const handled = new Set(local.handled);
  const awaitingRating = new Set(local.awaitingRating);
  const summarySeen = new Set(local.summarySeen);
  for (const route of routes ?? []) {
    if (route.status !== "COMPLETED") continue;
    const endedAt = route.endedAt ?? route.updatedAt;
    if (endedAt && now - new Date(endedAt).getTime() > MAX_AGE_MS) continue;
    for (const passenger of route.passengers ?? []) {
      if (!isTripPassenger(passenger)) continue;
      if (passenger.ratedByDriver || passenger.reportedByDriver) continue;
      const key = driverPassengerKey(route.id, passenger.userId);
      if (handled.has(key)) continue;
      const step: Step = !summarySeen.has(route.id)
        ? "summary"
        : awaitingRating.has(key)
          ? "rating"
          : "confirm";
      return { route, passenger, step };
    }
  }
  return null;
};

/**
 * Conducteur : à la fin du trajet, récapitulatif des passagers et de leur prix,
 * puis confirmation ou signalement OBLIGATOIRE pour chacun des passagers.
 * - Confirmer → note / commentaire ; la pop-up reste tant qu'on n'a pas cliqué
 *   sur « Envoyer » ou « Passer »
 * - Non effectué → écran « Signaler un problème » (envoi obligatoire)
 */
export function DriverEndTripConfirmModal() {
  const queryClient = useQueryClient();
  const segments = useSegments();
  const setWants = useBlockingModalStore((s) => s.setWants);
  const preempted = useBlockingModalStore(isPreemptedSelector("driverEndTrip"));

  const { data: routesData } = useQuery({
    ...getMyRoutes(),
    refetchInterval: 5000,
  });

  const { data: localState, refetch: refetchLocal } = useQuery({
    queryKey: DRIVER_END_TRIP_LOCAL_QUERY_KEY,
    queryFn: getDriverEndTripLocalState,
    staleTime: 0,
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const current = findNextPending(routesData, localState, now);

  const ratingMutation = useMutation({
    mutationFn: createRating,
    onError: (e) => {
      Alert.alert(
        "Erreur",
        e instanceof Error ? e.message : "Impossible d'enregistrer la note",
      );
    },
  });

  const hiddenOnScreen = isBlockingModalHiddenOnScreen(
    segments as readonly string[],
  );
  const wantsToShow = current !== null && !hiddenOnScreen;

  useEffect(() => {
    setWants("driverEndTrip", wantsToShow);
    return () => setWants("driverEndTrip", false);
  }, [wantsToShow, setWants]);

  if (!current) return null;

  const { route, passenger, step } = current;
  const passengerName = passenger.user?.name ?? "le passager";
  const visible = wantsToShow && !preempted;

  const closeSummary = async () => {
    await markDriverSummarySeen(route.id);
    await refetchLocal();
  };

  const handleConfirm = async () => {
    await markDriverPassengerAwaitingRating(route.id, passenger.userId);
    await refetchLocal();
  };

  const handleNotDone = () => {
    router.push({
      pathname: "/(stack)/report-passenger",
      params: {
        routeId: route.id,
        passengerId: passenger.userId,
        passengerName,
        from: route.pickupAddress,
        to: route.dropAddress,
        mode: "non-effectue",
      },
    } as never);
  };

  /** Étape notation terminée (« Envoyer » réussi ou « Passer »). */
  const closeRatingStep = async () => {
    await markDriverPassengerHandled(route.id, passenger.userId);
    await refetchLocal();
  };

  const handleSendRating = (stars: number, comment: string) => {
    ratingMutation.mutate(
      {
        routeId: route.id,
        toUserId: passenger.userId,
        stars,
        comment: comment || undefined,
      },
      {
        onSuccess: async () => {
          await closeRatingStep();
          queryClient.invalidateQueries({ queryKey: queryKeys.routes.mine });
        },
      },
    );
  };

  const summaryPassengers =
    step === "summary"
      ? mapRouteToMyPublishedTrip(route).passengers.filter(
          (p) => p.status === "ACCEPTED" || p.status === "COMPLETED",
        )
      : [];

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
          {route.pickupAddress} → {route.dropAddress}
        </Text>

        {step === "summary" ? (
          <>
            <View className="gap-2 mt-3 mb-5 w-full">
              {summaryPassengers.map((p) => (
                <View
                  key={p.id}
                  className="flex-row justify-between items-center px-3 py-2.5 rounded-xl bg-gray-50"
                >
                  <View className="flex-row flex-1 gap-1 items-center pr-3">
                    <Text
                      className="text-sm font-semibold text-foreground shrink"
                      numberOfLines={1}
                    >
                      {p.name}
                    </Text>
                    {p.isVerified ? <VerifiedBadge size={14} /> : null}
                  </View>
                  <Text className="text-sm font-bold text-emerald-700">
                    Prix : {p.price ?? "—"}
                  </Text>
                </View>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => void closeSummary()}
              className="items-center px-4 py-2.5 w-full rounded-xl bg-primary"
            >
              <Text className="text-sm font-semibold text-white">Fermer</Text>
            </TouchableOpacity>
          </>
        ) : step === "confirm" ? (
          <>
            <View className="flex-row flex-wrap gap-1 justify-center items-center px-1 mt-2 mb-4">
              <Text className="text-sm text-center text-muted-foreground">
                Confirmez-vous le trajet avec
              </Text>
              <Text className="text-sm font-semibold text-foreground">
                {passengerName}
              </Text>
              {passenger.user?.isVerified ? <VerifiedBadge size={16} /> : null}
              <Text className="text-sm text-muted-foreground">?</Text>
            </View>
            <View className="flex-row gap-2 w-full">
              <TouchableOpacity
                onPress={handleNotDone}
                className="flex-1 items-center px-3 py-2.5 rounded-xl border border-red-300 bg-red-50"
              >
                <Text className="text-sm font-semibold text-center text-red-600">
                  Non effectué
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void handleConfirm()}
                className="flex-1 items-center px-3 py-2.5 rounded-xl bg-emerald-600"
              >
                <Text className="text-sm font-semibold text-center text-white">
                  Confirmer
                </Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <EndTripRatingStep
            key={driverPassengerKey(route.id, passenger.userId)}
            personName={passengerName}
            isVerified={Boolean(passenger.user?.isVerified)}
            isSending={ratingMutation.isPending}
            onSend={handleSendRating}
            onSkip={() => void closeRatingStep()}
          />
        )}
      </>
    </EndTripPopupShell>
  );
}
