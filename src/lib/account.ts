/**
 * Les comptes créés par numéro reçoivent côté serveur un email fictif
 * (`223XXXXXXXX@phone.ilicoo.local`) : il ne doit jamais être affiché.
 */
const PLACEHOLDER_EMAIL_DOMAIN = "@phone.ilicoo.local";

export const isPlaceholderEmail = (email: string | null | undefined): boolean =>
  typeof email === "string" &&
  email.toLowerCase().endsWith(PLACEHOLDER_EMAIL_DOMAIN);

/** Email réel de l'utilisateur, ou `null` pour un compte créé par numéro. */
export const displayEmail = (email: string | null | undefined): string | null =>
  email && !isPlaceholderEmail(email) ? email : null;
