BEGIN;
SET LOCAL ROLE ficdev_app_owner;

-- O processo 5 tem complementação aberta. O processo 22 teve complementação resolvida.
DO $$
BEGIN
    IF (
        SELECT count(*) FROM operacao."PendenciaProcesso"
        WHERE id IN ('c5036f35-ddc3-8636-8205-6581a4f18d67', '2b6cc47b-89b6-818b-80e1-81d7031cb931')
    ) <> 2 THEN
        RAISE EXCEPTION 'Carregue o seed fictício do KEV-02 antes desta massa de demonstração';
    END IF;
END;
$$;

INSERT INTO operacao."RequisitoDocumental" (id, "servicoId", codigo, nome, obrigatorio)
SELECT '3e389da4-e388-851e-88b0-a7dc31bc1201', id,
       'DEMO_KEV12', 'Documento fictício para demonstração', false
FROM operacao."Servico"
WHERE codigo = 'SES01'
ON CONFLICT ("servicoId", codigo) DO NOTHING;

INSERT INTO operacao."PendenciaProcesso" (
    id, "processoId", tipo, "requisitoId", "revisaoAbertura", "revisaoResolucao", "abertaEm", "resolvidaEm"
)
SELECT f.id, pe."processoId", f.tipo, r.id, pe."revisaoAbertura", pe."revisaoResolucao",
       pe."abertaEm", pe."resolvidaEm"
FROM (VALUES
    ('c5036f35-ddc3-8636-8205-6581a4f18d67'::uuid, '3e389da4-e388-851e-88b0-a7dc31bc1202'::uuid, 'DOCUMENTO_AUSENTE'::operacao."TipoPendencia"),
    ('2b6cc47b-89b6-818b-80e1-81d7031cb931'::uuid, '3e389da4-e388-851e-88b0-a7dc31bc1203'::uuid, 'DOCUMENTO_ILEGIVEL'::operacao."TipoPendencia")
) AS f(pendencia_seed_id, id, tipo)
JOIN operacao."PendenciaProcesso" pe ON pe.id = f.pendencia_seed_id
JOIN operacao."Processo" p ON p.id = pe."processoId"
JOIN operacao."ServicoCategoria" sc ON sc.id = p."servicoCategoriaId"
JOIN operacao."RequisitoDocumental" r ON r."servicoId" = sc."servicoId" AND r.codigo = 'DEMO_KEV12'
ON CONFLICT (id) DO NOTHING;

COMMIT;
