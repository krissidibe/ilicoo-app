import { Stack } from "expo-router";
import React from "react";

/**
 * Écrans de signalement : le swipe retour est désactivé quand le signalement est
 * obligatoire (voir `gestureEnabled` posé par les écrans eux-mêmes).
 * active-trip n'est plus bloquant : on peut quitter la carte pendant le trajet.
 */
export default function StackGroupLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="active-trip"
        options={{
          animation: "slide_from_right",
        }}
      />
    </Stack>
  );
}
