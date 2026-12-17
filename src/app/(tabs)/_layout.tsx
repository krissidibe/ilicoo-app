import { DriverActiveTripPill } from "@/src/components/driver/DriverActiveTripPill";
import { DriverEndTripConfirmModal } from "@/src/components/driver/DriverEndTripConfirmModal";
import { DriverTripGateOverlay } from "@/src/components/driver/DriverTripGateOverlay";
import { PassengerEndTripConfirmModal } from "@/src/components/passenger/PassengerEndTripConfirmModal";
import { useTabBarHeight } from "@/src/hooks/useTabBarHeight";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

const TabsLayout = () => {
  const { height: tabBarHeight, bottomInset } = useTabBarHeight();
  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: "#0c3a6b",
          tabBarInactiveTintColor: "#64748BA2",
          freezeOnBlur: false,
          // Libellés d'onglets : taille fixe, sinon « Publier un trajet » est
          // coupé quand la police système du téléphone est agrandie.
          tabBarAllowFontScaling: false,
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarStyle: {
            // Hauteur = contenu + zone système : sur Android la barre de
            // navigation (3 boutons / gestes) ne recouvre plus les libellés.
            height: tabBarHeight,
            paddingBottom: bottomInset,
            backgroundColor: "#FFFFFF",
            paddingTop: 5,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Accueil",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="view-dashboard"
                color={color as string}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="new-route"
          options={{
            title: "Publier un trajet",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="car" color={color as string} size={size} />
            ),
          }}
        />

        <Tabs.Screen
          name="setting"
          options={{
            title: "Compte",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="account"
                color={color as string}
                size={size}
              />
            ),
          }}
        />
      </Tabs>
      <DriverActiveTripPill />
      <DriverTripGateOverlay />
      <DriverEndTripConfirmModal />
      <PassengerEndTripConfirmModal />
    </>
  );
};

export default TabsLayout;
