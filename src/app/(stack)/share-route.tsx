import {
  PlaceSearchInput,
  type PlaceSearchResult,
} from "@/src/components/Map/PlaceSearchInput";
import { PublishRestrictionSheet } from "@/src/components/driver/PublishRestrictionSheet";
import { Button } from "@/src/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/src/components/ui/card";
import { Text } from "@/src/components/ui/text";
import { getPublishRestriction } from "@/src/lib/publishRequirements";
import {
  cn,
  formatPriceDisplay,
  getTripPriceCommissionSplit,
  tripPriceForVehicle,
} from "@/src/lib/utils";
import { getPaymentsSummary } from "@/src/services/payment.service";
import { createRoute } from "@/src/services/route.service";
import { getUser } from "@/src/services/user.service";
import { getVehicules } from "@/src/services/vehicle.service";
import { useBottomSheetStore } from "@/src/store/bottomSheet.store";
import type { VehicleApi } from "@/src/types/api";
import { reverseGeocode } from "@/src/utils/placeLookup";
import { calculateRouteWithGoogle } from "@/src/utils/routeGeometry";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import React from "react";
import {
  Alert,
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, {
  Marker,
  Polyline,
  type LatLng,
  type MapPressEvent,
} from "react-native-maps";
import Animated, { FadeInDown } from "react-native-reanimated";

type PointField = "depart" | "arrivee";
type FormStep = 1 | 2 | 3 | 4 | 5;

type RoutePoint = {
  latitude: number;
  longitude: number;
  label: string;
  address: string;
};

type Quartier = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
};

const defaultRegion = {
  latitude: 12.6392,
  longitude: -8.0029,
  latitudeDelta: 0.12,
  longitudeDelta: 0.12,
};

const quartiers: Quartier[] = [
  {
    id: "hamdallaye",
    name: "Hamdallaye",
    latitude: 12.6337,
    longitude: -8.0059,
  },
  { id: "aci2000", name: "ACI 2000", latitude: 12.6201, longitude: -8.0264 },
  {
    id: "badalabougou",
    name: "Badalabougou",
    latitude: 12.6333,
    longitude: -7.9833,
  },
  { id: "sogoniko", name: "Sogoniko", latitude: 12.5987, longitude: -8.0099 },
  {
    id: "lafiabougou",
    name: "Lafiabougou",
    latitude: 12.6743,
    longitude: -8.0098,
  },
  {
    id: "kalaban",
    name: "Kalaban Coura",
    latitude: 12.5658,
    longitude: -7.9896,
  },
  { id: "niamakoro", name: "Niamakoro", latitude: 12.5854, longitude: -7.9502 },
];

const formatPointLabel = (lat: number, lng: number) =>
  `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

const formatDate = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
const formatTime = (d: Date) =>
  d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const ShareRouteScreen = () => {
  const mapRef = React.useRef<MapView>(null);
  const [step, setStep] = React.useState<FormStep>(1);
  const [selectedVehicleId, setSelectedVehicleId] = React.useState<
    string | null
  >(null);
  const [activeMapField, setActiveMapField] = React.useState<PointField | null>(
    null,
  );
  const [pendingPoint, setPendingPoint] = React.useState<RoutePoint | null>(
    null,
  );
  const [quartierSearch, setQuartierSearch] = React.useState("");
  const [isResolvingPlace, setIsResolvingPlace] = React.useState(false);
  const [departure, setDeparture] = React.useState<RoutePoint | null>(null);
  const [arrival, setArrival] = React.useState<RoutePoint | null>(null);
  const [routeCoordinates, setRouteCoordinates] = React.useState<LatLng[]>([]);
  const [seats, setSeats] = React.useState(1);
  const [tripDateValue, setTripDateValue] = React.useState<Date | null>(null);
  const [tripTimeValue, setTripTimeValue] = React.useState<Date | null>(null);
  const [pickerMode, setPickerMode] = React.useState<"date" | "time" | null>(
    null,
  );
  const [pickerTempValue, setPickerTempValue] = React.useState(new Date());
  const [currentLocation, setCurrentLocation] = React.useState<LatLng | null>(
    null,
  );
  const [distanceKm, setDistanceKm] = React.useState("0");
  const [durationMin, setDurationMin] = React.useState(0);
  const [isPublishing, setIsPublishing] = React.useState(false);
  const [vehiclePickerOpen, setVehiclePickerOpen] = React.useState(false);
  const [vehicleIdsBeforeAdd, setVehicleIdsBeforeAdd] = React.useState<
    string[] | null
  >(null);

  const applyPickerValue = React.useCallback(
    (value: Date, mode: "date" | "time"): boolean => {
      if (mode === "date") {
        setTripDateValue(value);
        return true;
      }

      const combined = new Date(tripDateValue ?? new Date());
      combined.setHours(value.getHours(), value.getMinutes(), 0, 0);
      if (combined < new Date()) {
        Alert.alert(
          "Heure invalide",
          "L'heure sélectionnée est déjà passée. Veuillez choisir une heure future.",
        );
        return false;
      }
      setTripTimeValue(value);
      return true;
    },
    [tripDateValue],
  );

  const onPickerChange = React.useCallback(
    (event: DateTimePickerEvent, selected?: Date) => {
      if (!pickerMode) return;

      if (event.type === "dismissed") {
        if (Platform.OS === "android") setPickerMode(null);
        return;
      }

      if (!selected) return;
      setPickerTempValue(selected);

      if (Platform.OS === "android" && event.type === "set") {
        const isApplied = applyPickerValue(selected, pickerMode);
        if (isApplied) setPickerMode(null);
      }
    },
    [applyPickerValue, pickerMode],
  );

  const openPicker = React.useCallback(
    (mode: "date" | "time") => {
      const value =
        mode === "date"
          ? (tripDateValue ?? new Date())
          : (tripTimeValue ?? new Date());
      setPickerTempValue(value);

      if (Platform.OS === "android") {
        DateTimePickerAndroid.open({
          value,
          mode,
          is24Hour: true,
          minimumDate: mode === "date" ? new Date() : undefined,
          onChange: (event, selected) => {
            if (event.type !== "set" || !selected) return;
            setPickerTempValue(selected);
            void applyPickerValue(selected, mode);
          },
        });
        return;
      }

      setPickerMode(mode);
    },
    [applyPickerValue, tripDateValue, tripTimeValue],
  );

  const { data: vehicles = [] } = useQuery(getVehicules());
  const queryClient = useQueryClient();
  const { data: userProfile, refetch: refetchUserProfile } =
    useQuery(getUser());
  const { open: openSheet, close: closeSheet } = useBottomSheetStore();
  const [isCheckingRequirements, setIsCheckingRequirements] =
    React.useState(false);

  // Retour depuis « Mes documents » : le profil (permis, vérification) est relu.
  useFocusEffect(
    React.useCallback(() => {
      void refetchUserProfile();
    }, [refetchUserProfile]),
  );
  const { data: paymentsData } = useQuery({
    ...getPaymentsSummary(),
    refetchInterval: 10_000,
  });
  const commissionBlockAlertShown = React.useRef(false);

  React.useEffect(() => {
    if (!paymentsData?.isAccountBlocked || commissionBlockAlertShown.current) {
      return;
    }
    commissionBlockAlertShown.current = true;
    Alert.alert(
      "Compte bloqué",
      "Réglez vos commissions impayées pour publier un trajet.",
      [{ text: "OK", onPress: () => router.back() }],
    );
  }, [paymentsData?.isAccountBlocked]);
  const selectedVehicle = selectedVehicleId
    ? vehicles.find((v) => v.id === selectedVehicleId)
    : null;
  const maxSeats = selectedVehicle?.maximumPassenger ?? 4;

  React.useEffect(() => {
    if (vehicleIdsBeforeAdd) {
      const newlyAddedVehicle = vehicles.find(
        (vehicle: VehicleApi) => !vehicleIdsBeforeAdd.includes(vehicle.id),
      );
      if (newlyAddedVehicle) {
        setSelectedVehicleId(newlyAddedVehicle.id);
        setVehicleIdsBeforeAdd(null);
        return;
      }
    }

    if (vehicles.length > 0 && !selectedVehicleId) {
      const defaultVehicle = vehicles.find((v: VehicleApi) => v.default);
      setSelectedVehicleId(defaultVehicle?.id ?? vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId, vehicleIdsBeforeAdd]);

  const filteredQuartiers = React.useMemo(() => {
    const q = quartierSearch.trim().toLowerCase();
    return !q
      ? quartiers
      : quartiers.filter((x) => x.name.toLowerCase().includes(q));
  }, [quartierSearch]);

  /**
   * Restriction liée au véhicule choisi (voiture → permis ; moto → compte vérifié).
   * Tant qu'elle existe, impossible de dépasser l'étape « Véhicule ».
   */
  const publishRestriction = React.useMemo(
    () =>
      selectedVehicle && userProfile
        ? getPublishRestriction(userProfile, selectedVehicle.type)
        : null,
    [selectedVehicle, userProfile],
  );

  const showPublishRestrictionSheet = React.useCallback(
    (
      restriction: NonNullable<ReturnType<typeof getPublishRestriction>>,
      vehicleType: VehicleApi["type"],
    ) => {
      openSheet(
        <PublishRestrictionSheet
          restriction={restriction}
          vehicleType={vehicleType}
          onClose={closeSheet}
          onAction={() => {
            closeSheet();
            router.push("/(stack)/edit-permit" as any);
          }}
        />,
        [],
        { scrollable: false },
      );
    },
    [closeSheet, openSheet],
  );

  /** « Continuer » après le choix du véhicule : profil relu sur le serveur puis contrôle. */
  const handleVehicleStepContinue = async (): Promise<void> => {
    if (!selectedVehicle || isCheckingRequirements) return;
    setIsCheckingRequirements(true);
    try {
      let profile = userProfile;
      try {
        profile = await queryClient.fetchQuery({
          ...getUser(),
          staleTime: 0,
        });
      } catch {
        // Hors ligne : on se base sur le dernier profil connu.
      }
      if (!profile) {
        Alert.alert(
          "Vérification impossible",
          "Impossible de vérifier votre compte pour le moment. Vérifiez votre connexion internet puis réessayez.",
        );
        return;
      }
      const restriction = getPublishRestriction(profile, selectedVehicle.type);
      if (restriction) {
        showPublishRestrictionSheet(restriction, selectedVehicle.type);
        return;
      }
      setStep(2);
    } finally {
      setIsCheckingRequirements(false);
    }
  };

  const canGoStep2 =
    Boolean(selectedVehicleId) && Boolean(userProfile) && !publishRestriction;
  const canGoStep3 = canGoStep2 && Boolean(departure) && Boolean(arrival);
  const canGoStep4 =
    canGoStep3 && Boolean(tripDateValue) && Boolean(tripTimeValue);
  const canGoStep5 = canGoStep4;
  const seatsNum = Math.min(Math.max(seats, 1), maxSeats);
  const canSubmit = canGoStep4 && seatsNum >= 1;

  const unitTripPrice = React.useMemo(() => {
    if (!selectedVehicle) return 0;
    return tripPriceForVehicle(Number(distanceKm), 1, selectedVehicle.type);
  }, [selectedVehicle, distanceKm]);

  const priceSplit = React.useMemo(
    () => getTripPriceCommissionSplit(unitTripPrice),
    [unitTripPrice],
  );

  /** Adresse lisible du point ; à défaut, ses coordonnées (jamais de point « vide »). */
  const getAddressFromCoordinates = async (lat: number, lng: number) =>
    (await reverseGeocode(lat, lng)) ?? formatPointLabel(lat, lng);

  /** Dernière interaction avec la recherche (saisie, focus, ligne choisie). */
  const lastSearchInteractionRef = React.useRef(0);
  /** Numéro de la dernière sélection : une réponse tardive ne l'écrase pas. */
  const pointSelectionSeqRef = React.useRef(0);

  const markSearchInteraction = React.useCallback(() => {
    lastSearchInteractionRef.current = Date.now();
  }, []);

  const handlePlaceSelected = React.useCallback((place: PlaceSearchResult) => {
    pointSelectionSeqRef.current += 1;
    lastSearchInteractionRef.current = Date.now();
    setPendingPoint({
      latitude: place.latitude,
      longitude: place.longitude,
      label: place.displayName,
      address: place.displayName,
    });
    mapRef.current?.animateToRegion({
      latitude: place.latitude,
      longitude: place.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    });
  }, []);

  const calculateRoute = async (from: RoutePoint, to: RoutePoint) => {
    try {
      const departureHint =
        tripDateValue && tripTimeValue
          ? (() => {
              const c = new Date(tripDateValue);
              c.setHours(
                tripTimeValue.getHours(),
                tripTimeValue.getMinutes(),
                0,
                0,
              );
              return c;
            })()
          : undefined;
      const result = await calculateRouteWithGoogle(
        from.latitude,
        from.longitude,
        to.latitude,
        to.longitude,
        departureHint,
      );
      setRouteCoordinates(result.coords);
      setDistanceKm(result.distanceKm);
      setDurationMin(result.durationMin);
    } catch {
      setRouteCoordinates([]);
      setDistanceKm("0");
      setDurationMin(0);
    }
  };

  const onCoordinatePress = async (coordinate: LatLng) => {
    if (!activeMapField) return;
    // Appui « à travers » la liste de résultats (ou juste après le choix d'une
    // ligne) : on ne remplace pas l'adresse choisie par le point sous le doigt.
    if (isResolvingPlace) return;
    if (Date.now() - lastSearchInteractionRef.current < 700) return;
    const { latitude, longitude } = coordinate;
    const seq = ++pointSelectionSeqRef.current;
    const address = await getAddressFromCoordinates(latitude, longitude);
    if (seq !== pointSelectionSeqRef.current) return;
    const pt: RoutePoint = {
      latitude,
      longitude,
      label: formatPointLabel(latitude, longitude),
      address,
    };
    setPendingPoint(pt);
    if (activeMapField === "depart" && arrival)
      await calculateRoute(pt, arrival);
    if (activeMapField === "arrivee" && departure)
      await calculateRoute(departure, pt);
  };

  const onMapPress = async (e: MapPressEvent) => {
    await onCoordinatePress(e.nativeEvent.coordinate);
  };

  const applyCurrentLocation = async () => {
    if (!activeMapField) return;
    if (!currentLocation) {
      Alert.alert(
        "Position indisponible",
        "Votre position n'est pas encore disponible. Activez la localisation puis réessayez.",
      );
      return;
    }
    const seq = ++pointSelectionSeqRef.current;
    const address = await getAddressFromCoordinates(
      currentLocation.latitude,
      currentLocation.longitude,
    );
    if (seq !== pointSelectionSeqRef.current) return;
    const pt: RoutePoint = {
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
      label: formatPointLabel(
        currentLocation.latitude,
        currentLocation.longitude,
      ),
      address,
    };
    setPendingPoint(pt);
    if (activeMapField === "depart" && arrival)
      await calculateRoute(pt, arrival);
    if (activeMapField === "arrivee" && departure)
      await calculateRoute(departure, pt);
  };

  const setPointFromQuartier = async (q: Quartier) => {
    pointSelectionSeqRef.current += 1;
    const displayName = q.name.trim();
    const pt: RoutePoint = {
      latitude: q.latitude,
      longitude: q.longitude,
      label: displayName,
      address: displayName,
    };
    setPendingPoint(pt);
    if (activeMapField === "depart" && arrival)
      await calculateRoute(pt, arrival);
    if (activeMapField === "arrivee" && departure)
      await calculateRoute(departure, pt);
    mapRef.current?.animateToRegion({
      latitude: q.latitude,
      longitude: q.longitude,
      latitudeDelta: 0.03,
      longitudeDelta: 0.03,
    });
  };

  const confirmSelectedPoint = async () => {
    if (!activeMapField || !pendingPoint) return;
    if (activeMapField === "depart") setDeparture(pendingPoint);
    else setArrival(pendingPoint);
    if (activeMapField === "depart" && arrival)
      await calculateRoute(pendingPoint, arrival);
    if (activeMapField === "arrivee" && departure)
      await calculateRoute(departure, pendingPoint);
    setActiveMapField(null);
    setPendingPoint(null);
    setQuartierSearch("");
  };

  const openMapPicker = (field: PointField) => {
    setIsResolvingPlace(false);
    setActiveMapField(field);
    setPendingPoint(field === "depart" ? departure : arrival);
    setQuartierSearch("");
  };

  const closeMapPicker = async () => {
    setIsResolvingPlace(false);
    setActiveMapField(null);
    setPendingPoint(null);
    setQuartierSearch("");
    if (departure && arrival) await calculateRoute(departure, arrival);
  };

  const handlePublish = async () => {
    if (!departure || !arrival || !selectedVehicle) return;
    if (tripDateValue && tripTimeValue) {
      const combined = new Date(tripDateValue);
      combined.setHours(
        tripTimeValue.getHours(),
        tripTimeValue.getMinutes(),
        0,
        0,
      );
      if (combined < new Date()) {
        Alert.alert(
          "Date invalide",
          "La date et l'heure sélectionnées sont déjà passées.",
        );
        return;
      }
    }
    setIsPublishing(true);
    try {
      await createRoute({
        pickupLat: departure.latitude,
        pickupLng: departure.longitude,
        dropLat: arrival.latitude,
        dropLng: arrival.longitude,
        pickupAddress: departure.address,
        dropAddress: arrival.address,
        price: tripPriceForVehicle(Number(distanceKm), 1, selectedVehicle.type),
        vehicleId: selectedVehicle.id,
        distanceKm: Number(distanceKm),
        durationMin,
        availableSeats: seatsNum,
        departureAt:
          tripDateValue && tripTimeValue
            ? new Date(
                tripDateValue.getFullYear(),
                tripDateValue.getMonth(),
                tripDateValue.getDate(),
                tripTimeValue.getHours(),
                tripTimeValue.getMinutes(),
              ).toISOString()
            : undefined,
      });
      router.back();
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Erreur lors de la publication";
      Alert.alert("Publication impossible", message, [
        { text: "Fermer", style: "cancel" },
        ...(message.toLowerCase().includes("commission")
          ? [
              {
                text: "Payer maintenant",
                onPress: () => router.push("/(stack)/payment" as any),
              },
            ]
          : []),
      ]);
    } finally {
      setIsPublishing(false);
    }
  };

  const previewDeparture =
    activeMapField === "depart" && pendingPoint ? pendingPoint : departure;
  const previewArrival =
    activeMapField === "arrivee" && pendingPoint ? pendingPoint : arrival;

  const hasDraftProgress =
    step > 1 ||
    selectedVehicleId !== null ||
    departure !== null ||
    arrival !== null ||
    tripDateValue !== null ||
    tripTimeValue !== null;

  const handleGoBack = React.useCallback(() => {
    if (!hasDraftProgress) {
      router.back();
      return;
    }

    Alert.alert(
      "Annuler le trajet",
      "Voulez-vous vraiment annuler la publication de ce trajet ? Vos modifications seront perdues.",
      [
        { text: "Non", style: "cancel" },
        {
          text: "Oui, annuler",
          style: "destructive",
          onPress: () => router.back(),
        },
      ],
    );
  }, [hasDraftProgress]);

  React.useEffect(() => {
    if (!hasDraftProgress) return;

    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleGoBack();
      return true;
    });

    return () => sub.remove();
  }, [hasDraftProgress, handleGoBack]);

  React.useEffect(() => {
    if (!selectedVehicle) return;
    setSeats((previousSeats) =>
      Math.min(previousSeats, selectedVehicle.maximumPassenger),
    );
  }, [selectedVehicle]);

  if (activeMapField) {
    return (
      <View className="flex-1 bg-background">
        <View className="px-5 pb-4 bg-primary pt-safe">
          <View className="flex-row justify-between items-center pt-3 mb-4">
            <TouchableOpacity onPress={() => void closeMapPicker()}>
              <Ionicons name="chevron-back" size={24} color="white" />
            </TouchableOpacity>
            <Text className="text-lg font-bold text-white">
              Choisir {activeMapField === "depart" ? "Départ" : "Arrivée"}
            </Text>
            <View className="w-6" />
          </View>
          <View className="z-50">
            <PlaceSearchInput
              onInteraction={markSearchInteraction}
              onResolvingChange={setIsResolvingPlace}
              onChangeText={setQuartierSearch}
              onPlaceSelected={handlePlaceSelected}
            />
            {quartierSearch.trim().length > 0 &&
            filteredQuartiers.length > 0 ? (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                className="mt-2 max-h-36"
                nestedScrollEnabled
              >
                <Text className="mb-2 text-xs font-semibold text-white/90">
                  Quartiers (nom exact enregistré)
                </Text>
                {filteredQuartiers.map((q) => (
                  <TouchableOpacity
                    key={q.id}
                    onPress={() => void setPointFromQuartier(q)}
                    className="py-2.5 border-b border-white/20"
                  >
                    <Text className="text-sm text-white">{q.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
          </View>
        </View>
        <View className="flex-1">
          <MapView
            ref={mapRef}
            style={{ flex: 1 }}
            initialRegion={defaultRegion}
            onPress={(e) => void onMapPress(e)}
            onPoiClick={(e: { nativeEvent: { coordinate: LatLng } }) =>
              void onCoordinatePress(e.nativeEvent.coordinate)
            }
            showsUserLocation
            onUserLocationChange={(e) => {
              const c = e.nativeEvent.coordinate;
              if (c)
                setCurrentLocation({
                  latitude: c.latitude,
                  longitude: c.longitude,
                });
            }}
          >
            {previewDeparture && (
              <Marker
                coordinate={{
                  latitude: previewDeparture.latitude,
                  longitude: previewDeparture.longitude,
                }}
                title="Départ"
                description={previewDeparture.address}
                pinColor="#2563eb"
              />
            )}
            {previewArrival && (
              <Marker
                coordinate={{
                  latitude: previewArrival.latitude,
                  longitude: previewArrival.longitude,
                }}
                title="Arrivée"
                description={previewArrival.address}
                pinColor="#e11d48"
              />
            )}
            {routeCoordinates.length > 1 && (
              <Polyline
                coordinates={routeCoordinates}
                strokeColor="#0ea5e9"
                strokeWidth={5}
              />
            )}
          </MapView>
          <TouchableOpacity
            className="absolute top-5 right-5 justify-center items-center bg-white rounded-full shadow-md size-11"
            onPress={() =>
              currentLocation &&
              mapRef.current?.animateToRegion({
                ...currentLocation,
                latitudeDelta: 0.04,
                longitudeDelta: 0.04,
              })
            }
          >
            <Ionicons name="locate-outline" size={20} color="#0f172a" />
          </TouchableOpacity>
          <View className="absolute right-5 bottom-5 left-5 p-4 bg-white rounded-2xl border shadow-lg mb-safe border-gray">
            <View className="p-3 rounded-xl border border-gray">
              <View className="flex-row gap-2 items-center">
                <Ionicons name="location-outline" size={16} color="#6366f1" />
                <Text className="text-xs text-muted-foreground">
                  Point sélectionné
                </Text>
              </View>
              <Text className="mt-1 text-sm font-semibold">
                {isResolvingPlace
                  ? "Recherche de l'adresse…"
                  : (pendingPoint?.address ?? "Aucun point sélectionné")}
              </Text>
            </View>
            <View className="flex-row gap-2 mt-3">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                onPress={() => void applyCurrentLocation()}
              >
                <Text>Ma position</Text>
              </Button>
              <Button
                className="flex-1 rounded-xl"
                disabled={!pendingPoint || isResolvingPlace}
                onPress={() => void confirmSelectedPoint()}
              >
                <Text>Terminer</Text>
              </Button>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <View className="px-5 pb-5 bg-primary pt-safe">
        <View className="flex-row justify-between items-center pt-3 mb-4">
          <TouchableOpacity
            onPress={() => {
              if (step === 1) {
                handleGoBack();
              } else {
                setStep((x) => (x - 1) as FormStep);
              }
            }}
          >
            <Ionicons name="chevron-back" size={24} color="white" />
          </TouchableOpacity>
          <Text className="text-lg font-bold text-white">
            Publier un trajet
          </Text>
          {step !== 1 ? (
            <TouchableOpacity onPress={() => router.back()}>
              <Ionicons name="close" size={24} color="white" />
            </TouchableOpacity>
          ) : (
            <View />
          )}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {[
            { id: 1, label: "Véhicule", icon: "car-sport-outline" },
            { id: 2, label: "Itinéraire", icon: "map-outline" },
            { id: 3, label: "Date/Heure", icon: "calendar-outline" },
            { id: 4, label: "Places", icon: "people-outline" },
            /*   { id: 5, label: "Récap", icon: "document-text-outline" }, */
          ].map((item) => {
            const active = step === item.id;
            const allowed =
              item.id === 1 ||
              (item.id === 2 && canGoStep2) ||
              (item.id === 3 && canGoStep3) ||
              (item.id === 4 && canGoStep4) ||
              (item.id === 5 && canGoStep5);
            return (
              <TouchableOpacity
                key={item.id}
                className={cn(
                  "flex-1 flex-row items-center justify-center rounded-xl px-2 py-2",
                  active ? "bg-white" : "bg-white/20",
                  !allowed && "opacity-40",
                )}
                disabled={!allowed}
                onPress={() => setStep(item.id as FormStep)}
              >
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={14}
                  color={active ? "#0f172a" : "white"}
                />
                <Text
                  className={cn(
                    "ml-1 font-semibold text-[11px]",
                    active ? "text-slate-900" : "text-white",
                  )}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {step !== 5 && (
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pb-8 pt-5"
        >
          {step === 1 && (
            <Animated.View entering={FadeInDown.duration(300)}>
              <Card>
                <CardHeader>
                  <CardTitle>Choisir le véhicule</CardTitle>
                </CardHeader>
                <CardContent className="gap-3">
                  <TouchableOpacity
                    onPress={() => setVehiclePickerOpen(true)}
                    className="flex-row justify-between items-center p-4 rounded-xl border border-gray"
                  >
                    <View className="flex-row flex-1 items-center">
                      {selectedVehicle?.photo ? (
                        <View className="p-2 rounded-full bg-primary/10">
                          <Ionicons
                            name={
                              selectedVehicle?.type === "MOTORCYCLE"
                                ? "bicycle-outline"
                                : "car-sport-outline"
                            }
                            size={24}
                            color="#6366f1"
                          />
                        </View>
                      ) : (
                        /*  <Image
                          source={{ uri: selectedVehicle.photo }}
                          className="overflow-hidden rounded-xl"
                          style={{ width: 48, height: 48 }}
                          contentFit="cover"
                        /> */
                        <View className="p-2 rounded-full bg-primary/10">
                          <Ionicons
                            name={
                              selectedVehicle?.type === "MOTORCYCLE"
                                ? "bicycle-outline"
                                : "car-sport-outline"
                            }
                            size={24}
                            color="#6366f1"
                          />
                        </View>
                      )}
                      <View className="flex-1 ml-3">
                        <Text className="font-semibold">
                          {selectedVehicle
                            ? selectedVehicle.name
                            : "Aucun véhicule sélectionné"}
                        </Text>
                        <Text className="text-xs text-muted-foreground">
                          {selectedVehicle
                            ? `${selectedVehicle.maximumPassenger} place(s)`
                            : "Appuyez pour choisir"}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setVehiclePickerOpen(true)}
                        className="p-2 rounded-full bg-primary/10"
                      >
                        <Ionicons name="pencil" size={20} color="#6366f1" />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                  {publishRestriction ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() =>
                        selectedVehicle &&
                        showPublishRestrictionSheet(
                          publishRestriction,
                          selectedVehicle.type,
                        )
                      }
                      className="flex-row gap-2 items-start p-3 bg-amber-50 rounded-xl border border-amber-200"
                    >
                      <Ionicons
                        name="alert-circle-outline"
                        size={18}
                        color="#b45309"
                      />
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-amber-800">
                          {publishRestriction.title}
                        </Text>
                        <Text className="mt-0.5 text-xs text-amber-700">
                          {publishRestriction.message}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : null}
                  <Button
                    className="mt-2 rounded-xl"
                    disabled={!selectedVehicleId || isCheckingRequirements}
                    onPress={() => void handleVehicleStepContinue()}
                  >
                    <Text>
                      {isCheckingRequirements ? "Vérification..." : "Continuer"}
                    </Text>
                  </Button>
                </CardContent>
              </Card>
            </Animated.View>
          )}

          {step === 2 && (
            <Animated.View entering={FadeInDown.duration(300)}>
              <Card>
                <CardHeader>
                  <CardTitle>Itinéraire</CardTitle>
                </CardHeader>
                <CardContent className="gap-3">
                  <TouchableOpacity
                    className="p-3 rounded-xl border border-gray"
                    onPress={() => openMapPicker("depart")}
                  >
                    <View className="flex-row gap-2 items-center">
                      <View className="p-2 rounded-full bg-blue-500/10">
                        <Ionicons
                          name="navigate-outline"
                          size={18}
                          color="#2563eb"
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-xs text-muted-foreground">
                          Départ
                        </Text>
                        <Text
                          className="mt-0.5 text-sm font-semibold"
                          numberOfLines={1}
                        >
                          {departure?.address ?? "Choisir un point de départ"}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color="#94a3b8"
                      />
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    className="p-3 rounded-xl border border-gray"
                    onPress={() => openMapPicker("arrivee")}
                  >
                    <View className="flex-row gap-2 items-center">
                      <View className="p-2 rounded-full bg-rose-500/10">
                        <Ionicons
                          name="flag-outline"
                          size={18}
                          color="#e11d48"
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-xs text-muted-foreground">
                          Arrivée
                        </Text>
                        <Text
                          className="mt-0.5 text-sm font-semibold"
                          numberOfLines={1}
                        >
                          {arrival?.address ?? "Choisir une destination"}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color="#94a3b8"
                      />
                    </View>
                  </TouchableOpacity>
                  <View className="flex-row justify-between items-center p-3 mt-2 rounded-xl bg-primary/10">
                    <View className="flex-row gap-2 items-center">
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={18}
                        color="#6366f1"
                      />
                      <Text className="text-sm font-semibold">
                        Distance: {distanceKm} km
                      </Text>
                    </View>
                    <View className="flex-row gap-2 items-center">
                      <Ionicons name="time-outline" size={18} color="#6366f1" />
                      <Text className="text-sm font-semibold">
                        Durée: {durationMin} min
                      </Text>
                    </View>
                  </View>
                  {durationMin > 0 && (
                    <Text className="px-2 mt-1 text-xs text-muted-foreground">
                      La durée du trajet ne prend pas en compte l’état réel de
                      la circulation
                    </Text>
                  )}
                  <View className="flex-row gap-2 mt-2">
                    <Button
                      variant="outline"
                      className="flex-1 rounded-xl"
                      onPress={() => setStep(1)}
                    >
                      <Text>Retour</Text>
                    </Button>
                    <Button
                      className="flex-1 rounded-xl"
                      disabled={!canGoStep3}
                      onPress={() => setStep(3)}
                    >
                      <Text>Continuer</Text>
                    </Button>
                  </View>
                </CardContent>
              </Card>
            </Animated.View>
          )}

          {step === 3 && (
            <Animated.View entering={FadeInDown.duration(300)}>
              <Card>
                <CardHeader>
                  <CardTitle>Date et heure</CardTitle>
                </CardHeader>
                <CardContent className="gap-3">
                  <TouchableOpacity
                    className="flex-row justify-between items-center p-3 rounded-xl border border-gray"
                    onPress={() => openPicker("date")}
                  >
                    <View className="flex-row gap-2 items-center">
                      <View className="p-2 rounded-full bg-primary/10">
                        <Ionicons
                          name="calendar-outline"
                          size={18}
                          color="#6366f1"
                        />
                      </View>
                      <Text className="text-sm font-medium">
                        {tripDateValue
                          ? formatDate(tripDateValue)
                          : "Choisir la date"}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color="#94a3b8"
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    className="flex-row justify-between items-center p-3 rounded-xl border border-gray"
                    onPress={() => openPicker("time")}
                  >
                    <View className="flex-row gap-2 items-center">
                      <View className="p-2 rounded-full bg-primary/10">
                        <Ionicons
                          name="time-outline"
                          size={18}
                          color="#6366f1"
                        />
                      </View>
                      <Text className="text-sm font-medium">
                        {tripTimeValue
                          ? formatTime(tripTimeValue)
                          : "Choisir l'heure"}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color="#94a3b8"
                    />
                  </TouchableOpacity>
                  <View className="flex-row gap-2 mt-2">
                    <Button
                      variant="outline"
                      className="flex-1 rounded-xl"
                      onPress={() => setStep(2)}
                    >
                      <Text>Retour</Text>
                    </Button>
                    <Button
                      className="flex-1 rounded-xl"
                      disabled={!canGoStep4}
                      onPress={() => setStep(4)}
                    >
                      <Text>Continuer</Text>
                    </Button>
                  </View>
                </CardContent>
              </Card>
            </Animated.View>
          )}

          {step === 4 && (
            <Animated.View entering={FadeInDown.duration(300)}>
              <Card>
                <CardHeader>
                  <CardTitle>Nombre de places</CardTitle>
                </CardHeader>
                <CardContent className="gap-3">
                  <View className="flex-row gap-2 items-center mb-2">
                    <View className="p-2 rounded-full bg-primary/10">
                      <Ionicons
                        name="people-outline"
                        size={18}
                        color="#6366f1"
                      />
                    </View>
                    <Text className="text-xs text-muted-foreground">
                      Places disponibles pour ce trajet (max {maxSeats})
                    </Text>
                  </View>
                  <View className="flex-row gap-4 justify-center items-center py-4">
                    <TouchableOpacity
                      onPress={() => setSeats((s) => Math.max(1, s - 1))}
                      className="justify-center items-center rounded-full border-2 size-12 border-primary bg-primary/10"
                    >
                      <Ionicons name="remove" size={24} color="#6366f1" />
                    </TouchableOpacity>
                    <View className="min-w-[60px] items-center">
                      <Text className="text-2xl font-bold text-foreground">
                        {seatsNum}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setSeats((s) => Math.min(maxSeats, s + 1))}
                      className="justify-center items-center rounded-full border-2 size-12 border-primary bg-primary/10"
                    >
                      <Ionicons name="add" size={24} color="#6366f1" />
                    </TouchableOpacity>
                  </View>
                  <View className="relative p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10">
                    <View className="flex-row gap-2 items-center">
                      <Ionicons name="cash-outline" size={18} color="#059669" />
                      <Text className="text-xs text-emerald-700">
                        Prix estimé
                      </Text>
                    </View>
                    <Text className="mt-1 text-lg font-bold text-emerald-700">
                      {formatPriceDisplay(
                        tripPriceForVehicle(
                          Number(distanceKm),
                          1,
                          selectedVehicle?.type ?? "CAR",
                        ),
                      )}
                    </Text>
                  </View>

                  {/* Si c'est voiture */}
                  {durationMin > 0 && selectedVehicle?.type === "CAR" && (
                    <Text className="px-2 mt-1 text-xs text-muted-foreground">
                      C’est le prix d’une réservation pour un passager. Ce prix
                      peut être différent si la réservation contient plusieurs
                      passagers. Dans ce cas, le nouveau prix sera indiqué dans
                      la demande de réservation.
                    </Text>
                  )}
                  <View className="flex-row gap-2 mt-2">
                    <Button
                      variant="outline"
                      className="flex-1 rounded-xl"
                      onPress={() => setStep(3)}
                    >
                      <Text>Retour</Text>
                    </Button>
                    <Button
                      className="flex-1 rounded-xl"
                      disabled={!canGoStep5}
                      onPress={() => setStep(5)}
                    >
                      <Text>Continuer</Text>
                    </Button>
                  </View>
                </CardContent>
              </Card>
            </Animated.View>
          )}
        </ScrollView>
      )}

      {step === 5 && (
        <>
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-5 pt-5 pb-4"
          >
            <Animated.View entering={FadeInDown.duration(300)}>
              <Card>
                <CardHeader>
                  <CardTitle>Récapitulatif</CardTitle>
                </CardHeader>
                <CardContent className="gap-4">
                  <View className="gap-3">
                    <View className="flex-row gap-2 justify-between">
                      <Text className="text-xs text-muted-foreground">
                        Véhicule
                      </Text>
                      <Text
                        className="flex-1 text-sm font-semibold text-right"
                        numberOfLines={2}
                      >
                        {selectedVehicle?.name ?? "—"}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-xs text-muted-foreground">
                        Départ
                      </Text>
                      <Text
                        className="mt-0.5 text-sm font-medium"
                        numberOfLines={3}
                      >
                        {departure?.address ?? "—"}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-xs text-muted-foreground">
                        Arrivée
                      </Text>
                      <Text
                        className="mt-0.5 text-sm font-medium"
                        numberOfLines={3}
                      >
                        {arrival?.address ?? "—"}
                      </Text>
                    </View>
                    <View className="flex-row justify-between">
                      <Text className="text-xs text-muted-foreground">
                        Date
                      </Text>
                      <Text className="text-sm font-medium">
                        {tripDateValue ? formatDate(tripDateValue) : "—"}
                      </Text>
                    </View>
                    <View className="flex-row justify-between">
                      <Text className="text-xs text-muted-foreground">
                        Heure
                      </Text>
                      <Text className="text-sm font-medium">
                        {tripTimeValue ? formatTime(tripTimeValue) : "—"}
                      </Text>
                    </View>
                    <View className="flex-row justify-between">
                      <Text className="text-xs text-muted-foreground">
                        Places
                      </Text>
                      <Text className="text-sm font-medium">{seatsNum}</Text>
                    </View>
                    <View className="flex-row flex-wrap gap-y-1 justify-between">
                      <View className="flex-row gap-1.5 items-center">
                        <Ionicons
                          name="swap-horizontal-outline"
                          size={16}
                          color="#64748b"
                        />
                        <Text className="text-sm font-medium">
                          {distanceKm} km
                        </Text>
                      </View>
                      <View className="flex-row gap-1.5 items-center">
                        <Ionicons
                          name="time-outline"
                          size={16}
                          color="#64748b"
                        />
                        <Text className="text-sm font-medium">
                          {durationMin} min
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View className="h-px bg-border" />

                  <View className="gap-2">
                    <View className="flex-row justify-between items-center">
                      <Text className="text-sm font-semibold">Prix total</Text>
                      <Text className="text-base font-bold text-foreground">
                        {formatPriceDisplay(priceSplit.total)}
                      </Text>
                    </View>
                    <View className="flex-row justify-between items-center">
                      <Text className="text-sm text-muted-foreground">
                        Commission Ilicoo *
                      </Text>
                      <Text className="text-sm font-semibold text-foreground">
                        {formatPriceDisplay(priceSplit.ilicoPart)}
                      </Text>
                    </View>
                    <View className="flex-row justify-between items-center">
                      <Text className="text-sm text-muted-foreground">
                        Votre part (conducteur)
                      </Text>
                      <Text className="text-sm font-semibold text-emerald-700">
                        {formatPriceDisplay(priceSplit.driverPart)}
                      </Text>
                    </View>
                    <Text className="text-[11px] text-muted-foreground">
                      * Indicatif pour la réservation d’une place. La commission
                      finale s’applique au prix total encaissé en fin de trajet.
                    </Text>
                  </View>
                </CardContent>
              </Card>
            </Animated.View>
          </ScrollView>

          <View className="px-5 pt-3 border-t border-gray-200 pb-safe-offset-3 bg-background">
            <View className="flex-row gap-2">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                onPress={() => setStep(4)}
                disabled={isPublishing}
              >
                <Text>Retour</Text>
              </Button>
              <Button
                className="flex-1 rounded-xl"
                disabled={!canSubmit || isPublishing}
                onPress={() => void handlePublish()}
              >
                <Text>{isPublishing ? "Publication..." : "Publier"}</Text>
              </Button>
            </View>
          </View>
        </>
      )}

      <Modal
        transparent
        visible={vehiclePickerOpen}
        animationType="slide"
        onRequestClose={() => setVehiclePickerOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="bg-white rounded-t-3xl max-h-[70%] pb-safe">
            <View className="flex-row justify-between items-center p-4 border-b border-gray-200">
              <Text className="text-lg font-bold text-foreground">
                Choisir un véhicule
              </Text>
              <TouchableOpacity
                onPress={() => setVehiclePickerOpen(false)}
                className="p-2"
              >
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView
              className="p-4"
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              {vehicles.length === 0 ? (
                <Text className="py-6 text-center text-muted-foreground">
                  Aucun véhicule. Ajoutez-en un.
                </Text>
              ) : (
                vehicles.map((v: VehicleApi) => (
                  <TouchableOpacity
                    key={v.id}
                    onPress={() => {
                      setSelectedVehicleId(v.id);
                      setVehiclePickerOpen(false);
                    }}
                    className={cn(
                      "p-4 rounded-xl border mb-3",
                      selectedVehicleId === v.id
                        ? "border-primary bg-primary/10"
                        : "border-gray",
                    )}
                  >
                    <View className="flex-row items-center">
                      {v.photo ? (
                        <View className="p-2 rounded-full bg-primary/10">
                          <Ionicons
                            name={
                              v.type === "MOTORCYCLE"
                                ? "bicycle-outline"
                                : "car-sport-outline"
                            }
                            size={24}
                            color="#6366f1"
                          />
                        </View>
                      ) : (
                        /*    <Image
                          source={{ uri: v.photo }}
                          className="overflow-hidden rounded-xl"
                          style={{ width: 48, height: 48 }}
                          contentFit="cover"
                        /> */
                        <View className="p-2 rounded-full bg-primary/10">
                          <Ionicons
                            name={
                              v.type === "MOTORCYCLE"
                                ? "bicycle-outline"
                                : "car-sport-outline"
                            }
                            size={24}
                            color="#6366f1"
                          />
                        </View>
                      )}
                      <View className="flex-1 ml-3">
                        <Text className="font-semibold">{v.name}</Text>
                        <Text className="text-xs text-muted-foreground">
                          {v.maximumPassenger} place(s)
                        </Text>
                      </View>
                      {selectedVehicleId === v.id && (
                        <Ionicons
                          name="checkmark-circle"
                          size={24}
                          color="#6366f1"
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                ))
              )}
              <Button
                className="mt-2 rounded-xl"
                variant="outline"
                onPress={() => {
                  setVehicleIdsBeforeAdd(
                    vehicles.map((vehicle: VehicleApi) => vehicle.id),
                  );
                  setVehiclePickerOpen(false);
                  router.push("/(stack)/manage-vehicle" as any);
                }}
              >
                <Text>+ Ajouter un véhicule</Text>
              </Button>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        visible={Platform.OS === "ios" && pickerMode !== null}
        animationType="fade"
      >
        <View className="flex-1 justify-center items-center px-6 bg-black/40">
          <View className="p-4 w-full max-w-md bg-white rounded-2xl">
            <Text className="mb-2 text-base font-semibold text-center">
              {pickerMode === "date" ? "Choisir la date" : "Choisir l'heure"}
            </Text>
            <DateTimePicker
              mode={pickerMode ?? "date"}
              value={pickerTempValue}
              onChange={onPickerChange}
              is24Hour
              display={Platform.OS === "ios" ? "spinner" : "default"}
              minimumDate={pickerMode === "date" ? new Date() : undefined}
            />
            <View className="flex-row gap-2 mt-3">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                onPress={() => setPickerMode(null)}
              >
                <Text>Annuler</Text>
              </Button>
              <Button
                className="flex-1 rounded-xl"
                onPress={() => {
                  if (pickerMode) {
                    const isApplied = applyPickerValue(
                      pickerTempValue,
                      pickerMode,
                    );
                    if (isApplied) {
                      setPickerMode(null);
                    }
                  }
                }}
              >
                <Text>Valider</Text>
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default ShareRouteScreen;
