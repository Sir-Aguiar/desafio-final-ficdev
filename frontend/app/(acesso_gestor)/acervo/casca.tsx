"use client";

import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Link from "next/link";

import { MenuGestor } from "@/components/gestor/MenuGestor";

const textoDoItem = {
  primary: {
    sx: {
      fontSize: 16,
      letterSpacing: "0.15px",
      lineHeight: 1.5,
    },
  },
};

export function CascaAcervo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-black">
      <MenuGestor ativo="acervo" />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-black/12 bg-paper md:w-64 md:border-r md:border-b-0">
          <List
            component="nav"
            aria-label="Acervo"
            disablePadding
            subheader={
              <ListSubheader
                disableSticky
                component="div"
                sx={{
                  bgcolor: "transparent",
                  color: "rgba(0, 0, 0, 0.6)",
                  fontSize: 14,
                  fontWeight: 500,
                  letterSpacing: "0.1px",
                  lineHeight: "48px",
                }}
              >
                Acervo
              </ListSubheader>
            }
          >
            <ListItemButton disabled sx={{ minHeight: 48, px: 2, py: 1 }}>
              <ListItemText
                primary="Consultar Acervo"
                slotProps={textoDoItem}
              />
            </ListItemButton>
            <ListItemButton
              selected
              component={Link}
              href="/acervo"
              sx={{
                minHeight: 48,
                px: 2,
                py: 1,
                "&.Mui-selected": {
                  bgcolor: "rgba(0, 72, 182, 0.08)",
                },
                "&.Mui-selected:hover": {
                  bgcolor: "rgba(0, 72, 182, 0.12)",
                },
              }}
            >
              <ListItemText
                primary="Incluir documento"
                slotProps={textoDoItem}
              />
            </ListItemButton>
          </List>
        </aside>
        <main className="flex min-w-0 flex-1 justify-center overflow-y-auto px-4 py-8 md:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
