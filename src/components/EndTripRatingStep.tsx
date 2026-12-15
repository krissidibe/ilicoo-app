import { useEndTripPopupInputFocus } from "@/src/components/EndTripPopupShell";
import StarRating from "@/src/components/StarRating";
import { VerifiedBadge } from "@/src/components/VerifiedBadge";
import React, { useState } from "react";
import { BaseText as Text } from "@/src/components/ui/text";
import {
  ActivityIndicator,
  Alert,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

/** Étape note / commentaire : état local remis à zéro à chaque personne notée (via `key`). */
export const EndTripRatingStep = ({
  personName,
  isVerified,
  isSending,
  onSend,
  onSkip,
}: {
  personName: string;
  isVerified: boolean;
  isSending: boolean;
  onSend: (stars: number, comment: string) => void;
  onSkip: () => void;
}) => {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const onInputFocus = useEndTripPopupInputFocus();

  return (
    <>
      <View className="flex-row flex-wrap gap-1 justify-center items-center px-1 mb-4">
        <Text className="text-sm text-center text-muted-foreground">
          Comment était votre trajet avec
        </Text>
        <Text className="text-sm font-semibold text-foreground">
          {personName}
        </Text>
        {isVerified ? <VerifiedBadge size={16} /> : null}
        <Text className="text-sm text-muted-foreground">?</Text>
      </View>
      <StarRating
        rating={stars}
        size={32}
        editable={!isSending}
        onChange={setStars}
      />
      <TextInput
        value={comment}
        onChangeText={setComment}
        onFocus={onInputFocus}
        placeholder="Ajouter un commentaire (optionnel)"
        multiline
        numberOfLines={3}
        className="mt-4 w-full min-h-[72px] rounded-xl border border-gray-200 px-3 py-2 text-sm text-foreground"
        style={{ textAlignVertical: "top" }}
      />
      <TouchableOpacity
        onPress={() => {
          if (stars < 1) {
            Alert.alert(
              "Note requise",
              "Veuillez sélectionner au moins une étoile.",
            );
            return;
          }
          onSend(stars, comment.trim());
        }}
        disabled={isSending}
        className="items-center px-4 py-2.5 mt-4 w-full bg-emerald-600 rounded-xl"
      >
        {isSending ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <Text className="text-sm font-semibold text-white">
            Envoyer la note
          </Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity onPress={onSkip} disabled={isSending} className="mt-3">
        <Text className="text-xs underline text-muted-foreground">Passer</Text>
      </TouchableOpacity>
    </>
  );
};
