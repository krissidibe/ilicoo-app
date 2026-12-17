import { Text } from "@/src/components/ui/text";
import { useTabBarHeight } from "@/src/hooks/useTabBarHeight";
import { getMyRoutes } from "@/src/services/route.service";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import React from "react";
import { TouchableOpacity, View } from "react-native";

/**
 * Pastille « Trajet en cours » flottante, juste au-dessus de la barre d'onglets,
 * tant qu'un trajet conducteur est démarré : l'application n'est plus bloquée
 * sur la carte, la pastille permet d'y revenir à tout moment.
 * (En bas plutôt qu'en haut : les en-têtes des onglets n'ont pas tous la même
 * disposition, la pastille recouvrirait certains titres.)
 */
export function DriverActiveTripPill() {
  const { height: tabBarHeight } = useTabBarHeight();
  const { data: routesData } = useQuery({
    ...getMyRoutes(),
    refetchInterval: 5000,
  });

  const activeRoute = (routesData ?? []).find((r) => r.status === "ACCEPTED");
  if (!activeRoute) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        bottom: tabBarHeight + 12,
        left: 0,
        right: 0,
        alignItems: "center",
        zIndex: 100,
      }}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Voir le trajet en cours"
        onPress={() =>
          router.push({
            pathname: "/(stack)/active-trip",
            params: { routeId: activeRoute.id },
          } as any)
        }
        className="flex-row gap-1.5 items-center px-4 py-2.5 bg-blue-600 rounded-full shadow-md"
      >
        <Ionicons name="navigate" size={14} color="white" />
        <Text className="text-xs font-bold text-white">Trajet en cours</Text>
      </TouchableOpacity>
    </View>
  );
}
