import { Button } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import type { MyPublishedTrip } from "@/src/data/myPublishedTrips";
import { formatDepartureLabel } from "@/src/lib/departureDisplay";
import { mapRouteToMyPublishedTrip } from "@/src/lib/mappers";
import { isArrivalDue, isDepartureDue } from "@/src/lib/tripSchedule";
import { queryKeys } from "@/src/services/queryKeys";
import {
  applyRouteStatusToCache,
  getMyRoutes,
  updateRouteStatus,
} from "@/src/services/route.service";
import {
  isBlockingModalHiddenOnScreen,
  useBlockingModalVisible,
} from "@/src/store/blockingModal.store";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useSegments } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Modal, View } from "react-native";

type GateTrip = MyPublishedTrip & { gate: "start" | "complete" };

/**
 * Pop-ups bloquantes du conducteur, affichées partout sauf sur la carte du trajet :
 * - « start » : à l'heure du trajet, démarrage obligatoire ;
 * - « complete » : à l'heure d'arrivée, si le conducteur n'est pas sur la carte,
 *   il doit terminer le trajet (sur la carte, il utilise le bouton « Terminer »).
 * Entre les deux, l'application reste utilisable normalement.
 */
export function DriverTripGateOverlay() {
  const queryClient = useQueryClient();
  const segments = useSegments();
  const [now, setNow] = useState(() => new Date());

  const { data: routesData } = useQuery({
    ...getMyRoutes(),
    refetchInterval: 5000,
  });

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const gateTrip = useMemo((): GateTrip | null => {
    const trips = (routesData ?? []).map(mapRouteToMyPublishedTrip);

    const mustComplete = trips.find(
      (trip) =>
        trip.status === "En cours" &&
        trip.departureAt &&
        isArrivalDue(trip.departureAt, trip.durationMin ?? 0, now),
    );
    if (mustComplete) {
      return { ...mustComplete, gate: "complete" };
    }

    const mustStart = trips.find(
      (trip) =>
        trip.status === "En attente" &&
        trip.departureAt &&
        isDepartureDue(trip.departureAt, now) &&
        trip.passengers.some((p) => p.status === "ACCEPTED"),
    );
    if (mustStart) {
      return { ...mustStart, gate: "start" };
    }

    return null;
  }, [routesData, now]);

  const invalidateRoutes = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.mine });
    queryClient.invalidateQueries({ queryKey: ["routes", "stats"] });
  };

  const startMutation = useMutation({
    mutationFn: (routeId: string) => updateRouteStatus(routeId, "ACCEPTED"),
    onSuccess: async (_data, routeId) => {
      // Statut à jour dans le cache avant d'ouvrir la carte : sinon elle lit
      // encore « en attente » et se referme aussitôt.
      await applyRouteStatusToCache(queryClient, routeId, "ACCEPTED");
      invalidateRoutes();
      router.push({
        pathname: "/(stack)/active-trip",
        params: { routeId },
      } as any);
    },
    onError: (error) => {
      Alert.alert(
        "Erreur",
        error instanceof Error
          ? error.message
          : "Impossible de démarrer le trajet",
      );
    },
  });

  const completeMutation = useMutation({
    mutationFn: (routeId: string) => updateRouteStatus(routeId, "COMPLETED"),
    onSuccess: async (_data, routeId) => {
      // La suite (récap passagers puis confirmations) est gérée par
      // DriverEndTripConfirmModal dès que le trajet passe à « terminé ».
      await applyRouteStatusToCache(queryClient, routeId, "COMPLETED");
      invalidateRoutes();
    },
    onError: (error) => {
      Alert.alert(
        "Erreur",
        error instanceof Error
          ? error.message
          : "Impossible de terminer le trajet",
      );
    },
  });

  // Modal RN = au-dessus de tout : on la masque sur la carte du trajet
  // (et sur les écrans de signalement), sinon elle les recouvrirait.
  const hiddenOnScreen = isBlockingModalHiddenOnScreen(
    segments as readonly string[],
  );
  const visible = useBlockingModalVisible(
    "tripGate",
    gateTrip !== null && !hiddenOnScreen,
  );

  if (!gateTrip || !visible) {
    return null;
  }

  const isStart = gateTrip.gate === "start";
  const isPending = startMutation.isPending || completeMutation.isPending;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View className="flex-1 justify-center items-center px-6 bg-black/60">
        <View className="p-6 w-full max-w-md bg-white rounded-3xl">
          <View className="items-center mb-4">
            <MaterialCommunityIcons
              name={isStart ? "clock-alert-outline" : "flag-checkered"}
              size={48}
              color="#6366f1"
            />
          </View>
          <Text className="mb-2 text-lg font-bold text-center text-foreground">
            {isStart
              ? "Il est l'heure de démarrer"
              : "Il est l'heure de terminer le trajet"}
          </Text>
          <Text className="mb-1 text-sm text-center text-muted-foreground">
            {gateTrip.from} → {gateTrip.to}
          </Text>
          <Text className="mb-6 text-sm text-center text-muted-foreground">
            Départ : {formatDepartureLabel(gateTrip.departureAt)}
          </Text>

          {isStart ? (
            <Button
              className="rounded-xl"
              disabled={isPending}
              onPress={() => startMutation.mutate(gateTrip.id)}
            >
              <Text className="font-semibold text-primary-foreground">
                {startMutation.isPending
                  ? "Démarrage..."
                  : "Démarrer le trajet"}
              </Text>
            </Button>
          ) : (
            <>
              <Button
                className="rounded-xl"
                disabled={isPending}
                onPress={() => completeMutation.mutate(gateTrip.id)}
              >
                <Text className="font-semibold text-primary-foreground">
                  {completeMutation.isPending
                    ? "Terminaison..."
                    : "Terminer le trajet"}
                </Text>
              </Button>
              <Button
                className="mt-3 rounded-xl"
                variant="outline"
                disabled={isPending}
                onPress={() =>
                  router.push({
                    pathname: "/(stack)/active-trip",
                    params: { routeId: gateTrip.id },
                  } as any)
                }
              >
                <Text>Voir le trajet en cours</Text>
              </Button>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
