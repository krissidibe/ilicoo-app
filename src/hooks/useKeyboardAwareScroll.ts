import { useCallback, useEffect, useRef } from "react";
import type React from "react";
import { Keyboard, type ScrollView } from "react-native";

/**
 * Pour un écran dont le champ de saisie est en bas d'un ScrollView (lui-même
 * dans un KeyboardAvoidingView) : fait défiler jusqu'au champ quand il prend le
 * focus et quand le clavier apparaît, pour qu'il ne soit jamais masqué.
 */
export function useKeyboardAwareScroll() {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const inputFocusedRef = useRef(false);

  const scrollToInput = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  const onInputFocus = useCallback(() => {
    inputFocusedRef.current = true;
    setTimeout(scrollToInput, 250);
  }, [scrollToInput]);

  const onInputBlur = useCallback(() => {
    inputFocusedRef.current = false;
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      if (inputFocusedRef.current) {
        scrollToInput();
      }
    });
    return () => shown.remove();
  }, [scrollToInput]);

  return { scrollRef, onInputFocus, onInputBlur };
}
