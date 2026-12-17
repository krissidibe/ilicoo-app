/** Pour l'instant, inscription et connexion par numéro : Mali uniquement. */
export const PHONE_COUNTRY = {
  name: "Mali",
  code: "ML",
  dial: "+223",
  flag: "🇲🇱",
  /** Nombre de chiffres du numéro local. */
  digits: 8,
} as const;

export const isValidLocalPhone = (value: string): boolean =>
  new RegExp(`^\\d{${PHONE_COUNTRY.digits}}$`).test(value);

/** « 70123456 » → « 70 12 34 56 » */
export const formatLocalPhone = (value: string): string =>
  value.replace(/(\d{2})(?=\d)/g, "$1 ");
