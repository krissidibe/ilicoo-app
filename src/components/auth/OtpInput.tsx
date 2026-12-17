import { Text } from "@/src/components/ui/text";
import { cn } from "@/src/lib/utils";
import React, { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  /** Nombre de chiffres attendus (donné par le serveur). */
  length: number;
  hasError?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
};

/** Saisie du code OTP : une case par chiffre, alimentée par un champ invisible. */
export function OtpInput({
  value,
  onChange,
  length,
  hasError = false,
  disabled = false,
  autoFocus = true,
}: OtpInputProps) {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessibilityLabel="Code de vérification"
    >
      <View className="flex-row gap-2 justify-center">
        {Array.from({ length }).map((_, index) => {
          const digit = value[index] ?? "";
          const isActive =
            focused && index === Math.min(value.length, length - 1);
          return (
            <View
              key={index}
              className={cn(
                "flex-1 max-w-14 h-14 justify-center items-center rounded-xl border bg-background",
                digit ? "border-primary/60" : "border-input",
                isActive && "border-primary border-2",
                hasError && "border-red-500",
              )}
            >
              <Text className="text-2xl font-bold text-foreground">
                {digit}
              </Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) =>
          onChange(text.replace(/\D/g, "").slice(0, length))
        }
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus={autoFocus}
        editable={!disabled}
        caretHidden
        style={{ position: "absolute", opacity: 0, height: 1, width: 1 }}
      />
    </Pressable>
  );
}
