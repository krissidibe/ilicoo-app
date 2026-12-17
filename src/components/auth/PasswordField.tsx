import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Text } from "@/src/components/ui/text";
import { cn } from "@/src/lib/utils";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { TouchableOpacity, View, type TextInputProps } from "react-native";

type PasswordFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string;
  autoComplete?: TextInputProps["autoComplete"];
  onSubmitEditing?: () => void;
};

export function PasswordField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  autoComplete = "password",
  onSubmitEditing,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <View className="gap-2 items-start">
      <Label className="text-base">{label}</Label>
      <View className="relative w-full">
        <Input
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder ?? label}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          onSubmitEditing={onSubmitEditing}
          className={cn(
            "pr-12 w-full h-12 focus:border-primary",
            error && "border-red-500",
          )}
        />
        <TouchableOpacity
          className="absolute top-0 right-3 bottom-0 justify-center"
          onPress={() => setVisible((current) => !current)}
          accessibilityRole="button"
          accessibilityLabel={
            visible ? "Masquer le mot de passe" : "Afficher le mot de passe"
          }
          hitSlop={8}
        >
          <Ionicons
            name={visible ? "eye-off-outline" : "eye-outline"}
            size={20}
            color="#64748b"
          />
        </TouchableOpacity>
      </View>
      {error ? <Text className="text-xs text-red-500">{error}</Text> : null}
    </View>
  );
}
