import type { AccountScreenState } from "@/client/code/Account/Types/AccountScreen.type";
import type { SignUp } from "@/client/code/Account/Types/Accounts.type";
import { message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import {
  describeAccountIssue,
  signInIssue,
  signUpIssue,
} from "@/client/code/Account/Utilities/AccountPresentation";

export interface AccountScreenOptions {
  /** Où poser le formulaire : il couvre cet élément. */
  readonly parent: HTMLElement;
  readonly onSignIn: (email: string, password: string) => void;
  readonly onRegister: (signUp: SignUp) => void;
}

type Mode = "signIn" | "register";

/** Mêmes teintes que l'écran des lobbies. */
const STYLE = {
  overlay:
    "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0b1220;font-family:monospace;color:#f9fafb;z-index:10",
  form: "display:flex;flex-direction:column;gap:12px;width:300px;padding:24px;background:#111827;border:1px solid #374151;border-radius:8px",
  title: "margin:0 0 4px;font-size:22px;font-weight:normal",
  label:
    "display:flex;flex-direction:column;gap:4px;font-size:13px;color:#9ca3af",
  input:
    "padding:8px;font:inherit;font-size:14px;color:#f9fafb;background:#1f2937;border:1px solid #374151;border-radius:4px",
  issue: "min-height:16px;margin:0;font-size:13px;color:#fbbf24",
  submit:
    "padding:8px;font:inherit;font-size:14px;color:#0b1220;background:#00ff88;border:0;border-radius:4px;cursor:pointer",
  toggle:
    "padding:0;font:inherit;font-size:13px;color:#9ca3af;background:none;border:0;text-decoration:underline;cursor:pointer",
} as const;

/**
 * L'écran de connexion : un formulaire HTML par-dessus le jeu, pour que le
 * navigateur y fasse son travail (saisie, gestionnaire de mots de passe).
 * Il ne décide rien : il dessine un état et rapporte une demande.
 */
export class AccountScreen {
  private readonly overlay = document.createElement("div");
  private readonly title = document.createElement("h1");
  private readonly email = input("email", "username");
  private readonly password = input("password", "current-password");
  private readonly displayName = input("text", "off");
  private readonly displayNameRow: HTMLElement;
  private readonly issue = document.createElement("p");
  private readonly submit = document.createElement("button");
  private readonly toggle = document.createElement("button");
  private mode: Mode = "signIn";
  private state: AccountScreenState = {
    kind: "signedOut",
    issue: null,
    busy: false,
  };
  /** Refus trouvé ici, avant tout envoi ; remplacé par celui du serveur. */
  private localIssue: AccountScreenState["issue"] = null;

  constructor(private readonly options: AccountScreenOptions) {
    const form = document.createElement("form");
    form.noValidate = true;
    this.overlay.style.cssText = STYLE.overlay;
    form.style.cssText = STYLE.form;
    this.title.style.cssText = STYLE.title;
    this.issue.style.cssText = STYLE.issue;
    this.issue.setAttribute("role", "alert");
    this.submit.type = "submit";
    this.submit.style.cssText = STYLE.submit;
    this.toggle.type = "button";
    this.toggle.style.cssText = STYLE.toggle;
    this.displayNameRow = field(
      translate(message("account:field.displayName")),
      this.displayName,
    );
    form.append(
      this.title,
      field(translate(message("account:field.email")), this.email),
      field(translate(message("account:field.password")), this.password),
      this.displayNameRow,
      this.issue,
      this.submit,
      this.toggle,
    );
    this.overlay.append(form);
    this.overlay.hidden = true;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.send();
    });
    this.toggle.addEventListener("click", () => {
      this.mode = this.mode === "signIn" ? "register" : "signIn";
      this.localIssue = null;
      this.state = { ...this.state, issue: null };
      this.render();
    });
    options.parent.append(this.overlay);
    this.render();
  }

  show(state: AccountScreenState): void {
    const wasHidden = this.overlay.hidden;
    this.state = state;
    this.localIssue = null;
    this.overlay.hidden = false;
    this.overlay.style.display = "flex";
    this.render();
    if (wasHidden) this.email.focus();
  }

  hide(): void {
    this.overlay.hidden = true;
    this.overlay.style.display = "none";
    // Le mot de passe ne reste pas dans la page une fois connecté.
    this.password.value = "";
  }

  destroy(): void {
    this.overlay.remove();
  }

  private send(): void {
    if (this.state.busy) return;
    const email = this.email.value;
    const password = this.password.value;
    if (this.mode === "signIn") {
      this.localIssue = signInIssue(email, password);
      if (this.localIssue === null) this.options.onSignIn(email, password);
    } else {
      const signUp = { email, password, displayName: this.displayName.value };
      this.localIssue = signUpIssue(signUp);
      if (this.localIssue === null) this.options.onRegister(signUp);
    }
    this.render();
  }

  private render(): void {
    const { busy } = this.state;
    const issue = this.localIssue ?? this.state.issue;
    this.title.textContent = translate(message(`account:${this.mode}.title`));
    this.submit.textContent = translate(
      message(busy ? "account:busy" : `account:${this.mode}.submit`),
    );
    this.toggle.textContent = translate(message(`account:${this.mode}.toggle`));
    this.issue.textContent =
      issue === null ? "" : translate(describeAccountIssue(issue));
    this.displayNameRow.style.display =
      this.mode === "register" ? "flex" : "none";
    this.password.autocomplete =
      this.mode === "register" ? "new-password" : "current-password";
    this.submit.disabled = busy;
    this.toggle.disabled = busy;
    this.submit.style.opacity = busy ? "0.6" : "1";
  }
}

function input(type: string, autocomplete: AutoFill): HTMLInputElement {
  const element = document.createElement("input");
  element.type = type;
  element.autocomplete = autocomplete;
  element.style.cssText = STYLE.input;
  return element;
}

function field(label: string, control: HTMLInputElement): HTMLElement {
  const row = document.createElement("label");
  row.style.cssText = STYLE.label;
  row.append(label, control);
  return row;
}
