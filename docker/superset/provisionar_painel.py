"""Prepara os painéis do SIMT para incorporação (iframe) no sistema.

Roda no serviço superset-init, depois da importação dos painéis. Pode ser
repetido: cria o que falta e atualiza o que já existe.

- Papel "Painel incorporado": perfil de quem vê o painel dentro do sistema.
  Só leitura dos painéis e dos datasets da conexão analítica.
- Papel "Painel serviço" e usuário de serviço: só emite token de convidado
  (e lê o token CSRF necessário para esse pedido).
- Configuração de incorporação dos 4 painéis, com identificador fixo e as
  origens autorizadas a mostrar o painel em iframe.
"""

import os
import uuid

from superset.app import create_app

PAPEL_CONVIDADO = "Painel incorporado"
PAPEL_SERVICO = "Painel serviço"
USUARIO_SERVICO = os.environ.get("SUPERSET_SERVICE_USER", "painel_servico")
CONEXAO = "Saúde Integrada MT — Analítico"
PAINEIS = ["simt-visao-geral", "simt-solicitacoes", "simt-manifestacoes", "simt-orientacoes"]


def id_incorporado(slug: str) -> uuid.UUID:
    # Identificador fixo por painel. O frontend usa o mesmo cálculo.
    return uuid.uuid5(uuid.NAMESPACE_URL, f"simt/{slug}")


def main() -> None:
    senha_servico = os.environ["SUPERSET_SERVICE_PASSWORD"]
    origens = [o.strip() for o in os.environ.get(
        "SUPERSET_EMBED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]

    app = create_app()
    with app.app_context():
        from superset import db, security_manager
        from superset.connectors.sqla.models import SqlaTable
        from superset.models.core import Database
        from superset.models.dashboard import Dashboard
        from superset.models.embedded_dashboard import EmbeddedDashboard

        sm = security_manager

        # Papel de convidado: permissões de leitura do Gamma + acesso aos datasets analíticos.
        convidado = sm.find_role(PAPEL_CONVIDADO) or sm.add_role(PAPEL_CONVIDADO)
        gamma = sm.find_role("Gamma")
        permissoes = set(gamma.permissions) if gamma else set()
        conexao = db.session.query(Database).filter_by(database_name=CONEXAO).one_or_none()
        if conexao is None:
            raise SystemExit(f"Conexão '{CONEXAO}' não encontrada. Importe os painéis antes.")
        for tabela in db.session.query(SqlaTable).filter_by(database_id=conexao.id):
            pvm = sm.add_permission_view_menu("datasource_access", tabela.get_perm())
            permissoes.add(pvm)
        convidado.permissions = sorted(permissoes, key=lambda p: p.id or 0)

        # Papel e usuário de serviço: só emitem token de convidado.
        servico = sm.find_role(PAPEL_SERVICO) or sm.add_role(PAPEL_SERVICO)
        # can_read em SecurityRestApi é exigida para obter o token CSRF antes do pedido.
        servico.permissions = [
            sm.add_permission_view_menu("can_grant_guest_token", "SecurityRestApi"),
            sm.add_permission_view_menu("can_read", "SecurityRestApi"),
        ]
        usuario = sm.find_user(username=USUARIO_SERVICO)
        if usuario is None:
            sm.add_user(USUARIO_SERVICO, "Painel", "Serviço",
                        f"{USUARIO_SERVICO}@localhost", [servico], password=senha_servico)
        else:
            usuario.roles = [servico]
            usuario.active = True
            sm.reset_password(usuario.id, senha_servico)

        # Incorporação dos painéis.
        for slug in PAINEIS:
            painel = db.session.query(Dashboard).filter_by(slug=slug).one_or_none()
            if painel is None:
                raise SystemExit(f"Painel '{slug}' não encontrado. Importe os painéis antes.")
            fixo = id_incorporado(slug)
            for antigo in list(painel.embedded):
                if antigo.uuid != fixo:
                    db.session.delete(antigo)
            atual = db.session.get(EmbeddedDashboard, fixo)
            if atual is None:
                atual = EmbeddedDashboard(uuid=fixo, dashboard_id=painel.id)
                db.session.add(atual)
            atual.allow_domain_list = ",".join(origens)
            print(f"painel {slug}: incorporação {fixo}")

        db.session.commit()
        print(f"papéis '{PAPEL_CONVIDADO}' e '{PAPEL_SERVICO}' e usuário '{USUARIO_SERVICO}': ok")


if __name__ == "__main__":
    main()
