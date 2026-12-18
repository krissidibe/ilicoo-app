import { CommissionPendingModal } from "@/src/components/CommissionPendingModal";
import { TripSheetContent } from "@/src/components/driver/TripSheetContent";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import type { MyPublishedTrip } from "@/src/data/myPublishedTrips";
import { useTripMapSheets } from "@/src/hooks/useTripMapSheets";
import { mapRouteToMyPublishedTrip, mapVehicleToUi } from "@/src/lib/mappers";
import {
  compareDepartureAsc,
  compareDepartureDesc,
  formatTimeFr,
  getRouteArrivalAt,
  isArrivalDue,
} from "@/src/lib/tripSchedule";
import { cn } from "@/src/lib/utils";
import { getPaymentsSummary } from "@/src/services/payment.service";
import { queryKeys } from "@/src/services/queryKeys";
import {
  getDriverStats,
  getMyRoutes,
  applyRouteStatusToCache,
  updateRouteStatus,
} from "@/src/services/route.service";
import { updateRoutePassengerStatus } from "@/src/services/routePassenger.service";
import {
  deleteVehicle,
  getVehicules,
  setDefaultVehicle,
} from "@/src/services/vehicle.service";
import {
  anyBlockingModalSelector,
  useBlockingModalStore,
} from "@/src/store/blockingModal.store";
import { useBottomSheetStore } from "@/src/store/bottomSheet.store";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

type Vehicule = {
  id: string;
  name: string;
  default: boolean;
  color: string;
  NM: string;
  maximumPassenger: number;
  type?: "CAR" | "MOTORCYCLE";
  routesCount: number;
};

const statusConfig = (
  status: MyPublishedTrip["status"],
  vehicleType?: "CAR" | "MOTORCYCLE" | null,
): { statusColor: string; statusIconColor: string; icon: string } => {
  if (status === "Termine") {
    return {
      statusColor: "bg-emerald-500/15 text-emerald-600",
      statusIconColor: "#059669",
      icon: "check-circle-outline",
    };
  }
  if (status === "Annule") {
    return {
      statusColor: "bg-red-500/15 text-red-600",
      statusIconColor: "#dc2626",
      icon: "close-circle-outline",
    };
  }
  if (status === "En cours") {
    return {
      statusColor: "bg-blue-500/15 text-blue-600",
      statusIconColor: "#2563eb",
      icon: vehicleType === "MOTORCYCLE" ? "motorbike" : "car-outline",
    };
  }
  return {
    statusColor: "bg-amber-500/15 text-amber-600",
    statusIconColor: "#d97706",
    icon: "timer-outline",
  };
};

const Setting = () => {
  const { open, close } = useBottomSheetStore();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("mes-trajets");
  const [commissionPopupVisible, setCommissionPopupVisible] = useState(false);
  const isFocused = useIsFocused();
  /** Pop-up bloquante (démarrage / fin de trajet) affichée : on masque la commission. */
  const blockingModalOpen = useBlockingModalStore(anyBlockingModalSelector);
  /** Afficher uniquement les trajets ayant au moins une demande PENDING */
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  const { data: routesData, isLoading: isLoadingRoutes } = useQuery({
    ...getMyRoutes(),
    refetchInterval: 5000,
  });
  const { data: vehiclesData, isLoading: isLoadingVehicles } = useQuery({
    ...getVehicules(),
    refetchInterval: 5000,
  });
  const { data: driverStats } = useQuery({
    ...getDriverStats(),
    refetchInterval: 5000,
  });
  const { data: paymentsData } = useQuery({
    ...getPaymentsSummary(),
    refetchInterval: 5000,
  });

  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.mine });
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicules.all });
      queryClient.invalidateQueries({ queryKey: ["routes", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["payments", "summary"] });
    }, [queryClient]),
  );

  useEffect(() => {
    if (blockingModalOpen) {
      setCommissionPopupVisible(false);
      return;
    }
    if (
      (paymentsData?.pendingPayments?.length ?? 0) > 0 &&
      !paymentsData?.isAccountBlocked
    ) {
      setCommissionPopupVisible(true);
    }
  }, [
    blockingModalOpen,
    paymentsData?.pendingPayments?.length,
    paymentsData?.isAccountBlocked,
  ]);

  const trips: MyPublishedTrip[] = (routesData ?? []).map(
    mapRouteToMyPublishedTrip,
  );

  const totalPendingRequests = useMemo(
    () =>
      trips.reduce(
        (sum, t) =>
          sum + t.passengers.filter((p) => p.status === "PENDING").length,
        0,
      ),
    [trips],
  );

  const upcomingTrips = useMemo(
    () =>
      trips.filter((t) => t.status === "En attente" || t.status === "En cours"),
    [trips],
  );

  const tripsFiltered = useMemo(() => {
    const base = showPendingOnly
      ? upcomingTrips.filter((t) =>
          t.passengers.some((p) => p.status === "PENDING"),
        )
      : upcomingTrips;
    return [...base].sort((a, b) =>
      sortOrder === "asc"
        ? compareDepartureAsc(a, b)
        : compareDepartureDesc(a, b),
    );
  }, [upcomingTrips, showPendingOnly, sortOrder]);

  useEffect(() => {
    if (totalPendingRequests === 0) {
      setShowPendingOnly(false);
    }
  }, [totalPendingRequests]);
  const vehicules: Vehicule[] = (vehiclesData ?? []).map(mapVehicleToUi);
  const firstPendingPayment = paymentsData?.pendingPayments?.[0];

  const activeTripInProgress = trips.find((t) => t.status === "En cours");

  const setDefaultMutation = useMutation({
    mutationFn: setDefaultVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicules.all });
      close();
    },
  });

  const deleteVehicleMutation = useMutation({
    mutationFn: deleteVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicules.all });
      close();
    },
    onError: (error) => {
      Alert.alert(
        "Suppression impossible",
        error instanceof Error ? error.message : "Une erreur est survenue",
      );
    },
  });

  const confirmDeleteVehicule = (vehicule: Vehicule): void => {
    if (vehicule.routesCount > 0) {
      Alert.alert(
        "Suppression impossible",
        "Ce véhicule a déjà servi à un trajet. Seuls les véhicules à 0 trajet peuvent être supprimés.",
      );
      return;
    }
    close();
    setTimeout(() => {
      Alert.alert(
        "Supprimer le véhicule",
        `« ${vehicule.name} » n'a aucun trajet. Voulez-vous vraiment le supprimer ? Cette action est irréversible.`,
        [
          { text: "Annuler", style: "cancel" },
          {
            text: "Supprimer",
            style: "destructive",
            onPress: () => deleteVehicleMutation.mutate(vehicule.id),
          },
        ],
      );
    }, 280);
  };

  const updateStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "ACCEPTED" | "REJECTED";
    }) => updateRoutePassengerStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.mine });
    },
  });

  const updateRouteStatusMutation = useMutation({
    mutationFn: ({
      routeId,
      status,
    }: {
      routeId: string;
      status: "ACCEPTED" | "COMPLETED" | "CANCELLED";
    }) => updateRouteStatus(routeId, status),
    onSuccess: async (_data, { routeId, status }) => {
      // Cache à jour avant toute navigation (carte du trajet, pop-ups).
      await applyRouteStatusToCache(queryClient, routeId, status);
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.mine });
      queryClient.invalidateQueries({ queryKey: ["routes", "stats"] });
      close();
    },
  });

  const toggleDefaultVehicule = (vehiculeId: string): void => {
    setDefaultMutation.mutate(vehiculeId);
  };

  const handleAcceptPassenger = (
    trip: MyPublishedTrip,
    passengerId: string,
  ): void => {
    const passenger = trip.passengers.find((p) => p.id === passengerId);
    if (passenger && trip.availableSeats < passenger.seats) return;
    updateStatusMutation.mutate({ id: passengerId, status: "ACCEPTED" });
  };

  const handleRejectPassenger = (
    _tripId: string,
    passengerId: string,
  ): void => {
    updateStatusMutation.mutate({ id: passengerId, status: "REJECTED" });
  };

  const handleStartTrip = (tripId: string): void => {
    updateRouteStatusMutation.mutate(
      { routeId: tripId, status: "ACCEPTED" },
      {
        onSuccess: () => {
          router.push({
            pathname: "/(stack)/active-trip",
            params: { routeId: tripId },
          } as any);
        },
        onError: (e) => {
          Alert.alert(
            "Démarrage impossible",
            e instanceof Error ? e.message : "Une erreur est survenue",
          );
        },
      },
    );
  };

  const handleCompleteTrip = (tripId: string): void => {
    const trip = trips.find((t) => t.id === tripId);
    if (
      trip?.departureAt &&
      !isArrivalDue(trip.departureAt, trip.durationMin ?? 0)
    ) {
      const arrivalAt = getRouteArrivalAt(
        trip.departureAt,
        trip.durationMin ?? 0,
      );
      Alert.alert(
        "Trop tôt",
        `Le trajet vient d'être démarré. Il ne peut être terminé qu'à partir de ${arrivalAt ? formatTimeFr(arrivalAt) : "—"} (heure d'arrivée selon Maps).`,
      );
      return;
    }
    updateRouteStatusMutation.mutate({ routeId: tripId, status: "COMPLETED" });
  };

  const handleCancelTrip = (tripId: string): void => {
    updateRouteStatusMutation.mutate({ routeId: tripId, status: "CANCELLED" });
  };

  const { openPassengerMapSheet, openTripMapSheet, callPassenger } =
    useTripMapSheets({
      onAcceptPassenger: handleAcceptPassenger,
      onRejectPassenger: handleRejectPassenger,
    });

  const openTripSheet = (trip: MyPublishedTrip): void => {
    open(
      <TripSheetContent
        tripId={trip.id}
        onAccept={handleAcceptPassenger}
        onReject={handleRejectPassenger}
        onStartTrip={handleStartTrip}
        onCompleteTrip={handleCompleteTrip}
        onCancelTrip={handleCancelTrip}
        onOpenPassengerMap={openPassengerMapSheet}
        onOpenTripMap={openTripMapSheet}
        onCallPassenger={callPassenger}
        isRouteStatusPending={updateRouteStatusMutation.isPending}
        inSheet
      />,
      ["72%"],
    );
  };

  const openVehiculeModal = (vehicule: Vehicule): void => {
    open(
      <View className="px-5 pt-2 pb-7">
        <View className="flex-row items-center mb-4">
          <View className="justify-center items-center mr-3 bg-gray-200 rounded-xl size-12">
            <Ionicons
              name={
                vehicule.type === "MOTORCYCLE"
                  ? "bicycle-outline"
                  : "car-sport-outline"
              }
              size={24}
              color="black"
            />
          </View>
          <View>
            <Text className="text-lg font-semibold">{vehicule.name}</Text>
            <Text className="text-xs opacity-50">
              {vehicule.default ? "Véhicule par défaut" : "Véhicule secondaire"}
            </Text>
          </View>
        </View>

        <View className="gap-2 p-4 mb-6 rounded-2xl border border-gray">
          <Text className="text-sm">
            <Text className="font-semibold">Couleur: </Text>
            {vehicule.color}
          </Text>
          <Text className="text-sm">
            <Text className="font-semibold">Numéro matricule: </Text>
            {vehicule.NM}
          </Text>
          <Text className="text-sm">
            <Text className="font-semibold">Nombre de places: </Text>
            {vehicule.maximumPassenger}
          </Text>
          <Text className="text-sm">
            <Text className="font-semibold">Trajets effectués: </Text>
            {vehicule.routesCount}
          </Text>
        </View>

        <Button
          onPress={() => {
            if (!vehicule.default) toggleDefaultVehicule(vehicule.id);
            else close();
          }}
          className={cn("rounded-xl", vehicule.default && "bg-muted")}
        >
          <Text>
            {vehicule.default
              ? "Véhicule par défaut (sélectionnez un autre pour changer)"
              : "Définir comme véhicule par défaut"}
          </Text>
        </Button>

        {vehicule.routesCount === 0 ? (
          <Button
            variant="destructive"
            className="mt-3 rounded-xl"
            onPress={() => confirmDeleteVehicule(vehicule)}
          >
            <Text>Supprimer ce véhicule</Text>
          </Button>
        ) : (
          <Text className="mt-3 text-xs text-center text-muted-foreground">
            Ce véhicule a déjà servi à un trajet : il ne peut pas être supprimé.
          </Text>
        )}
      </View>,
      ["58%"],
    );
  };

  return (
    <>
      <CommissionPendingModal
        visible={
          isFocused &&
          commissionPopupVisible &&
          firstPendingPayment != null &&
          !paymentsData?.isAccountBlocked &&
          !blockingModalOpen
        }
        onClose={() => setCommissionPopupVisible(false)}
        onPay={() => {
          setCommissionPopupVisible(false);
          router.push("/(stack)/payment" as any);
        }}
        pendingPayments={paymentsData?.pendingPayments ?? []}
        pendingCommissionTotal={paymentsData?.pendingCommission}
      />
      <View className="flex-1 bg-background">
        <View className="px-5 h-32 bg-primary pt-safe">
          <View className="flex-row justify-between items-center pt-3">
            <Text className="text-2xl font-bold text-white">
              {activeTab === "mes-trajets"
                ? "Publier un trajet"
                : "Mes véhicules"}
            </Text>
            {activeTab === "mes-trajets" && !paymentsData?.isAccountBlocked ? (
              <View className="flex-row gap-1 items-center">
                {/*  <TouchableOpacity
                  onPress={() =>
                    setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                  }
                  accessibilityLabel={
                    sortOrder === "asc"
                      ? "Tri : départ le plus tôt"
                      : "Tri : départ le plus tard"
                  }
                  hitSlop={8}
                  className="p-2"
                >
                  <MaterialCommunityIcons
                    name={
                      sortOrder === "asc"
                        ? "sort-clock-ascending"
                        : "sort-clock-descending"
                    }
                    size={24}
                    color="white"
                  />
                </TouchableOpacity> */}
                <TouchableOpacity
                  onPress={() => router.push("/(stack)/share-route" as any)}
                  className="p-2 bg-white rounded-full"
                >
                  <Ionicons name="add-circle" size={28} color="teal" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>

        <View className="flex-1 px-5 pt-4">
          {paymentsData?.isAccountBlocked ? (
            <View className="flex-1 justify-center px-2 py-10">
              <View className="items-center p-6 bg-red-50 rounded-3xl border border-red-200">
                <MaterialCommunityIcons
                  name="account-lock"
                  size={56}
                  color="#b91c1c"
                />
                <Text className="mt-4 text-xl font-bold text-center text-red-900">
                  Compte bloqué
                </Text>
                <Text className="mt-2 text-sm text-center text-red-800/90">
                  Vous avez deux commissions non payées. Le délai de 24h après
                  la fin du second trajet est dépassé. Réglez vos commissions
                  pour débloquer la publication de trajets.
                </Text>
                <Button
                  className="mt-6 w-full rounded-xl"
                  onPress={() => router.push("/(stack)/payment" as any)}
                >
                  <Text className="font-semibold text-white">
                    Payer les commissions
                  </Text>
                </Button>
              </View>
            </View>
          ) : null}

          {!paymentsData?.isAccountBlocked ? (
            <>
              <View className="hidden flex-row p-1 mb-4 rounded-xl bg-muted">
                <TouchableOpacity
                  onPress={() => setActiveTab("mes-trajets")}
                  className={cn(
                    "flex-1 py-2 rounded-lg items-center justify-center",
                    activeTab === "mes-trajets" && "bg-background shadow-sm",
                  )}
                >
                  <Text
                    className={cn(
                      "font-semibold text-sm",
                      activeTab === "mes-trajets"
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    Mes trajets
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setActiveTab("vehicules")}
                  className={cn(
                    "flex-1 py-2 rounded-lg items-center justify-center",
                    activeTab === "vehicules" && "bg-background shadow-sm",
                  )}
                >
                  <Text
                    className={cn(
                      "font-semibold text-sm",
                      activeTab === "vehicules"
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    Véhicules
                  </Text>
                </TouchableOpacity>
              </View>

              {activeTab === "mes-trajets" ? (
                <ScrollView
                  className="flex-1"
                  contentContainerClassName="px-0 pb-8"
                  showsVerticalScrollIndicator={false}
                >
                  {activeTripInProgress ? (
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() =>
                        router.push({
                          pathname: "/(stack)/active-trip",
                          params: { routeId: activeTripInProgress.id },
                        } as any)
                      }
                      className="flex-row gap-3 items-center p-4 mb-4 bg-blue-50 rounded-2xl border border-blue-300"
                    >
                      <MaterialCommunityIcons
                        name="map-marker-path"
                        size={28}
                        color="#2563eb"
                      />
                      <View className="flex-1">
                        <Text className="text-sm font-bold text-blue-900">
                          Trajet en cours
                        </Text>
                        <Text
                          className="text-xs text-blue-800/90"
                          numberOfLines={2}
                        >
                          {activeTripInProgress.from} →{" "}
                          {activeTripInProgress.to}
                        </Text>
                        <Text className="mt-1 text-xs font-semibold text-primary">
                          Reprendre la carte du trajet
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={22}
                        color="#2563eb"
                      />
                    </TouchableOpacity>
                  ) : null}
                  {totalPendingRequests > 0 ? (
                    <TouchableOpacity
                      activeOpacity={0.88}
                      onPress={() => setShowPendingOnly((prev) => !prev)}
                      className={cn(
                        "p-4 mb-4 rounded-2xl border-2",
                        showPendingOnly
                          ? "bg-amber-100 border-amber-600"
                          : "bg-amber-50 border-amber-300/60",
                      )}
                    >
                      <View className="flex-row gap-3 items-center">
                        <View className="justify-center items-center rounded-full size-11 bg-amber-500/20">
                          <MaterialCommunityIcons
                            name="account-clock-outline"
                            size={24}
                            color="#b45309"
                          />
                        </View>
                        <View className="flex-1">
                          <Text className="text-base font-extrabold text-amber-950">
                            Demandes en attente
                          </Text>
                          <Text className="mt-0.5 text-xs text-amber-900/85">
                            {totalPendingRequests} demande
                            {totalPendingRequests > 1 ? "s" : ""} à traiter —{" "}
                            {showPendingOnly
                              ? "touchez pour afficher tous les trajets"
                              : "touchez pour filtrer la liste"}
                          </Text>
                        </View>
                        <Ionicons
                          name={
                            showPendingOnly ? "chevron-back" : "chevron-forward"
                          }
                          size={22}
                          color="#b45309"
                        />
                      </View>
                    </TouchableOpacity>
                  ) : null}
                  {/* Gains */}
                  <View className="p-4 mb-6 rounded-2xl border border-primary/20 bg-primary/10">
                    <View className="flex-row justify-between items-center">
                      <Text className="text-sm opacity-70">Mes gains</Text>
                      {driverStats && driverStats.completedCount > 0 ? (
                        <View className="flex-row items-center px-2 py-1 rounded-full bg-emerald-500/15">
                          <Ionicons
                            name="trending-up-outline"
                            size={14}
                            color="#10b981"
                          />
                          <Text className="ml-1 text-xs text-emerald-600">
                            {driverStats.completedCount} trajet(s) terminé(s)
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text className="mt-2 text-3xl font-bold">
                      {(driverStats?.totalGains ?? 0).toLocaleString("fr-FR")}{" "}
                      FCFA
                    </Text>
                    <Text className="mt-1 text-xs opacity-60">
                      Cumul des trajets terminés
                    </Text>
                  </View>

                  <View className="flex-row justify-between items-center mb-3">
                    <Text className="flex-1 mr-2 text-lg font-semibold">
                      {showPendingOnly
                        ? "Trajets avec demandes en attente"
                        : "Mes trajets publiés"}
                    </Text>
                    {showPendingOnly ? (
                      <TouchableOpacity
                        onPress={() => setShowPendingOnly(false)}
                        className="flex-row items-center px-3 py-2 rounded-xl border border-primary/30 bg-primary/10"
                      >
                        <Ionicons
                          name="close-circle"
                          size={18}
                          color="#6366f1"
                        />
                        <Text className="ml-1 text-sm font-semibold text-primary">
                          Tout afficher
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() =>
                          router.push("/(stack)/driver-trips" as any)
                        }
                      >
                        <Text className="text-sm font-medium text-primary">
                          Voir tout
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View className="gap-3">
                    {isLoadingRoutes ? (
                      <ActivityIndicator
                        size="large"
                        color="#6366f1"
                        className="py-8"
                      />
                    ) : trips.length === 0 ? (
                      <View className="items-center py-8">
                        <Text className="text-muted-foreground">
                          Aucun trajet publié
                        </Text>
                      </View>
                    ) : tripsFiltered.length === 0 ? (
                      <View className="items-center px-4 py-10">
                        <MaterialCommunityIcons
                          name="filter-remove-outline"
                          size={40}
                          color="#94a3b8"
                        />
                        <Text className="mt-3 text-center text-muted-foreground">
                          {showPendingOnly
                            ? "Aucun trajet ne correspond à ce filtre pour le moment."
                            : "Aucun trajet à venir"}
                        </Text>
                        {showPendingOnly ? (
                          <TouchableOpacity
                            onPress={() => setShowPendingOnly(false)}
                            className="px-4 py-2 mt-4 rounded-xl bg-primary"
                          >
                            <Text className="text-sm font-semibold text-white">
                              Effacer le filtre
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : (
                      tripsFiltered.map((trip, index) => {
                        const statusStyle = statusConfig(trip.status, trip.vehicleType);
                        const pendingCount = trip.passengers.filter(
                          (p) => p.status === "PENDING",
                        ).length;
                        const acceptedCount = trip.passengers.filter(
                          (p) =>
                            p.status === "ACCEPTED" || p.status === "COMPLETED",
                        ).length;

                        return (
                          <Animated.View
                            key={trip.id}
                            entering={FadeInDown.delay(index * 80).duration(
                              350,
                            )}
                          >
                            <TouchableOpacity
                              activeOpacity={0.9}
                              className="p-4 bg-white rounded-2xl border border-gray-300 shadow-sm shadow-black/5"
                              onPress={() => openTripSheet(trip)}
                            >
                              <View className="flex-row justify-between items-center mb-3">
                                <View className="flex-row flex-1 items-center pr-3">
                                  <View className="p-2 mr-2 rounded-full bg-blue-500/10">
                                    <MaterialCommunityIcons
                                      name="map-marker-outline"
                                      size={18}
                                      color="#2563eb"
                                    />
                                  </View>
                                  <View className="flex-1">
                                    <Text className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                      Départ
                                    </Text>
                                    <Text
                                      className="text-sm font-semibold text-foreground"
                                      numberOfLines={1}
                                    >
                                      {trip.from}
                                    </Text>
                                  </View>
                                </View>
                                <View
                                  className={cn(
                                    "flex-row items-center rounded-full px-2 py-1",
                                    statusStyle.statusColor,
                                  )}
                                >
                                  <MaterialCommunityIcons
                                    name={statusStyle.icon as any}
                                    size={14}
                                    color={statusStyle.statusIconColor}
                                  />
                                  <Text className="ml-1 text-xs font-semibold">
                                    {trip.status}
                                  </Text>
                                </View>
                              </View>

                              <View className="flex-row items-center mb-3">
                                <View className="p-2 mr-2 rounded-full bg-rose-500/10">
                                  <MaterialCommunityIcons
                                    name="map-marker-outline"
                                    size={18}
                                    color="#e11d48"
                                  />
                                </View>
                                <View className="flex-1">
                                  <Text className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                    Arrivée
                                  </Text>
                                  <Text
                                    className="text-sm font-semibold text-foreground"
                                    numberOfLines={1}
                                  >
                                    {trip.to}
                                  </Text>
                                </View>
                              </View>

                              <View className="flex-row justify-between items-center">
                                <View className="flex-row gap-3 items-center">
                                  <View className="flex-row items-center">
                                    <MaterialCommunityIcons
                                      name="clock-outline"
                                      size={16}
                                      color="#9ca3af"
                                    />
                                    <Text className="ml-1 text-xs text-muted-foreground">
                                      {trip.date}
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              <View className="flex-row flex-wrap gap-2 items-center mt-2">
                                {pendingCount > 0 ? (
                                  <View className="flex-row items-center">
                                    <View className="flex-row -space-x-2">
                                      {trip.passengers
                                        .filter((p) => p.status === "PENDING")
                                        .slice(0, 3)
                                        .map((p) => (
                                          <Avatar
                                            key={p.id}
                                            className="border-2 border-white size-7"
                                            alt={p.name}
                                          >
                                            <AvatarImage
                                              source={{ uri: p.image }}
                                            />
                                            <AvatarFallback>
                                              <Text className="text-[8px]">
                                                {p.name[0]}
                                              </Text>
                                            </AvatarFallback>
                                          </Avatar>
                                        ))}
                                    </View>
                                    <View className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/15">
                                      <Text className="text-xs font-semibold text-amber-700">
                                        {pendingCount} demande
                                        {pendingCount > 1 ? "s" : ""} en attente
                                      </Text>
                                    </View>
                                  </View>
                                ) : null}
                                {acceptedCount > 0 ? (
                                  <View className="px-2 py-0.5 rounded-full bg-emerald-500/15">
                                    <Text className="text-xs font-semibold text-emerald-700">
                                      {acceptedCount} demande
                                      {acceptedCount > 1 ? "s" : ""} acceptée
                                      {acceptedCount > 1 ? "s" : ""}
                                    </Text>
                                  </View>
                                ) : null}
                                {pendingCount === 0 && acceptedCount === 0 ? (
                                  <View className="px-2 py-0.5 rounded-full bg-gray-200">
                                    <Text className="text-xs font-medium text-muted-foreground">
                                      Aucune demande
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            </TouchableOpacity>
                          </Animated.View>
                        );
                      })
                    )}
                  </View>
                </ScrollView>
              ) : (
                <ScrollView
                  className="flex-1"
                  contentContainerClassName="px-0 pb-8"
                  showsVerticalScrollIndicator={false}
                >
                  <View className="flex-row justify-between items-center mb-5">
                    <Text className="text-lg font-semibold">
                      Choisir un type de véhicule
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        router.push("/(stack)/manage-vehicle" as any)
                      }
                    >
                      <Text className="font-medium text-primary">Gérer</Text>
                    </TouchableOpacity>
                  </View>

                  <View className="gap-4">
                    {isLoadingVehicles ? (
                      <ActivityIndicator
                        size="large"
                        color="#6366f1"
                        className="py-8"
                      />
                    ) : vehicules.length === 0 ? (
                      <View className="items-center py-8">
                        <Text className="text-muted-foreground">
                          Aucun véhicule
                        </Text>
                      </View>
                    ) : (
                      vehicules.map((vehicule) => (
                        <View
                          className={cn(
                            "flex-row items-center rounded-2xl border border-gray p-4",
                            vehicule.default
                              ? "border-primary bg-primary/5"
                              : "opacity-80",
                          )}
                          key={vehicule.id}
                        >
                          <TouchableOpacity
                            className="flex-row flex-1 items-center"
                            activeOpacity={0.8}
                            onPress={() => openVehiculeModal(vehicule)}
                          >
                            <View className="justify-center items-center bg-gray-200 rounded-xl size-12">
                              <Ionicons
                                name={
                                  vehicule.type === "MOTORCYCLE"
                                    ? "bicycle-outline"
                                    : "car-sport-outline"
                                }
                                size={24}
                                color="black"
                              />
                            </View>
                            <View className="flex-1 pl-3">
                              <Text className="text-base font-semibold">
                                {vehicule.name}
                              </Text>
                              <Text className="text-xs opacity-50">
                                {vehicule.default
                                  ? "Véhicule par défaut"
                                  : "Véhicule secondaire"}
                                {" · "}
                                {vehicule.routesCount} trajet
                                {vehicule.routesCount > 1 ? "s" : ""}
                              </Text>
                            </View>
                          </TouchableOpacity>

                          {vehicule.routesCount === 0 ? (
                            <TouchableOpacity
                              hitSlop={12}
                              className="p-2 ml-1"
                              disabled={deleteVehicleMutation.isPending}
                              onPress={() => confirmDeleteVehicule(vehicule)}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={20}
                                color="#dc2626"
                              />
                            </TouchableOpacity>
                          ) : null}

                          {vehicule.default ? (
                            <View className="px-2 py-1 ml-1 rounded-full bg-primary/15">
                              <Text className="text-xs font-medium text-primary">
                                Sélectionné
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ))
                    )}
                  </View>
                </ScrollView>
              )}
            </>
          ) : null}
        </View>
      </View>
    </>
  );
};

export default Setting;
