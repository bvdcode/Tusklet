import { Autocomplete, Stack, TextField, Typography } from "@mui/material";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "./userPreferences";

const timeZones = Intl.supportedValuesOf("timeZone");

export default function TimeZoneSettings() {
  const { t } = useTranslation();
  const { preferences, changePreference } = useUserPreferences();
  const id = useId();
  const value = preferences.timeZone;
  const options = [...new Set([value, "UTC", ...timeZones])];
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      sx={{
        alignItems: { sm: "center" },
        justifyContent: "space-between",
        gap: 1.5,
      }}
    >
      <Typography component="label" htmlFor={id} variant="h6">
        {t("profile.timeZone")}
      </Typography>
      <Autocomplete
        id={id}
        size="small"
        disableClearable
        options={options}
        value={value}
        sx={{ width: { xs: "100%", sm: 256 } }}
        onChange={(_, next) =>
          changePreference({ key: "timeZone", value: next })
        }
        renderInput={(params) => <TextField {...params} />}
      />
    </Stack>
  );
}
