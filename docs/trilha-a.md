# Trilha A: selos de status nas tabelas do gestor (RF-GP-01 a 04)

- `frontend/components/gestor/status.ts`: mapa único dos 10 estados de `Situacao` (rótulo, ícone, cores AA), triagem Viável/Não viável e "Reprovada" (EM_CORRECAO com situação "Reprovado").
- `frontend/components/gestor/SeloDeStatus.tsx`: selo com ícone SVG e texto.
- Tabelas de manifestações e solicitações usam o selo; triagem vira segundo selo. `solicitacoes/acesso.ts` passa a ler `estado` e `resultadoTriagem` da API.
- Testes: `frontend/tests/status.test.mjs` (cobertura dos 10 estados, contraste >= 4,5, reprovada).

Fora do escopo (pendente): legenda (RF-GP-05), filtro por lista (RF-GP-06), selo "Pré-veredito incompleto", tela de detalhe.
O `npm test` do Node local não roda `.ts`; os testes foram validados transpilando `status.ts` com o `typescript`.
