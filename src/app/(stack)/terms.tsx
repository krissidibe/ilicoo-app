import HeaderApp from "@/src/components/Header/HeaderApp";
import { Text } from "@/src/components/ui/text";
import { TERMS_DOCUMENT } from "@/src/data/legalContent";
import React from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

const SECTIONS = TERMS_DOCUMENT.sections;

const TermsScreen = () => {
  return (
    <View className="flex-1 bg-background">
      <HeaderApp title="Conditions d'utilisation" showBack />
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pb-12 pt-5"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text className="mb-4 text-base text-muted-foreground">
            Règles et informations légales régissant l'utilisation d'Ilicoo.
          </Text>
        </Animated.View>

        {SECTIONS.map((section, i) => (
          <Animated.View
            key={i}
            entering={FadeInDown.delay(50 * (i + 1)).duration(350)}
            className="mb-6"
          >
            <Text className="mb-2 font-semibold text-foreground">
              {section.title}
            </Text>
            <Text className="text-sm text-muted-foreground leading-6">
              {section.content}
            </Text>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
};

export default TermsScreen;
