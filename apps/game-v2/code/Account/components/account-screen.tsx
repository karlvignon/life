import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { AuthErrorCode } from "@/shared/contracts/account";
import type { AccountScreenState } from "@/client/code/Account/Types/AccountScreen.type";
import type { SignUp } from "@/client/code/Account/Types/Accounts.type";
import { describeAccountIssue } from "@/client/code/Account/Utilities/AccountPresentation";
import { Notice } from "@/game-v2/code/Core/components/notice";
import { Panel } from "@/game-v2/code/Core/components/panel";
import { ScreenFrame } from "@/game-v2/code/Core/components/screen-frame";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/game-v2/code/ui/form";
import { Input } from "@/game-v2/code/ui/input";
import {
  EMPTY_ACCOUNT_FORM,
  registerSchema,
  signInSchema,
  type AccountForm,
} from "../utils/account-form-schema";

type AccountMode = "signIn" | "register";

interface AccountScreenProps {
  readonly state: AccountScreenState;
  readonly onSignIn: (email: string, password: string) => void;
  readonly onRegister: (signUp: SignUp) => void;
}

/** Connexion et inscription : le joueur n'entre pas sans compte. */
export function AccountScreen({
  state,
  onSignIn,
  onRegister,
}: AccountScreenProps) {
  const t = useTranslate();
  const [mode, setMode] = useState<AccountMode>("signIn");
  const isRegistering = mode === "register";
  const form = useForm<AccountForm>({
    resolver: zodResolver(isRegistering ? registerSchema : signInSchema),
    defaultValues: EMPTY_ACCOUNT_FORM,
  });

  const handleSubmit = (values: AccountForm): void => {
    if (isRegistering) onRegister(values);
    else onSignIn(values.email, values.password);
  };
  const handleToggleMode = (): void => {
    form.clearErrors();
    setMode(isRegistering ? "signIn" : "register");
  };

  // Le refus d'un champ, sinon celui du serveur : un seul à la fois.
  const { email, password, displayName } = form.formState.errors;
  const fieldIssue = (email ?? password ?? displayName)?.message as
    AuthErrorCode | undefined;
  const issue = fieldIssue ?? state.issue;

  return (
    <ScreenFrame title={t(`account:${mode}.title`)} width="narrow">
      <Panel>
        <Form {...form}>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit(handleSubmit)}
          >
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("account:field.email")}</FormLabel>
                  <FormControl
                    render={
                      <Input type="email" autoComplete="email" {...field} />
                    }
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("account:field.password")}</FormLabel>
                  <FormControl
                    render={
                      <Input
                        type="password"
                        autoComplete={
                          isRegistering ? "new-password" : "current-password"
                        }
                        {...field}
                      />
                    }
                  />
                </FormItem>
              )}
            />
            {isRegistering && (
              <FormField
                control={form.control}
                name="displayName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("account:field.displayName")}</FormLabel>
                    <FormControl
                      render={<Input autoComplete="nickname" {...field} />}
                    />
                  </FormItem>
                )}
              />
            )}
            {issue && <Notice>{t(describeAccountIssue(issue))}</Notice>}
            <Button
              type="submit"
              size="lg"
              className="h-10"
              disabled={state.busy}
            >
              {state.busy && (
                <LoaderCircle className="animate-spin" aria-hidden />
              )}
              {t(`account:${mode}.submit`)}
            </Button>
          </form>
        </Form>
      </Panel>
      <Button
        variant="link"
        className="self-center text-muted-foreground"
        onClick={handleToggleMode}
      >
        {t(`account:${mode}.toggle`)}
      </Button>
    </ScreenFrame>
  );
}
