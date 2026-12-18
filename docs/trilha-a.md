# Trilha A: selos de status nas tabelas do gestor (RF-GP-01 a 04)

- `frontend/components/gestor/status.ts`: mapa único dos 10 estados de `Situacao` (rótulo, ícone, cores AA), triagem Viável/Não viável e "Reprovada" (EM_CORRECAO com situação "Reprovado").
- `frontend/components/gestor/SeloDeStatus.tsx`: selo com ícone SVG e texto.
- Tabelas de manifestações e solicitações usam o selo; triagem vira segundo selo. `solicitacoes/acesso.ts` passa a ler `estado` e `resultadoTriagem` da API.
- Testes: `frontend/tests/status.test.mjs` (cobertura dos 10 estados, contraste >= 4,5, reprovada).

Complemento:
- `LegendaDeStatus` (RF-GP-05) acima de cada tabela; filtro "Situação" em lista (10 estados mais Reprovada) nas duas listas (RF-GP-06); selos na tela de detalhe (RF-GP-02).
- `SeloIncompleto` lê `informacoesIncompletas?: boolean` (contrato da trilha B); não ligado à API.
- API verificada: `GET painel/itens` já devolve `estado` e `resultadoTriagem` (`ItemResumo`, `backend/src/modules/item/item.types.ts`). Nada falta no backend para os selos.
- Falta para a trilha B: campo `informacoesIncompletas` (boolean) em `ItemResumo`/`ItemDetalhe`.
- `npm test` do Node local não roda `.ts`; testes validados transpilando `status.ts` com `typescript`.
