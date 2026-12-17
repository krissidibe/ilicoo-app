import { Text } from "@/src/components/ui/text";
import type { LegalDocument } from "@/src/data/legalContent";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Modal, ScrollView, TouchableOpacity, View } from "react-native";

type LegalDocumentModalProps = {
  document: LegalDocument | null;
  onClose: () => void;
};

/**
 * Lecture des CGU / de la politique de confidentialité pendant l'inscription
 * (les écrans du groupe (stack) ne sont accessibles qu'une fois connecté).
 */
export function LegalDocumentModal({
  document,
  onClose,
}: LegalDocumentModalProps) {
  return (
    <Modal
      visible={document !== null}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View className="flex-1 bg-background">
        <View className="px-5 pb-4 bg-primary pt-safe">
          <View className="flex-row justify-between items-center pt-3">
            <View className="w-6" />
            <Text className="text-lg font-bold text-white">
              {document?.title}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              hitSlop={10}
            >
              <Ionicons name="close" size={24} color="white" />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-5 pb-safe-offset-8"
          showsVerticalScrollIndicator={false}
        >
          <Text className="mb-4 text-base text-muted-foreground">
            {document?.intro}
          </Text>
          {document?.sections.map((section) => (
            <View key={section.title} className="mb-6">
              <Text className="mb-2 font-semibold text-foreground">
                {section.title}
              </Text>
              <Text className="text-sm leading-6 text-muted-foreground">
                {section.content}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}
