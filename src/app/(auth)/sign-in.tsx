import { PasswordField } from "@/src/components/auth/PasswordField";
import { PhoneNumberField } from "@/src/components/auth/PhoneNumberField";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Text } from "@/src/components/ui/text";
import { isValidLocalPhone, PHONE_COUNTRY } from "@/src/data/phoneCountry";
import { authClient } from "@/src/lib/auth-client";
import {
  APPLE_UNAVAILABLE_MESSAGE,
  signInWithGoogle,
} from "@/src/lib/social-auth";
import { cn } from "@/src/lib/utils";
import { signInWithPhone } from "@/src/services/phoneAuth.service";
import { useAuthStore } from "@/src/store/auth.store";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

WebBrowser.maybeCompleteAuthSession();

type SignInMethod = "google" | "apple" | "phone";
/** Identifiant utilisé avec le mot de passe : numéro (par défaut) ou email. */
type Identifier = "phone" | "email";

const errorMessage = (error: unknown): string => {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("502") || message.includes("Bad Gateway")) {
    return "Serveur indisponible. Réessayez dans un instant.";
  }
  if (message.toLowerCase().includes("fetch") || message.length === 0) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion.";
  }
  return message;
};

const SignIn = () => {
  const params = useLocalSearchParams<{ method?: string }>();
  const method: SignInMethod =
    params.method === "google" || params.method === "apple"
      ? params.method
      : "phone";
  const isSocialMethod = method !== "phone";
  const methodTitle = method === "google" ? "Google" : "Apple";

  const [identifier, setIdentifier] = useState<Identifier>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const enterApp = (): void => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    useAuthStore.getState().triggerAuthRefresh();
    router.replace("/(tabs)" as any);
  };

  const ensureSession = async (): Promise<boolean> => {
    const session = await authClient.getSession();
    if (session.error || !session.data?.user) {
      setError(
        "Connexion refusée : session introuvable. Redémarrez l’app ou réessayez.",
      );
      return false;
    }
    return true;
  };

  const handlePasswordSignIn = async (): Promise<void> => {
    if (loading) {
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (identifier === "phone" && !isValidLocalPhone(phone)) {
      setError(`Le numéro doit contenir ${PHONE_COUNTRY.digits} chiffres.`);
      return;
    }
    if (identifier === "email" && normalizedEmail.length === 0) {
      setError("Veuillez entrer votre email.");
      return;
    }
    if (password.length === 0) {
      setError("Veuillez entrer votre mot de passe.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      if (identifier === "phone") {
        await signInWithPhone(phone, password);
      } else {
        const response = await authClient.signIn.email({
          email: normalizedEmail,
          password,
        });
        if (response?.error) {
          setError(response.error.message ?? "Email ou mot de passe incorrect");
          return;
        }
      }
      if (await ensureSession()) {
        enterApp();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSignIn = async (): Promise<void> => {
    if (method === "apple") {
      setError(APPLE_UNAVAILABLE_MESSAGE);
      return;
    }
    setError("");
    setLoading(true);
    try {
      await signInWithGoogle();
      enterApp();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const switchIdentifier = (): void => {
    setError("");
    setIdentifier((current) => (current === "phone" ? "email" : "phone"));
  };

  // Retour : on recule d'une étape (email → numéro) ; à la première étape
  // seulement on quitte l'écran.
  const isFirstStep = isSocialMethod || identifier === "phone";

  const goBack = useCallback((): void => {
    if (!isFirstStep) {
      setError("");
      setPassword("");
      setIdentifier("phone");
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(auth)" as any);
    }
  }, [isFirstStep]);

  useEffect(() => {
    if (isFirstStep) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [goBack, isFirstStep]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="grow px-5 pt-safe-offset-2 pb-safe-offset-8"
      >
        <TouchableOpacity
          className="flex-row gap-1 items-center self-start py-2 pr-3"
          onPress={goBack}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={24} color="black" />
          <Text className="text-base font-semibold">Retour</Text>
        </TouchableOpacity>

        <Animated.View entering={FadeInDown.duration(300)} className="mt-6">
          <Text variant="h2" className="font-bold">
            Se connecter
          </Text>
          <Text className="mt-3 text-base text-muted-foreground">
            {isSocialMethod
              ? `Continuez avec votre compte ${methodTitle}.`
              : identifier === "phone"
                ? "Entrez votre numéro et votre mot de passe pour continuer."
                : "Entrez votre email et votre mot de passe pour continuer."}
          </Text>
        </Animated.View>

        {!isSocialMethod && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-5 mt-8"
          >
            {identifier === "phone" ? (
              <PhoneNumberField value={phone} onChangeText={setPhone} />
            ) : (
              <View className="gap-2 items-start">
                <Label className="text-base">Email</Label>
                <Input
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  className="h-12 focus:border-primary"
                />
              </View>
            )}

            <PasswordField
              label="Mot de passe"
              value={password}
              onChangeText={setPassword}
              autoComplete="current-password"
              onSubmitEditing={() => void handlePasswordSignIn()}
            />

            {error.length > 0 && (
              <Text className="text-sm text-red-500" role="alert">
                {error}
              </Text>
            )}

            <Button
              size="lg"
              className="mt-2 w-full h-12"
              disabled={loading}
              onPress={() => void handlePasswordSignIn()}
            >
              {loading && <ActivityIndicator color="white" />}
              <Text className="text-base font-bold text-primary-foreground">
                Se connecter
              </Text>
            </Button>

            {/*   <TouchableOpacity
              className="self-center py-1"
              onPress={switchIdentifier}
              disabled={loading}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text className="text-sm font-semibold underline text-primary">
                {identifier === "phone"
                  ? "Se connecter avec un email"
                  : "Se connecter avec le numéro"}
              </Text>
            </TouchableOpacity> */}

            <View className="flex-row gap-1 justify-center mt-2">
              <Text className="text-sm text-muted-foreground">
                Pas encore de compte ?
              </Text>
              <Text
                className="text-sm font-semibold underline text-primary"
                onPress={() => router.replace("/sign-up")}
              >
                Créer un compte
              </Text>
            </View>
          </Animated.View>
        )}

        {isSocialMethod && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-4 p-4 mt-8 rounded-2xl border border-border"
          >
            <Text className="text-base font-semibold">
              Connexion via {methodTitle}
            </Text>
            <Text className="text-sm text-muted-foreground">
              Appuyez sur le bouton ci-dessous pour continuer
              l&apos;authentification.
            </Text>
            {error.length > 0 && (
              <Text className="text-sm text-red-500" role="alert">
                {error}
              </Text>
            )}
            <Button
              size="lg"
              onPress={() => void handleSocialSignIn()}
              disabled={loading}
              variant={method === "apple" ? "outline" : "default"}
              className={cn(
                "w-full h-12",
                method === "apple" && "bg-black border-black",
              )}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <Ionicons
                  name={method === "apple" ? "logo-apple" : "logo-google"}
                  size={18}
                  color="white"
                />
              )}
              <Text className="text-base font-bold text-primary-foreground">
                Continuer avec {methodTitle}
              </Text>
            </Button>
          </Animated.View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default SignIn;
