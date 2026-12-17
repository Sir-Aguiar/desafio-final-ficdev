"""Explicit verification inside a Superset instance with the synthetic seed."""
from sqlalchemy import text
from superset.app import create_app

app = create_app()
with app.app_context():
    from superset import db
    from superset.models.core import Database
    from superset.models.dashboard import Dashboard
    from superset.models.embedded_dashboard import EmbeddedDashboard

    fonte = db.session.query(Database).filter_by(database_name='Saúde Integrada MT — Analítico').one()
    assert db.session.query(Dashboard).count() == 4
    assert db.session.query(EmbeddedDashboard).count() == 4
    with fonte.get_sqla_engine() as engine:
        with engine.connect() as conn:
            assert conn.execute(text('SELECT current_user')).scalar() == 'ficdev_superset_reader'
            assert conn.execute(text('SHOW transaction_read_only')).scalar() == 'on'
            assert not conn.execute(text("SELECT has_schema_privilege(current_user, 'operacao', 'USAGE')")).scalar()
            total = conn.execute(text("SELECT sum(total_atendimentos) FROM analitico.vw_atendimentos_semanais WHERE semana >= DATE '2026-10-19' AND semana < DATE '2026-12-14'")).scalar()
            assert total == 48, total
            for view in [
                'vw_atendimentos_semanais', 'vw_fluxo_processos_semanal',
                'vw_processos_situacao_atual', 'vw_processos_municipio_mensal',
                'vw_pendencias_semanais', 'vw_permanencia_setor_semanal',
                'vw_revisoes_semanais', 'vw_falhas_processamento_semanais',
            ]:
                conn.execute(text('SELECT * FROM analitico.' + view + ' LIMIT 1')).fetchall()
    print('Superset aprovado: quatro dashboards/embeds, oito views, leitor sem escrita/dados operacionais e gabarito de 48 atendimentos.')
