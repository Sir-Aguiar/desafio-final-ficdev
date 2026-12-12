"use client";

import { createTheme } from "@mui/material/styles";

export const muiTheme = createTheme({
  palette: {
    primary: { main: "#0048B6", dark: "#00327F", light: "#336CC4" },
    error: { main: "#D32F2F" },
    warning: { main: "#ED6C02" },
    success: { main: "#2E7D32" },
    info: { main: "#2B5DC6" },
    text: { primary: "#000000", secondary: "#646464" },
    background: { default: "#FAFAFA", paper: "#FFFFFF" },
  },
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: "var(--font-roboto), Roboto, sans-serif",
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          height: 36,
          fontWeight: 500,
          fontSize: 15,
          borderRadius: 4,
        },
      },
    },
  },
});
