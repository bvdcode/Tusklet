import { createTheme, type ThemeOptions } from "@mui/material/styles";
import { brandColors } from "./brandColors";

export const taskListPalette = {
  rose: "#F5B6C6",
  peach: "#F8C6A7",
  yellow: "#F5D88B",
  lime: "#C9DEA0",
  mint: "#A8DDC4",
  aqua: "#9FDCDC",
  blue: "#ACCBF4",
  lavender: "#C6BAF2",
  lilac: "#E3BCDF",
  slate: "#BAC7D9",
} as const;

type BrandPalette = {
  main: string;
  contrastText: string;
  ring: string;
  fieldBorder: string;
};

declare module "@mui/material/styles" {
  interface Palette {
    brand: BrandPalette;
  }

  interface PaletteOptions {
    brand?: BrandPalette;
  }
}

const options: ThemeOptions = {
  cssVariables: { colorSchemeSelector: "data-color-scheme" },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"DM Sans Variable", system-ui, sans-serif',
    h3: { fontSize: "2.45rem", fontWeight: 750, letterSpacing: "-0.055em" },
    h4: { fontSize: "1.9rem", fontWeight: 750, letterSpacing: "-0.045em" },
    h6: { fontWeight: 700, letterSpacing: "-0.025em" },
    subtitle1: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 650 },
  },
  colorSchemes: {
    light: {
      palette: {
        primary: {
          main: "#3158CF",
          light: brandColors.blue,
          contrastText: "#FFFFFF",
        },
        secondary: {
          main: "#006D98",
          light: brandColors.cyan,
          contrastText: "#FFFFFF",
        },
        background: { default: "#F5F7FB", paper: "#FFFFFF" },
        text: { primary: "#17213A", secondary: "#59657B" },
        action: { selected: "#E1ECFF" },
        success: { main: "#216E4E" },
        warning: { main: "#8A5500" },
        error: { main: "#B83248" },
        brand: {
          main: "#EDF4FF",
          contrastText: "#17213A",
          ring: `${brandColors.blue}24`,
          fieldBorder: "#768AA8",
        },
      },
    },
    dark: {
      palette: {
        primary: {
          main: "#89A7FF",
          dark: brandColors.blue,
          contrastText: "#0C121D",
        },
        secondary: {
          main: "#71CCF1",
          dark: brandColors.cyan,
          contrastText: "#0C121D",
        },
        background: { default: "#101521", paper: "#191F2F" },
        text: { primary: "#F1F4FF", secondary: "#A8B3C9" },
        action: { selected: "#243A60" },
        success: { main: "#73D9AA" },
        warning: { main: "#FFC56C" },
        error: { main: "#FF9BAA" },
        brand: {
          main: "#121F35",
          contrastText: "#F1F4FF",
          ring: `${brandColors.blue}32`,
          fieldBorder: "#6982A6",
        },
      },
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        "html, body": { height: "100%" },
        html: {
          scrollbarColor: `${(theme.vars ?? theme).palette.text.secondary} transparent`,
          scrollbarWidth: "thin",
        },
        "#root": {
          "--tusklet-account-toolbar-height": "60px",
          [theme.breakpoints.up("sm")]: {
            "--tusklet-account-toolbar-height": "68px",
          },
          minHeight: "100%",
          display: "flex",
          flexDirection: "column",
        },
      }),
    },
    MuiAvatar: {
      styleOverrides: {
        root: ({ theme }) => ({
          color: (theme.vars || theme).palette.primary.main,
          backgroundColor: (theme.vars || theme).palette.action.selected,
          fontWeight: 700,
          fontSize: "0.9rem",
        }),
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiLink: {
      defaultProps: { color: "secondary" },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        input: ({ theme }) => {
          const { background, text } = (theme.vars ?? theme).palette;
          return {
            "&&:is(:autofill, :-webkit-autofill)": {
              boxShadow: `inset 0 0 0 1000px ${background.paper}`,
              WebkitTextFillColor: text.primary,
              caretColor: text.primary,
            },
          };
        },
        notchedOutline: ({ theme }) => ({
          borderColor: (theme.vars || theme).palette.brand.fieldBorder,
        }),
      },
    },
  },
};

const theme = createTheme(options);
export const rtlTheme = createTheme({ ...options, direction: "rtl" });

export default theme;
