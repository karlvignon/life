import { z } from "zod";
import {
  AUTH_ERROR,
  PASSWORD_MIN_LENGTH,
  readDisplayName,
} from "@/shared/contracts/account";
import { looksLikeEmail } from "@/client/code/Account/Utilities/AccountPresentation";

/**
 * Les champs du formulaire de compte. Chaque refus porte le code du contrat
 * (`AUTH_ERROR`) : l'écran le dit avec la même phrase que si le serveur
 * l'avait opposé, et le serveur garde le dernier mot.
 */
const email = z.string();
const password = z.string();

export const signInSchema = z
  .object({ email, password, displayName: z.string() })
  // Un champ vide ne peut pas être le bon : inutile de déranger le serveur.
  .refine((form) => form.email.trim() !== "" && form.password !== "", {
    path: ["password"],
    error: AUTH_ERROR.invalidCredentials,
  });

export const registerSchema = z.object({
  email: email.refine(looksLikeEmail, { error: AUTH_ERROR.emailMalformed }),
  password: password.min(PASSWORD_MIN_LENGTH, {
    error: AUTH_ERROR.passwordTooShort,
  }),
  displayName: z.string().refine((name) => readDisplayName(name) !== null, {
    error: AUTH_ERROR.displayNameInvalid,
  }),
});

export type AccountForm = z.infer<typeof registerSchema>;

export const EMPTY_ACCOUNT_FORM: AccountForm = {
  email: "",
  password: "",
  displayName: "",
};
