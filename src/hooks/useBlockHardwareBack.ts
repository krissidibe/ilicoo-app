import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

/**
 * Bloque le bouton retour Android tant que l'écran est affiché et que `blocked`
 * est vrai (étape obligatoire). Le geste retour iOS se désactive séparément avec
 * `<Stack.Screen options={{ gestureEnabled: false }} />`.
 */
export function useBlockHardwareBack(blocked: boolean): void {
  useFocusEffect(
    useCallback(() => {
      if (!blocked) return undefined;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => sub.remove();
    }, [blocked]),
  );
}
