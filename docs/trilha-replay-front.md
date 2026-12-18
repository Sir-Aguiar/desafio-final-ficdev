# Trilha Replay, frontend (fases 2 e 3)

Branch `feat/replay-front`. Contrato do backend (`docs/trilha-replay-backend.md`) ainda não existia na entrega: tipos definidos a partir de F-89/F-90 e catálogo simulado.

## Entregue
- F-91: `/replay` lista com filtros (período, canal, resultado), paginação, estados "Com trilha", "Sem trilha" e "Sem trilha por sigilo" (sem passos). Item "Replay" no `MenuGestor`.
- F-92: linha do tempo clicável (horário America/Cuiaba, nó, macroetapa, decisão, motor, resultado; marca textual para falha/tentativa), painel de detalhe do passo com tokens, modelo e custo (números).
- F-93: passos gerais por macroetapa (expansível), recalculados dos passos; alterna sem recarregar e mantém a posição.
- F-94/F-95: esqueleto completo em SVG (`components/replay/Diagrama.tsx`); nó/ligação usados acendem; energia animada só sem `prefers-reduced-motion`; play/pausa, anterior/próximo, reiniciar, velocidade 0,5/1/2/4x, loop; teclado (Espaço, setas, Home); anúncio `aria-live`; sempre inicia pausado. Diagrama oculto abaixo de 1280 px (linha do tempo substitui).
- F-96: visão "Caminho completo" (nº de vezes e ordem por nó, vezes por ligação).
- F-97: `/replay/mapa` com período (1 a 12 meses), canal, resultado; espessura e números; "Poucos dados" com menos de 5 atendimentos; tokens e custo agregados; tabela textual.
- F-98 (Could): não feito.

## Arquivos
`frontend/app/(acesso_gestor)/replay/**` (acesso.ts, lista.tsx, detalhe.tsx, mapa-acumulado.tsx, layout, pages), `frontend/components/replay/**` (tipos, fluxo, simulado, Diagrama, Player, LinhaDoTempo, DetalheDoPasso, PassosGerais), `frontend/components/gestor/MenuGestor.tsx`, `frontend/tests/replay.test.mjs`, `frontend/tsconfig.json` (`allowImportingTsExtensions`, para os testes em .ts).

## Contrato
Alinhado a `docs/trilha-replay-backend.md` e `trilha.tipos.ts` (branch feat/replay-trilha, c8b7896): tipos em `components/replay/tipos.ts`; rotas `GET /painel/replay/atendimentos` (filtros inicio, fim, canal, fluxo, desfecho, estado, comFalha, protocolo), `/atendimentos/:ref?de&limite` (pagina por `proximo`), `/catalogo?versao`. Nós não instrumentados aparecem esmaecidos e nunca acendem. `ref` usado é `atendimentoRef` (UUID); a tela mostra `refCurta`.

## Dados simulados e mapa
- `NEXT_PUBLIC_REPLAY_SIMULADO=1` usa `components/replay/simulado.ts` (passos e lista fictícios; catálogo é cópia do real em `catalogo-exemplo.json`).
- `GET /painel/replay/mapa` ainda não existe: a tela mostra "Mapa ainda não disponível" no 404. O formato do mapa (`Mapa` em tipos.ts) é suposição.

## Testar manualmente
`NEXT_PUBLIC_REPLAY_SIMULADO=1 npm run dev`, login de gestor, menu Replay. Abrir a1b2c3d4 (WhatsApp, falha e tentativa), e5f6a7b8 (Web), 99aa11bb (sigilo), 00cc22dd (sem trilha). Testar teclado e reduzir movimento no SO.

## Verificações
tsc sem erros; eslint sem erros; `next build` ok; testes de utilitários (7) passam transpilando com `typescript` (`npm test` falha neste Node por ERR_NO_TYPESCRIPT, também nos testes antigos).

## Pendências
Formato e filtros do mapa (F-97) quando a rota existir; link para protocolo só como texto (API não traz id navegável confirmado); link de auditoria do mesmo atendimento (F-93) sem chave definida; encerrar a tela ao expirar sessão está coberto pelo redirecionamento no 401; teste de componente de teclado (F-99 front) não automatizado; F-98.
