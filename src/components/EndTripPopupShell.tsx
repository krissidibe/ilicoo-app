import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";

type EndTripPopupShellProps = {
  visible: boolean;
  children: React.ReactNode;
};

const InputFocusContext = createContext<() => void>(() => {});

/**
 * À brancher sur le `onFocus` des champs de saisie placés dans la pop-up :
 * fait défiler le contenu pour que le champ reste au-dessus du clavier.
 */
export const useEndTripPopupInputFocus = (): (() => void) =>
  useContext(InputFocusContext);

/**
 * Coque des pop-ups bloquantes de fin de trajet (conducteur et passager).
 * - Non fermable (pas de tap extérieur, retour Android ignoré).
 * - Clavier : la zone visible se réduit et le contenu défile jusqu'au champ
 *   de saisie, qui n'est donc jamais masqué par le clavier.
 */
export function EndTripPopupShell({
  visible,
  children,
}: EndTripPopupShellProps) {
  const { width: windowWidth } = useWindowDimensions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const inputFocusedRef = useRef(false);

  const scrollToInput = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  const onInputFocus = useCallback(() => {
    inputFocusedRef.current = true;
    // Le clavier n'est pas encore ouvert : on défile aussi à son apparition.
    setTimeout(scrollToInput, 250);
  }, [scrollToInput]);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      if (inputFocusedRef.current) {
        scrollToInput();
      }
    });
    const hidden = Keyboard.addListener("keyboardDidHide", () => {
      inputFocusedRef.current = false;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [scrollToInput]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <KeyboardAvoidingView behavior="padding" className="flex-1 bg-black/50">
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 20,
            paddingVertical: 24,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <View
            className="items-center self-center p-5 bg-white rounded-3xl"
            style={{ width: Math.min(windowWidth - 40, 400) }}
          >
            <InputFocusContext.Provider value={onInputFocus}>
              {children}
            </InputFocusContext.Provider>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
