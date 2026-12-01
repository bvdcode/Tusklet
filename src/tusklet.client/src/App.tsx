import { Alert, AlertTitle, Button, Container, Stack } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useMatch,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { readSession, sessionKey } from "./features/accounts/accountsApi";
import AccountPageLayout from "./features/accounts/AccountPageLayout";
import AccountLayout from "./features/accounts/AccountLayout";
import AdminPage from "./features/accounts/AdminPage";
import McpConsentPage from "./features/accounts/McpConsentPage";
import ProfilePage from "./features/accounts/ProfilePage";
import SignInForm from "./features/accounts/SignInForm";
import useAccountPush from "./features/accounts/useAccountPush";
import UserPreferencesProvider from "./features/accounts/UserPreferencesProvider";
import { mcpConsentPath } from "./features/accounts/mcpApi";
import ListInvitationPage from "./features/tasks/ListInvitationPage";
import TaskListsPage from "./features/tasks/TaskListsPage";
import {
  invitationRoute,
  taskListsPath,
  tasksPath,
} from "./features/tasks/taskRoutes";
import TaskRealtimeProvider from "./features/tasks/TaskRealtimeProvider";
import Workspace from "./features/tasks/Workspace";
import { apiErrorMessage } from "./shared/apiErrorMessage";
import AppInstallPrompt from "./shared/AppInstallPrompt";
import PageProgress from "./shared/PageProgress";
import usePwaInstall from "./shared/usePwaInstall";

export default function App() {
  const { t } = useTranslation();
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [openIdOutcome, setOpenIdOutcome] = useState(() =>
    new URLSearchParams(search).get("openid"),
  );
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => readSession(signal),
    retry: false,
    networkMode: "always",
    refetchOnReconnect: true,
  });
  const pwaInstall = usePwaInstall();
  const onInvitation = useMatch(invitationRoute) !== null;
  const onTaskList = useMatch(tasksPath) !== null;
  const showInstall = onTaskList && pwaInstall.method !== null;
  const pushPermission = useAccountPush(session.data?.user?.id, showInstall);

  useEffect(() => {
    const next = new URLSearchParams(search);
    if (next.has("openid")) {
      next.delete("openid");
      void navigate(
        { pathname, search: next.toString(), hash },
        { replace: true },
      );
    }
  }, [pathname, search, hash, navigate]);

  const notice =
    openIdOutcome === "failed" ? (
      <Alert
        severity="error"
        onClose={() => setOpenIdOutcome(null)}
        sx={{ mb: 2.5 }}
      >
        {t("auth.openIdError")}
      </Alert>
    ) : null;

  if (!session.data) {
    if (!session.isError) {
      return <PageProgress />;
    }

    return (
      <Container
        component="main"
        maxWidth="sm"
        sx={{ flex: 1, display: "grid", placeItems: "center" }}
      >
        <Stack spacing={2}>
          <Alert severity="error">
            <AlertTitle>{t("auth.loadError")}</AlertTitle>
            {apiErrorMessage(session.error, t)}
          </Alert>
          <Button variant="outlined" onClick={() => void session.refetch()}>
            {t("common.retry")}
          </Button>
        </Stack>
      </Container>
    );
  }

  if (session.data.user) {
    const { user, requestToken } = session.data;
    const account = {
      session: session.data,
      user,
      notice,
      onLogout: () => setOpenIdOutcome(null),
    };
    return (
      <UserPreferencesProvider key={user.id} user={user}>
        <TaskRealtimeProvider ownerId={user.id}>
          <Routes>
            <Route path="/" element={<Navigate to={tasksPath} replace />} />
            <Route
              path={`${tasksPath}/:taskId?`}
              element={<Workspace {...account} />}
            />
            <Route
              element={
                <AccountPageLayout {...account}>
                  <Outlet />
                </AccountPageLayout>
              }
            >
              <Route
                path={invitationRoute}
                element={
                  <ListInvitationPage
                    userId={user.id}
                    requestToken={requestToken}
                  />
                }
              />
              <Route
                path={taskListsPath}
                element={
                  <TaskListsPage
                    ownerId={user.id}
                    requestToken={requestToken}
                  />
                }
              />
              <Route
                path="/profile"
                element={
                  <ProfilePage
                    session={session.data}
                    user={user}
                    pushPermission={pushPermission}
                  />
                }
              />
              <Route
                path={mcpConsentPath}
                element={<McpConsentPage requestToken={requestToken} />}
              />
              <Route
                path="/admin"
                element={
                  user.isAdmin ? (
                    <AdminPage requestToken={requestToken} />
                  ) : (
                    <Navigate to={tasksPath} replace />
                  )
                }
              />
            </Route>
          </Routes>
        </TaskRealtimeProvider>
        <AppInstallPrompt open={showInstall} {...pwaInstall} />
      </UserPreferencesProvider>
    );
  }

  return (
    <AccountLayout>
      {notice}
      <SignInForm
        key={String(session.data.setupRequired)}
        session={session.data}
        existingAccountOnly={onInvitation}
      />
    </AccountLayout>
  );
}
