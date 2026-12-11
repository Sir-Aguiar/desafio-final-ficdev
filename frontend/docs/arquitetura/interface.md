# Interface

Siga `frontend/.claude/skills/mti-ui/SKILL.md`.

- Roboto, português, `lang="pt-BR"`.
- Fundo `#FAFAFA`, papel branco, ação `#0048B6`, erro `#D32F2F`, raio de 4 px.
- Ritmo de 8 px: `gap-2`, `gap-4`, `gap-6`.
- Uma ação primária preenchida por faixa. Cancelar é texto ou contorno.
- A marca do governo é a imagem oficial. Não recrie o logotipo em texto.

No Figma, o frame da tela é 1280×832. No frontend, a mesma tela encolhe: cartão com `w-full` e largura máxima, página com respiro lateral, modal com margem e largura máxima.

## Estados visíveis

Toda ação que espera resposta mostra carregamento, sucesso e erro. O erro pinta a mensagem e a borda do campo. Não deixe só o botão desabilitado sem texto.

O diálogo do atendimento, quando for desenhado, é texto. A fala do cidadão fica à direita e a resposta à esquerda, sem bloco sólido. Azul, botão e cartão entram só em link, ação ou conteúdo renderizado, como serviço e protocolo.

## O que não fazer

- Não voltar para Geist, Arial ou tema escuro automático.
- Não criar outro botão com outra altura, outro raio ou outro azul.
- Não trocar o rótulo visível por placeholder.
- Não usar a rampa roxa como cor de ação.
