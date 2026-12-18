# Trilha C: frontend do gestor (minuta e pré-veredito)

Branch `feat/gestor-minuta-front` (a partir de `feat/chat-streamlit`, com `feat/gestor-tabelas-status` mesclada). Cobre F-56, F-57 (tela), F-60 e F-61 (tela). F-58 (comparar versões, Should) não foi feita.

## O que foi feito
- Editor de minuta (`app/(acesso_gestor)/manifestacoes/[id]/minuta.tsx`): contentEditable próprio com `execCommand`, sem biblioteca nova (sem licença nem envio a terceiros). Botões: negrito, itálico, título, subtítulo, parágrafo, lista, lista numerada, desfazer e refazer, todos com rótulo e operáveis por teclado. Colagem passa por sanitização. Contador com limite de 20.000 caracteres; acima dele o botão Salvar fica desabilitado.
- Salvar: `PUT /painel/itens/:id/minuta` com `versao` do item; depois usa `itemVersao` e recarrega o item. 409 mostra aviso e botão Recarregar (o texto digitado fica). 422 e 400 mostram a mensagem do servidor.
- Histórico: lista de versões (número, origem, autor, data, publicada), "Ver versão n" (somente leitura, sanitizada) e "Voltar ao original da IA". O botão fica desabilitado, com explicação, quando nenhuma versão tem origem `IA`.
- Pré-veredito (`pre-veredito.tsx`): sugestão, análise, fontes com esfera, aviso em destaque com `SeloIncompleto` e `motivosIncompletosTexto`. O gestor sempre edita veredito e análise. Confirmação por frase ("confirmo aptidão" / "confirmo inaptidão"), comparação sem caixa, acento e espaços extras. Botão desabilitado até a frase bater; NAO_VIAVEL exige justificativa. Trocar o veredito limpa a frase. Resumo do que será confirmado. Mostra quem e quando confirmou. 409 com Recarregar; 422 com a mensagem do servidor.
- Detalhe: o radio de veredito antigo saiu. "Registrar veredito e liberar resposta" usa o veredito confirmado e fica desabilitado sem confirmação (o servidor também recusa).
- Lista de solicitações e de manifestações: `SeloIncompleto` ligado a `informacoesIncompletas`.
- `ErroApi` (com `status`) em `manifestacoes/acesso.ts`; lê `message` do formato `{ statusCode, message }`.

## Arquivos
`components/gestor/minuta-util.ts` (normalização da frase, contador, sanitização), `tests/minuta.test.mjs`, `manifestacoes/[id]/{minuta,pre-veredito,detalhe}.tsx`, `manifestacoes/acesso.ts`, `manifestacoes/lista.tsx`, `solicitacoes/{acesso.ts,lista.tsx}`, `SeloIncompleto.tsx`.

## Como testar
1. Subir backend da trilha B e `npm run dev` no frontend; entrar como gestor.
2. Abrir uma solicitação em /solicitacoes. Editar a minuta, aplicar negrito e lista, Salvar: aparece a versão 2 com origem "gestor".
3. Colar texto de Word: só ficam os marcadores permitidos.
4. Confirmar veredito: digitar "Confirmo APTIDAO " habilita; "confirmo inaptidão" não.
5. Abrir o item em duas abas e salvar nas duas: a segunda mostra o conflito.

## Resultados
- `npx tsc --noEmit` (depois do `next build`, que gera `LayoutProps`/`PageProps`): sem erros.
- `npx eslint`: sem avisos.
- `npx next build`: ok.
- Testes: `npm test` usa `--experimental-strip-types`, que o Node local (v22.22.1) não tem (`ERR_NO_TYPESCRIPT`; vale também para `status.test.mjs`). Transpilei `minuta-util.ts` e `status.ts` com `typescript` para o scratchpad e rodei com `node --test`: 11 passaram, 0 falharam.

## Pendências e riscos
- `execCommand` é obsoleto, mas funciona nos navegadores atuais; trocar por Tiptap/Lexical exigiria dependência nova.
- Sem teste de componente/navegador (não há runner no projeto); o fluxo da tela foi verificado só por tipos, lint e build.
- `salvarTexto` (PUT `/texto`, fontes) ainda envia `item.textoResposta` e o campo antigo tinha `maxLength` 3000; confirmar se o backend aceita HTML maior nesse endpoint.
- "Voltar ao original da IA" fica desabilitado até a IA gravar minuta com origem `IA` (pendência da trilha B).
- Pré-veredito pendente: a tela só informa; não há atualização automática.
- F-58 (comparar versões) não implementada.
