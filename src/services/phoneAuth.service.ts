import { getApiV1BaseUrl } from "../lib/api-base-url";
import { persistSessionFromAuthResponse } from "../lib/auth-session";

type ApiEnvelope<T> = { success?: boolean; data?: T; error?: string };

const NETWORK_ERROR =
  "Impossible de joindre le serveur. Vérifiez votre connexion.";

async function post<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<{ data: T; response: Response }> {
  let response: Response;
  try {
    response = await fetch(`${getApiV1BaseUrl()}auth/phone/${path}`, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(NETWORK_ERROR);
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await response.json()) as ApiEnvelope<T>;
  } catch {
    json = null;
  }

  if (!response.ok || !json?.success || json.data === undefined) {
    throw new Error(
      json?.error ??
        (response.status >= 500
          ? "Serveur indisponible. Réessayez dans un instant."
          : "Une erreur est survenue."),
    );
  }
  return { data: json.data, response };
}

export type SendOtpResult = {
  codeLength: number;
  expiresInSeconds: number;
  resendInSeconds: number;
};

/** Envoie le code OTP par SMS au numéro local (sans indicatif). */
export async function sendPhoneOtp(phoneNumber: string): Promise<SendOtpResult> {
  const { data } = await post<SendOtpResult>("send-otp", { phoneNumber });
  return data;
}

/** Vérifie le code ; retourne le jeton à fournir à `signUpWithPhone`. */
export async function verifyPhoneOtp(
  phoneNumber: string,
  code: string,
): Promise<string> {
  const { data } = await post<{ verificationToken: string }>("verify-otp", {
    phoneNumber,
    code,
  });
  return data.verificationToken;
}

type AuthPayload = { token?: string; user?: unknown };

export type PhoneSignUpInput = {
  verificationToken: string;
  name: string;
  gender: "male" | "female";
  password: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
};

/** Crée le compte puis enregistre la session sur l'appareil. */
export async function signUpWithPhone(input: PhoneSignUpInput): Promise<void> {
  const { data, response } = await post<AuthPayload>("sign-up", input);
  await persistSessionFromAuthResponse({ response, data });
}

/** Connexion numéro + mot de passe, puis enregistrement de la session. */
export async function signInWithPhone(
  phoneNumber: string,
  password: string,
): Promise<void> {
  const { data, response } = await post<AuthPayload>("sign-in", {
    phoneNumber,
    password,
  });
  await persistSessionFromAuthResponse({ response, data });
}
