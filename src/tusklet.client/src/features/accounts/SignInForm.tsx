import {
  Alert,
  Button,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError } from "../../shared/apiRequest";
import Brand from "../../shared/Brand";
import PageProgress from "../../shared/PageProgress";
import AccountLayout from "./AccountLayout";
import OpenIdButton from "./OpenIdButton";
import { changeAccount, type SessionStatus, sessionKey } from "./accountsApi";
import { getDemoCredentials } from "./demoCredentials";

export default function SignInForm({
  session,
  demoRequested,
  notice,
}: {
  session: SessionStatus;
  demoRequested: boolean;
  notice: ReactNode;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const {
    requestToken,
    openIdEnabled,
    disablePasswordSignIn,
    demoEnabled,
    setupRequired,
  } = session;
  const showPasswordForm = setupRequired || !disablePasswordSignIn;
  const compact = !showPasswordForm && openIdEnabled;
  const showDemoHint = demoEnabled && showPasswordForm;
  const demoHintId = useId();
  const [redirecting, setRedirecting] = useState(false);
  const autoSignIn = demoRequested && !setupRequired && !disablePasswordSignIn;
  const demoStarted = useRef(false);

  const signIn = useMutation({
    mutationFn: (form: FormData | "demo") => {
      const credentials =
        form === "demo"
          ? getDemoCredentials()
          : {
              username: String(form.get("username")).trim(),
              password: String(form.get("password")),
            };
      const input = {
        ...credentials,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      const path = setupRequired ? "/api/auth/setup" : "/api/auth/login";
      return changeAccount(path, requestToken, "POST", input);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });
  const { mutate } = signIn;
  useEffect(() => {
    if (autoSignIn && !demoStarted.current) {
      demoStarted.current = true;
      mutate("demo");
    }
  }, [autoSignIn, mutate]);

  if (
    autoSignIn &&
    (signIn.isIdle || (signIn.isPending && signIn.variables === "demo"))
  ) {
    return <PageProgress />;
  }
  const busy = signIn.isPending || redirecting;

  function errorMessage(error: Error) {
    if (error instanceof ApiError) {
      if (error.status === 429) {
        return t("auth.rateLimited");
      }
      if (setupRequired && error.status === 400) {
        return t("auth.setupError");
      }
      if (!setupRequired && error.status === 401) {
        return t("auth.loginError");
      }
    }
    return apiErrorMessage(error, t);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) {
      signIn.mutate(new FormData(event.currentTarget));
    }
  }

  const form = (
    <Stack spacing={3}>
      <Stack spacing={1}>
        {compact ? (
          <Brand
            heading={t("auth.brandedLoginTitle", { appName: t("appName") })}
          />
        ) : (
          <Typography component="h1" variant="h4">
            {t(setupRequired ? "auth.setupTitle" : "auth.loginTitle")}
          </Typography>
        )}
        {showDemoHint && (
          <Typography id={demoHintId} variant="body2" color="textSecondary">
            {t("auth.demoSignInHint")}
          </Typography>
        )}
      </Stack>
      {signIn.isError && (
        <Alert severity="error">{errorMessage(signIn.error)}</Alert>
      )}
      {showPasswordForm && (
        <Stack
          component="form"
          aria-busy={signIn.isPending}
          aria-describedby={showDemoHint ? demoHintId : undefined}
          onSubmit={submit}
          spacing={2}
        >
          <TextField
            name="username"
            label={t("auth.username")}
            autoComplete="username"
            disabled={busy}
            slotProps={{
              htmlInput: { maxLength: 64, minLength: setupRequired ? 3 : 1 },
            }}
            required
            fullWidth
          />
          <TextField
            name="password"
            label={t("auth.password")}
            type="password"
            autoComplete={setupRequired ? "new-password" : "current-password"}
            disabled={busy}
            slotProps={{
              htmlInput: { maxLength: 128, minLength: setupRequired ? 12 : 1 },
            }}
            helperText={setupRequired ? t("auth.passwordHint") : undefined}
            required
            fullWidth
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            loading={signIn.isPending}
            disabled={redirecting}
          >
            {t(setupRequired ? "auth.setupAction" : "auth.loginAction")}
          </Button>
        </Stack>
      )}
      {!setupRequired && openIdEnabled && (
        <Stack spacing={2}>
          {showPasswordForm && <Divider />}
          <OpenIdButton
            action="login"
            requestToken={requestToken}
            redirecting={redirecting}
            setRedirecting={setRedirecting}
            disabled={signIn.isPending}
            variant={showPasswordForm ? "outlined" : "contained"}
          />
        </Stack>
      )}
    </Stack>
  );
  return (
    <AccountLayout compact={compact}>
      {notice}
      {form}
    </AccountLayout>
  );
}
