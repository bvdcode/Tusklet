import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import {
  AppBar,
  Avatar,
  Box,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import Brand from "../../shared/Brand";
import { pageMaxWidth, pagePadding } from "../../shared/pageLayout";
import { tasksPath } from "../tasks/taskRoutes";
import { taskItemsKey, taskListsKey } from "../tasks/tasksApi";
import { taskDraftsKey } from "../tasks/useTaskDrafts";
import {
  changeAccount,
  sessionKey,
  type SessionStatus,
  type SessionUser,
} from "./accountsApi";

const releasesUrl = "https://github.com/bvdcode/Tusklet/releases";

type Props = {
  session: SessionStatus;
  user: SessionUser;
  onLogout: () => void;
  startActions?: ReactNode;
  actions?: ReactNode;
  center?: ReactNode;
};

export default function AccountHeader({
  session,
  user,
  onLogout,
  startActions,
  actions,
  center,
}: Props) {
  const { t } = useTranslation();
  const menuEdge = useTheme().direction === "rtl" ? "left" : "right";
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = anchor !== null;
  const version: string | undefined = import.meta.env.VITE_APP_VERSION;
  const releaseVersion = version && version !== "0.0.0-dev" ? version : null;
  const versionLabel = releaseVersion
    ? `v${releaseVersion}`
    : import.meta.env.DEV
      ? "dev"
      : null;
  const versionUrl = releaseVersion
    ? `${releasesUrl}/tag/v${encodeURIComponent(releaseVersion)}`
    : releasesUrl;

  const logout = useMutation({
    meta: { errorTitle: "auth.logoutError" },
    mutationFn: () =>
      changeAccount("/api/auth/logout", session.requestToken, "POST"),
    onSuccess: async () => {
      setAnchor(null);
      onLogout();
      queryClient.removeQueries({ queryKey: taskListsKey });
      queryClient.removeQueries({ queryKey: taskItemsKey });
      queryClient.removeQueries({ queryKey: taskDraftsKey });
      await queryClient.resetQueries({ queryKey: sessionKey, exact: true });
      void navigate("/", { replace: true });
    },
  });

  function close() {
    if (!logout.isPending) {
      setAnchor(null);
    }
  }

  return (
    <AppBar
      position="sticky"
      color="inherit"
      elevation={0}
      sx={{
        bgcolor: "background.paper",
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Container
        maxWidth={pageMaxWidth}
        sx={{ px: startActions ? 1 : pagePadding }}
      >
        <Toolbar
          disableGutters
          sx={{
            justifyContent: "space-between",
            gap: { xs: 0, sm: 1 },
            ...(center && {
              display: "grid",
              gridTemplateColumns: {
                xs: "auto minmax(0, 1fr) auto",
                sm: "minmax(max-content, 1fr) minmax(0, 2fr) minmax(max-content, 1fr)",
              },
            }),
            minHeight: {
              xs: "var(--tusklet-account-toolbar-height)",
              sm: "var(--tusklet-account-toolbar-height)",
            },
          }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifySelf: "start" }}
          >
            <Box
              component={Link}
              to={tasksPath}
              aria-label={t("appName")}
              sx={{
                color: "inherit",
                textDecoration: "none",
                WebkitTapHighlightColor: "transparent",
                borderRadius: 1,
                flexShrink: 0,
                display: "grid",
                justifyContent: "center",
                ...(startActions && { width: 44 }),
                ...(center && {
                  "& .MuiTypography-root": {
                    display: { xs: "none", sm: "block" },
                  },
                }),
              }}
            >
              <Brand />
            </Box>
            {startActions}
          </Stack>
          {center && (
            <Box sx={{ minWidth: 0, textAlign: "center" }}>{center}</Box>
          )}
          <Stack
            direction="row"
            sx={{
              alignItems: "center",
              justifySelf: "end",
              flexShrink: 0,
            }}
          >
            {actions}
            <IconButton
              id="account-menu-button"
              aria-label={t("auth.accountMenu")}
              title={t("auth.accountMenu")}
              aria-haspopup="menu"
              aria-controls={open ? "account-menu" : undefined}
              aria-expanded={open}
              onClick={(event) => setAnchor(event.currentTarget)}
              sx={{ p: 0.25, flexShrink: 0 }}
            >
              <Avatar
                src={user.pictureUrl ?? undefined}
                slotProps={{ img: { alt: "", referrerPolicy: "no-referrer" } }}
                aria-hidden="true"
              >
                {Array.from(user.username)[0]?.toLocaleUpperCase()}
              </Avatar>
            </IconButton>
          </Stack>
          <Menu
            anchorEl={anchor}
            open={open}
            onClose={close}
            anchorOrigin={{ vertical: "bottom", horizontal: menuEdge }}
            transformOrigin={{ vertical: "top", horizontal: menuEdge }}
            slotProps={{
              list: {
                id: "account-menu",
                "aria-labelledby": "account-menu-button",
              },
              paper: { sx: { minWidth: 216, mt: 0.75 } },
            }}
          >
            <Box sx={{ px: 2, py: 1, maxWidth: 240 }}>
              <Typography variant="subtitle2" noWrap>
                {user.username}
              </Typography>
            </Box>
            <Divider sx={{ mb: 0.5 }} />
            <MenuItem
              component={Link}
              to="/profile"
              onClick={close}
              disabled={logout.isPending}
            >
              <ListItemIcon>
                <PersonOutlined fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t("auth.profileSettings")}</ListItemText>
            </MenuItem>
            {user.isAdmin && (
              <MenuItem
                component={Link}
                to="/admin"
                onClick={close}
                disabled={logout.isPending}
              >
                <ListItemIcon>
                  <AdminPanelSettingsOutlined fontSize="small" />
                </ListItemIcon>
                <ListItemText>{t("auth.admin")}</ListItemText>
              </MenuItem>
            )}
            <Divider />
            <MenuItem
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              aria-busy={logout.isPending}
              sx={{ color: "error.main" }}
            >
              <ListItemIcon sx={{ color: "inherit" }}>
                {logout.isPending ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <LogoutOutlined fontSize="small" />
                )}
              </ListItemIcon>
              <ListItemText>{t("auth.logout")}</ListItemText>
            </MenuItem>
            {versionLabel && <Divider />}
            {versionLabel && (
              <MenuItem
                component="a"
                href={versionUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                disabled={logout.isPending}
                sx={{
                  justifyContent: "center",
                  color: "text.secondary",
                  minHeight: 32,
                }}
              >
                <Typography component="span" variant="caption" dir="ltr">
                  {versionLabel}
                </Typography>
              </MenuItem>
            )}
          </Menu>
        </Toolbar>
      </Container>
    </AppBar>
  );
}
