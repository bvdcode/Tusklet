import { getContrastRatio, type Theme } from "@mui/material/styles";

export function taskListColorHex(color: number) {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export function taskListColorText(theme: Theme, background: string) {
  const { black, white } = theme.palette.common;
  return getContrastRatio(background, black) >
    getContrastRatio(background, white)
    ? black
    : white;
}
