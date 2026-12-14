import { MenuGestor } from "@/components/gestor/MenuGestor";

export default function AuditoriaLayout({ children }: LayoutProps<"/auditoria">) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-black">
      <MenuGestor ativo="auditoria" />
      <main className="flex min-w-0 flex-1 justify-center px-4 py-8 md:px-8">
        {children}
      </main>
    </div>
  );
}
