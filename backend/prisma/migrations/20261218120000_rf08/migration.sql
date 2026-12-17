BEGIN;
SET LOCAL ROLE ficdev_app_owner;
GRANT USAGE ON SCHEMA analitico TO ficdev_node;
GRANT SELECT ON analitico.vw_atendimentos_semanais, analitico.vw_fluxo_processos_semanal,
 analitico.vw_processos_situacao_atual, analitico.vw_pendencias_semanais,
 analitico.vw_permanencia_setor_semanal, analitico.vw_revisoes_semanais TO ficdev_node;
COMMIT;
