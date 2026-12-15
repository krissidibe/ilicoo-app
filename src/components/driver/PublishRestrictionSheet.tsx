import { Button } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import type { PublishRestriction } from "@/src/lib/publishRequirements";
import type { VehicleTypeApi } from "@/src/types/api";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { View } from "react-native";

type Props = {
  restriction: PublishRestriction;
  vehicleType: VehicleTypeApi;
  /** Bouton principal (ajouter le permis / compléter les documents). */
  onAction?: () => void;
  onClose: () => void;
};

/** Contenu du sheet affiché quand la publication est bloquée après le choix du véhicule. */
export const PublishRestrictionSheet = ({
  restriction,
  vehicleType,
  onAction,
  onClose,
}: Props) => {
  const isWaiting = !restriction.actionLabel;
  return (
    <View className="px-5 pt-2 pb-6">
      <View className="items-center">
        <View
          className={
            isWaiting
              ? "justify-center items-center rounded-full size-16 bg-amber-500/15"
              : "justify-center items-center rounded-full size-16 bg-red-500/10"
          }
        >
          {isWaiting ? (
            <Ionicons name="time-outline" size={30} color="#d97706" />
          ) : (
            <MaterialCommunityIcons
              name={
                restriction.code === "PERMIT_MISSING"
                  ? "card-account-details-outline"
                  : "shield-account-outline"
              }
              size={30}
              color="#dc2626"
            />
          )}
        </View>
        <Text className="mt-4 text-lg font-bold text-center text-foreground">
          {restriction.title}
        </Text>
        <View className="flex-row items-center px-3 py-1 mt-2 rounded-full bg-primary/10">
          <MaterialCommunityIcons
            name={vehicleType === "MOTORCYCLE" ? "motorbike" : "car-side"}
            size={14}
            color="#0c3a6b"
          />
          <Text className="ml-1.5 text-xs font-semibold text-primary">
            {vehicleType === "MOTORCYCLE" ? "Trajet à moto" : "Trajet en voiture"}
          </Text>
        </View>
        <Text className="mt-3 text-sm leading-5 text-center text-muted-foreground">
          {restriction.message}
        </Text>
      </View>

      <View className="gap-2 mt-6">
        {restriction.actionLabel && onAction ? (
          <Button className="rounded-xl" onPress={onAction}>
            <Text>{restriction.actionLabel}</Text>
          </Button>
        ) : null}
        <Button variant="outline" className="rounded-xl" onPress={onClose}>
          <Text>{isWaiting ? "J'ai compris" : "Plus tard"}</Text>
        </Button>
      </View>
    </View>
  );
};
