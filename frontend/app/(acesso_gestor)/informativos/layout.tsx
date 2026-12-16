import { MenuGestor } from "@/components/gestor/MenuGestor";
import { SessaoGestor } from "../sessao-gestor";

export default function InformativosLayout({ children }: LayoutProps<"/informativos">) {
  return (
    <SessaoGestor>
      <div className="flex min-h-dvh flex-col bg-canvas text-black">
        <MenuGestor ativo="informativos" />
        <main className="flex min-w-0 flex-1 justify-center px-4 py-8 md:px-8">
          {children}
        </main>
      </div>
    </SessaoGestor>
  );
}
