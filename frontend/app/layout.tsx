import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { MuiProvider } from "@/components/theme/MuiProvider";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  // Cada página informa só o próprio nome; a sigla entra na frente.
  // Páginas sem título (como a landing) usam o nome completo.
  title: {
    default: "Saúde Integrada MT",
    template: "SIMT · %s",
  },
  description:
    "Orientação administrativa sobre os serviços da Secretaria de Estado de Saúde de Mato Grosso.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${roboto.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <MuiProvider>{children}</MuiProvider>
      </body>
    </html>
  );
}
