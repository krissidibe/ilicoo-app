import HeaderApp from "@/src/components/Header/HeaderApp";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Text } from "@/src/components/ui/text";
import { useBlockHardwareBack } from "@/src/hooks/useBlockHardwareBack";
import { useKeyboardAwareScroll } from "@/src/hooks/useKeyboardAwareScroll";
import { queryKeys } from "@/src/services/queryKeys";
import { markTripAsRated } from "@/src/services/rating.service";
import { createReport } from "@/src/services/report.service";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";

const DEFAULT_REASONS = [
  {
    id: "behavior",
    label: "Comportement inapproprié",
    icon: "alert-circle-outline",
  },
  { id: "unsafe", label: "Conduite dangereuse", icon: "car-emergency" },
  { id: "route", label: "Trajet non respecté", icon: "map-marker-off-outline" },
  { id: "price", label: "Problème de prix", icon: "cash-remove" },
  { id: "no-show", label: "Non présentation", icon: "account-off-outline" },
  { id: "other", label: "Autre", icon: "dots-horizontal-circle-outline" },
];

const NON_EFFECTUE_REASONS = [
  {
    id: "prevented",
    label: "J'ai eu un empêchement",
    icon: "account-cancel-outline",
  },
  { id: "driver-no-show", label: "Chauffeur absent", icon: "car-off" },
  {
    id: "driver-unreachable",
    label: "Chauffeur injoignable par téléphone",
    icon: "phone-off-outline",
  },
  { id: "other", label: "Autre", icon: "dots-horizontal-circle-outline" },
];

const ReportScreen = () => {
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    routeId: string;
    driverId: string;
    driverName: string;
    from: string;
    to: string;
    mode?: "default" | "non-effectue";
  }>();
  const isNonEffectueMode = params.mode === "non-effectue";
  // « Non effectué » : le signalement est obligatoire, on ne peut pas quitter
  // l'écran sans l'envoyer (retour Android + geste retour iOS désactivés).
  useBlockHardwareBack(isNonEffectueMode);
  const { scrollRef, onInputFocus, onInputBlur } = useKeyboardAwareScroll();

  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const reasons = isNonEffectueMode ? NON_EFFECTUE_REASONS : DEFAULT_REASONS;

  const reportMutation = useMutation({
    mutationFn: createReport,
    onSuccess: async () => {
      if (params.routeId) {
        await markTripAsRated(String(params.routeId));
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routePassengers.all,
      });
      Alert.alert(
        "Signalement envoyé",
        "Votre signalement a bien été pris en compte. Nous l'examinerons dans les plus brefs délais.",
        [{ text: "OK", onPress: () => router.back() }],
      );
    },
    onError: (e) => {
      Alert.alert(
        "Erreur",
        e instanceof Error ? e.message : "Impossible d'envoyer le signalement",
      );
    },
  });

  const isOtherReason = selectedReason === "other";
  const descriptionRequired = isOtherReason;
  const descriptionValid =
    !descriptionRequired || description.trim().length > 0;

  const handleSubmit = () => {
    if (!selectedReason || !params.routeId || !params.driverId) return;
    if (isOtherReason && !description.trim()) {
      Alert.alert(
        "Description requise",
        "Pour « Autre », la description du problème est obligatoire.",
      );
      return;
    }
    reportMutation.mutate({
      routeId: params.routeId,
      driverId: params.driverId,
      reason: selectedReason,
      description: description.trim() || undefined,
      tripNotCompleted: isNonEffectueMode,
    });
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ gestureEnabled: !isNonEffectueMode }} />
      <HeaderApp title="Signaler un problème" />
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerClassName="px-5 pt-4 pb-safe-offset-28"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View className="p-4 mb-5 bg-gray-50 rounded-2xl border border-gray-200">
            <Text className="mb-2 text-xs font-semibold tracking-wide uppercase text-muted-foreground">
              Trajet concerné
            </Text>
            <View className="flex-row items-center mb-1">
              <MaterialCommunityIcons
                name="map-marker-outline"
                size={14}
                color="#2563eb"
              />
              <Text className="ml-1.5 text-sm text-foreground">
                {params.from ?? "—"}
              </Text>
            </View>
            <View className="flex-row items-center mb-2">
              <MaterialCommunityIcons
                name="map-marker-outline"
                size={14}
                color="#e11d48"
              />
              <Text className="ml-1.5 text-sm text-foreground">
                {params.to ?? "—"}
              </Text>
            </View>
            <View className="flex-row items-center">
              <MaterialCommunityIcons
                name="account-outline"
                size={14}
                color="#6366f1"
              />
              <Text className="ml-1.5 text-sm font-semibold text-foreground">
                Chauffeur: {params.driverName ?? "—"}
              </Text>
            </View>
          </View>

          <Text className="mb-3 text-sm font-semibold text-foreground">
            Quel est le problème ?
          </Text>
          <View className="gap-2 mb-5">
            {reasons.map((reason) => (
              <TouchableOpacity
                key={reason.id}
                onPress={() => setSelectedReason(reason.id)}
                className={`flex-row items-center p-4 rounded-xl border ${
                  selectedReason === reason.id
                    ? "border-primary bg-primary/5"
                    : "border-gray-200 bg-white"
                }`}
              >
                <MaterialCommunityIcons
                  name={reason.icon as any}
                  size={20}
                  color={selectedReason === reason.id ? "#6366f1" : "#9ca3af"}
                />
                <Text
                  className={`ml-3 text-sm font-medium ${
                    selectedReason === reason.id
                      ? "text-primary"
                      : "text-foreground"
                  }`}
                >
                  {reason.label}
                </Text>
                {selectedReason === reason.id && (
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={18}
                    color="#6366f1"
                    style={{ marginLeft: "auto" }}
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>

          <Text className="mb-2 text-sm font-semibold text-foreground">
            Description{" "}
            {descriptionRequired ? (
              <Text className="text-destructive">(obligatoire)</Text>
            ) : (
              <Text className="font-normal text-muted-foreground">
                (optionnel)
              </Text>
            )}
          </Text>
          {descriptionRequired ? (
            <Text className="mb-2 text-xs text-muted-foreground">
              Décrivez précisément la situation pour « Autre ».
            </Text>
          ) : null}
          <Input
            value={description}
            onChangeText={setDescription}
            onFocus={onInputFocus}
            onBlur={onInputBlur}
            placeholder={
              descriptionRequired
                ? "Expliquez le problème en détail…"
                : "Décrivez le problème en détail…"
            }
            multiline
            numberOfLines={4}
            className={`min-h-[100px] text-start ${
              descriptionRequired && !description.trim()
                ? "border-amber-400"
                : ""
            }`}
            style={{ textAlignVertical: "top" }}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <View className="absolute right-0 bottom-0 left-0 px-5 pt-3 pb-safe-offset-5 bg-white border-t border-gray-200">
        <Button
          className="rounded-xl"
          onPress={handleSubmit}
          disabled={
            !selectedReason ||
            reportMutation.isPending ||
            (descriptionRequired && !descriptionValid)
          }
        >
          <Text className="font-semibold text-primary-foreground">
            {reportMutation.isPending
              ? "Envoi en cours..."
              : "Envoyer le signalement"}
          </Text>
        </Button>
      </View>
    </View>
  );
};

export default ReportScreen;
