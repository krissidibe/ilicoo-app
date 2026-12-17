import { LegalDocumentModal } from "@/src/components/auth/LegalDocumentModal";
import { OtpInput } from "@/src/components/auth/OtpInput";
import { PasswordField } from "@/src/components/auth/PasswordField";
import { PhoneNumberField } from "@/src/components/auth/PhoneNumberField";
import { Button } from "@/src/components/ui/button";
import { Checkbox } from "@/src/components/ui/checkbox";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Text } from "@/src/components/ui/text";
import {
  PRIVACY_DOCUMENT,
  TERMS_DOCUMENT,
  type LegalDocument,
} from "@/src/data/legalContent";
import {
  formatLocalPhone,
  isValidLocalPhone,
  PHONE_COUNTRY,
} from "@/src/data/phoneCountry";
import { authClient } from "@/src/lib/auth-client";
import {
  APPLE_UNAVAILABLE_MESSAGE,
  signInWithGoogle,
} from "@/src/lib/social-auth";
import { cn } from "@/src/lib/utils";
import {
  sendPhoneOtp,
  signUpWithPhone,
  verifyPhoneOtp,
} from "@/src/services/phoneAuth.service";
import { useAuthStore } from "@/src/store/auth.store";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useState } from "react";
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

const MIN_PASSWORD_LENGTH = 8;

type Step = "method" | "info" | "otp" | "password" | "legal";
type Gender = "male" | "female";

/** Étapes de l'inscription par numéro, dans l'ordre. */
const PHONE_STEPS: Exclude<Step, "method">[] = [
  "info",
  "otp",
  "password",
  "legal",
];

const STEP_COPY: Record<Step, { title: string; subtitle: string }> = {
  method: {
    title: "Créer un compte",
    subtitle: "Rejoignez notre communauté et commencez à partager vos trajets.",
  },
  info: {
    title: "Vos informations",
    subtitle: "Dites-nous qui vous êtes pour créer votre compte.",
  },
  otp: {
    title: "Vérification du numéro",
    subtitle: "",
  },
  password: {
    title: "Créez votre mot de passe",
    subtitle: "Il vous servira à vous connecter avec votre numéro.",
  },
  legal: {
    title: "Conditions et confidentialité",
    subtitle: "Dernière étape avant de commencer à voyager.",
  },
};

const GENDER_OPTIONS: { value: Gender; label: string; icon: "man" | "woman" }[] =
  [
    { value: "male", label: "Homme", icon: "man" },
    { value: "female", label: "Femme", icon: "woman" },
  ];

const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

const SignUp = () => {
  const [step, setStep] = useState<Step>("method");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  // Étape 1 — informations
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [infoErrors, setInfoErrors] = useState<{
    name?: string;
    phone?: string;
    gender?: string;
  }>({});

  // Étape 2 — OTP
  const [otp, setOtp] = useState("");
  const [codeLength, setCodeLength] = useState(4);
  const [resendIn, setResendIn] = useState(0);
  /** Numéro pour lequel un code est en cours de validité. */
  const [otpSentPhone, setOtpSentPhone] = useState<string | null>(null);
  /** Preuve de vérification renvoyée par le serveur, liée à `verifiedPhone`. */
  const [verificationToken, setVerificationToken] = useState<string | null>(
    null,
  );
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);

  // Étape 3 — mot de passe
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<{
    password?: string;
    confirm?: string;
  }>({});

  // Étape 4 — conditions
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(
    null,
  );

  const busy = loading || googleLoading;
  const stepIndex = PHONE_STEPS.indexOf(step as Exclude<Step, "method">);

  const goToStep = useCallback((next: Step) => {
    setError("");
    setStep(next);
  }, []);

  const goBack = useCallback(() => {
    if (step === "method") {
      router.back();
      return;
    }
    // Depuis le mot de passe on revient aux informations : le numéro est déjà
    // vérifié, repasser par l'OTP n'aurait pas de sens.
    const previous: Record<Exclude<Step, "method">, Step> = {
      info: "method",
      otp: "info",
      password: "info",
      legal: "password",
    };
    goToStep(previous[step]);
  }, [goToStep, step]);

  useEffect(() => {
    if (step === "method") {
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
  }, [goBack, step]);

  useEffect(() => {
    if (resendIn <= 0) {
      return;
    }
    const timeoutId = setTimeout(() => {
      setResendIn((current) => Math.max(0, current - 1));
    }, 1000);
    return () => clearTimeout(timeoutId);
  }, [resendIn]);

  const enterApp = (): void => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    useAuthStore.getState().triggerAuthRefresh();
    router.replace("/(tabs)" as any);
  };

  const handleGoogle = async (): Promise<void> => {
    setError("");
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      enterApp();
    } catch (e) {
      setError(errorMessage(e, "Erreur inattendue lors de l'inscription."));
    } finally {
      setGoogleLoading(false);
    }
  };

  const requestOtp = async (): Promise<boolean> => {
    setError("");
    setLoading(true);
    try {
      const result = await sendPhoneOtp(phone);
      setCodeLength(result.codeLength);
      setResendIn(result.resendInSeconds);
      setOtpSentPhone(phone);
      setOtp("");
      setVerificationToken(null);
      setVerifiedPhone(null);
      return true;
    } catch (e) {
      setError(errorMessage(e, "Impossible d'envoyer le code."));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleInfoContinue = async (): Promise<void> => {
    const trimmedName = name.trim();
    const nextErrors: typeof infoErrors = {};
    if (trimmedName.length < 2) {
      nextErrors.name = "Le nom et prénom est requis";
    } else if (trimmedName.length > 50) {
      nextErrors.name = "Le nom et prénom ne doit pas dépasser 50 caractères";
    }
    if (!isValidLocalPhone(phone)) {
      nextErrors.phone = `Le numéro doit contenir ${PHONE_COUNTRY.digits} chiffres`;
    }
    if (!gender) {
      nextErrors.gender = "Le genre est requis";
    }
    setInfoErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    // Numéro déjà vérifié (retour en arrière) : pas de nouvel OTP.
    if (verificationToken && verifiedPhone === phone) {
      goToStep("password");
      return;
    }
    // Un code vient d'être envoyé à ce numéro : on y retourne sans renvoyer.
    if (otpSentPhone === phone && resendIn > 0) {
      goToStep("otp");
      return;
    }
    if (await requestOtp()) {
      setStep("otp");
    }
  };

  const handleVerifyOtp = async (code: string): Promise<void> => {
    if (code.length !== codeLength || loading) {
      return;
    }
    setError("");
    setLoading(true);
    try {
      const token = await verifyPhoneOtp(phone, code);
      setVerificationToken(token);
      setVerifiedPhone(phone);
      setOtpSentPhone(null);
      setResendIn(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setStep("password");
    } catch (e) {
      setOtp("");
      setError(errorMessage(e, "Code incorrect."));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (value: string): void => {
    setOtp(value);
    if (error) {
      setError("");
    }
    if (value.length === codeLength) {
      void handleVerifyOtp(value);
    }
  };

  const handlePasswordContinue = (): void => {
    const nextErrors: typeof passwordErrors = {};
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères`;
    }
    if (confirmPassword !== password) {
      nextErrors.confirm = "Les mots de passe ne correspondent pas";
    }
    setPasswordErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) {
      goToStep("legal");
    }
  };

  const handleCreateAccount = async (): Promise<void> => {
    if (!acceptTerms || !acceptPrivacy) {
      setError(
        "Vous devez accepter les conditions d'utilisation et la politique de confidentialité.",
      );
      return;
    }
    if (!verificationToken || !gender) {
      setError("La vérification du numéro a expiré. Recommencez l'inscription.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await signUpWithPhone({
        verificationToken,
        name: name.trim(),
        gender,
        password,
        acceptTerms,
        acceptPrivacy,
      });
      const session = await authClient.getSession();
      if (session.error || !session.data?.user) {
        setError(
          "Compte créé, mais la session est introuvable. Connectez-vous avec votre numéro.",
        );
        return;
      }
      enterApp();
    } catch (e) {
      setError(errorMessage(e, "Erreur lors de la création du compte."));
    } finally {
      setLoading(false);
    }
  };

  const copy = STEP_COPY[step];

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
        <View className="flex-row justify-between items-center">
          <TouchableOpacity
            className="flex-row gap-1 items-center py-2 pr-3"
            onPress={goBack}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Retour"
          >
            <Ionicons name="chevron-back" size={24} color="black" />
            <Text className="text-base font-semibold">Retour</Text>
          </TouchableOpacity>
          {step !== "method" && (
            <Text className="text-sm font-semibold text-muted-foreground">
              Étape {stepIndex + 1} sur {PHONE_STEPS.length}
            </Text>
          )}
        </View>

        {step !== "method" && (
          <View
            className="flex-row gap-1.5 mt-3"
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 1,
              max: PHONE_STEPS.length,
              now: stepIndex + 1,
            }}
          >
            {PHONE_STEPS.map((item, index) => (
              <View
                key={item}
                className={cn(
                  "flex-1 h-1.5 rounded-full",
                  index <= stepIndex ? "bg-primary" : "bg-primary/15",
                )}
              />
            ))}
          </View>
        )}

        <Animated.View
          key={`title-${step}`}
          entering={FadeInDown.duration(300)}
          className="mt-6"
        >
          <Text variant="h2" className="font-bold">
            {copy.title}
          </Text>
          {step === "otp" ? (
            <Text className="mt-3 text-base text-muted-foreground">
              Entrez le code à {codeLength} chiffres envoyé par SMS au{" "}
              <Text className="text-base font-semibold text-foreground">
                {PHONE_COUNTRY.dial} {formatLocalPhone(phone)}
              </Text>
              .
            </Text>
          ) : (
            <Text className="mt-3 text-base text-muted-foreground">
              {copy.subtitle}
            </Text>
          )}
        </Animated.View>

        {step === "method" && (
          <Animated.View
            entering={FadeInDown.delay(120).duration(300)}
            className="gap-4 mt-12"
          >
            <Button
              size="lg"
              variant="outline"
              className="justify-center w-full h-12"
              disabled={busy}
              onPress={() => void handleGoogle()}
            >
              {googleLoading ? (
                <ActivityIndicator color="#EA4335" />
              ) : (
                <Ionicons name="logo-google" size={18} color="#EA4335" />
              )}
              <Text className="text-base font-semibold">
                Continuer avec Google
              </Text>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="justify-center w-full h-12 bg-black"
              disabled={busy}
              onPress={() => setError(APPLE_UNAVAILABLE_MESSAGE)}
            >
              <Ionicons name="logo-apple" size={18} color="white" />
              <Text className="text-base font-semibold text-white">
                Continuer avec Apple
              </Text>
            </Button>

            <View className="flex-row gap-3 items-center my-1">
              <View className="flex-1 h-px bg-border" />
              <Text className="text-xs text-muted-foreground">ou</Text>
              <View className="flex-1 h-px bg-border" />
            </View>

            <Button
              size="lg"
              className="justify-center w-full h-12"
              disabled={busy}
              onPress={() => goToStep("info")}
            >
              <Ionicons name="call-outline" size={18} color="white" />
              <Text className="text-base font-semibold text-primary-foreground">
                Continuer avec le numéro
              </Text>
            </Button>
          </Animated.View>
        )}

        {step === "info" && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-5 mt-8"
          >
            <View className="gap-2 items-start">
              <Label className="text-base">Nom et prénom</Label>
              <Input
                value={name}
                onChangeText={setName}
                placeholder="Nom et prénom"
                autoCapitalize="words"
                autoComplete="name"
                returnKeyType="next"
                className={cn(
                  "h-12 focus:border-primary",
                  infoErrors.name && "border-red-500",
                )}
              />
              {infoErrors.name ? (
                <Text className="text-xs text-red-500">{infoErrors.name}</Text>
              ) : null}
            </View>

            <PhoneNumberField
              value={phone}
              onChangeText={setPhone}
              error={infoErrors.phone}
            />

            <View className="gap-2 items-start">
              <Label className="text-base">Genre</Label>
              <View className="flex-row gap-3 w-full" role="radiogroup">
                {GENDER_OPTIONS.map((option) => {
                  const selected = gender === option.value;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      activeOpacity={0.8}
                      onPress={() => setGender(option.value)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.label}
                      className={cn(
                        "flex-row flex-1 gap-2 justify-center items-center h-12 rounded-md border",
                        selected
                          ? "border-primary bg-primary/10"
                          : "border-input bg-background",
                        infoErrors.gender && !gender && "border-red-500",
                      )}
                    >
                      <Ionicons
                        name={option.icon}
                        size={18}
                        color={selected ? "#0c3a6b" : "#64748b"}
                      />
                      <Text
                        className={cn(
                          "text-base font-semibold",
                          selected ? "text-primary" : "text-foreground",
                        )}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {infoErrors.gender && !gender ? (
                <Text className="text-xs text-red-500">
                  {infoErrors.gender}
                </Text>
              ) : null}
            </View>
          </Animated.View>
        )}

        {step === "otp" && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-5 mt-8"
          >
            <OtpInput
              value={otp}
              onChange={handleOtpChange}
              length={codeLength}
              hasError={error.length > 0}
              disabled={loading}
            />
            <Text className="text-xs text-center text-muted-foreground">
              Envoi de SMS bientôt disponible — code de démonstration : 1234
            </Text>
            <View className="items-center">
              {resendIn > 0 ? (
                <Text className="text-sm text-muted-foreground">
                  Renvoyer le code dans {resendIn}s
                </Text>
              ) : (
                <TouchableOpacity
                  onPress={() => void requestOtp()}
                  disabled={loading}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text className="text-sm font-semibold underline text-primary">
                    Renvoyer le code
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Animated.View>
        )}

        {step === "password" && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-5 mt-8"
          >
            <PasswordField
              label="Mot de passe"
              value={password}
              onChangeText={setPassword}
              autoComplete="password-new"
              error={passwordErrors.password}
            />
            <PasswordField
              label="Confirmer le mot de passe"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              autoComplete="password-new"
              error={passwordErrors.confirm}
              onSubmitEditing={handlePasswordContinue}
            />
            <View className="flex-row gap-2 items-center">
              <Ionicons
                name={
                  password.length >= MIN_PASSWORD_LENGTH
                    ? "checkmark-circle"
                    : "ellipse-outline"
                }
                size={16}
                color={
                  password.length >= MIN_PASSWORD_LENGTH ? "#16a34a" : "#94a3b8"
                }
              />
              <Text className="text-sm text-muted-foreground">
                Au moins {MIN_PASSWORD_LENGTH} caractères
              </Text>
            </View>
          </Animated.View>
        )}

        {step === "legal" && (
          <Animated.View
            entering={FadeInDown.delay(80).duration(300)}
            className="gap-4 mt-8"
          >
            <View className="flex-row gap-3 items-start p-4 rounded-xl border border-border">
              <Checkbox
                checked={acceptTerms}
                onCheckedChange={(checked) => setAcceptTerms(checked === true)}
                className="mt-0.5 size-5"
                accessibilityLabel="Accepter les conditions générales d'utilisation"
              />
              <Text className="flex-1 text-sm leading-5 text-foreground">
                J&apos;accepte les{" "}
                <Text
                  className="text-sm font-semibold underline text-primary"
                  onPress={() => setLegalDocument(TERMS_DOCUMENT)}
                >
                  conditions générales d&apos;utilisation
                </Text>
              </Text>
            </View>
            <View className="flex-row gap-3 items-start p-4 rounded-xl border border-border">
              <Checkbox
                checked={acceptPrivacy}
                onCheckedChange={(checked) =>
                  setAcceptPrivacy(checked === true)
                }
                className="mt-0.5 size-5"
                accessibilityLabel="Accepter la politique de confidentialité"
              />
              <Text className="flex-1 text-sm leading-5 text-foreground">
                J&apos;accepte la{" "}
                <Text
                  className="text-sm font-semibold underline text-primary"
                  onPress={() => setLegalDocument(PRIVACY_DOCUMENT)}
                >
                  politique de confidentialité
                </Text>
              </Text>
            </View>
          </Animated.View>
        )}

        {error.length > 0 && (
          <Text className="mt-4 text-sm text-red-500" role="alert">
            {error}
          </Text>
        )}

        {step === "info" && (
          <Button
            size="lg"
            className="mt-8 w-full h-12"
            disabled={loading}
            onPress={() => void handleInfoContinue()}
          >
            {loading && <ActivityIndicator color="white" />}
            <Text className="text-base font-bold text-primary-foreground">
              Continuer
            </Text>
          </Button>
        )}

        {step === "otp" && (
          <>
            <Button
              size="lg"
              className="mt-8 w-full h-12"
              disabled={loading || otp.length !== codeLength}
              onPress={() => void handleVerifyOtp(otp)}
            >
              {loading && <ActivityIndicator color="white" />}
              <Text className="text-base font-bold text-primary-foreground">
                Vérifier
              </Text>
            </Button>
            <Button
              variant="ghost"
              className="self-center mt-2"
              disabled={loading}
              onPress={() => goToStep("info")}
            >
              <Text className="text-sm text-muted-foreground">
                Modifier le numéro
              </Text>
            </Button>
          </>
        )}

        {step === "password" && (
          <Button
            size="lg"
            className="mt-8 w-full h-12"
            onPress={handlePasswordContinue}
          >
            <Text className="text-base font-bold text-primary-foreground">
              Continuer
            </Text>
          </Button>
        )}

        {step === "legal" && (
          <Button
            size="lg"
            className="mt-8 w-full h-12"
            disabled={loading || !acceptTerms || !acceptPrivacy}
            onPress={() => void handleCreateAccount()}
          >
            {loading && <ActivityIndicator color="white" />}
            <Text className="text-base font-bold text-primary-foreground">
              Créer mon compte
            </Text>
          </Button>
        )}

        {step === "method" && (
          <View className="flex-row gap-1 justify-center mt-8">
            <Text className="text-sm text-muted-foreground">
              Déjà un compte ?
            </Text>
            <Text
              className="text-sm font-semibold underline text-primary"
              onPress={() =>
                router.replace({
                  pathname: "/sign-in",
                  params: { method: "phone" },
                })
              }
            >
              Se connecter
            </Text>
          </View>
        )}
      </ScrollView>

      <LegalDocumentModal
        document={legalDocument}
        onClose={() => setLegalDocument(null)}
      />
    </KeyboardAvoidingView>
  );
};

export default SignUp;
