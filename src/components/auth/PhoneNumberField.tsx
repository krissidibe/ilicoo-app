import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Text } from "@/src/components/ui/text";
import { PHONE_COUNTRY } from "@/src/data/phoneCountry";
import { cn } from "@/src/lib/utils";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { View } from "react-native";

type PhoneNumberFieldProps = {
  label?: string;
  value: string;
  onChangeText: (digits: string) => void;
  error?: string;
  onSubmitEditing?: () => void;
};

/**
 * Numéro de téléphone avec indicatif verrouillé sur le Mali (+223) :
 * seul le numéro local à 8 chiffres est saisi.
 */
export function PhoneNumberField({
  label = "Numéro de téléphone",
  value,
  onChangeText,
  error,
  onSubmitEditing,
}: PhoneNumberFieldProps) {
  return (
    <View className="gap-2 items-start">
      <Label className="text-base">{label}</Label>
      <View className="flex-row gap-2 w-full">
        <View
          className="flex-row gap-1.5 items-center px-3 h-12 rounded-md border border-input bg-muted/50"
          accessibilityLabel={`Indicatif ${PHONE_COUNTRY.name} ${PHONE_COUNTRY.dial}, non modifiable`}
        >
          <Text className="text-base">{PHONE_COUNTRY.flag}</Text>
          <Text className="text-base font-semibold text-foreground">
            {PHONE_COUNTRY.dial}
          </Text>
          <Ionicons name="lock-closed" size={12} color="#94a3b8" />
        </View>
        <Input
          value={value}
          onChangeText={(text) =>
            onChangeText(text.replace(/\D/g, "").slice(0, PHONE_COUNTRY.digits))
          }
          placeholder="70 00 00 00"
          keyboardType="number-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          maxLength={PHONE_COUNTRY.digits}
          onSubmitEditing={onSubmitEditing}
          className={cn(
            "flex-1 h-12 focus:border-primary",
            error && "border-red-500",
          )}
        />
      </View>
      {error ? <Text className="text-xs text-red-500">{error}</Text> : null}
    </View>
  );
}
