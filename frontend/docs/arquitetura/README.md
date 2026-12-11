# Arquitetura do frontend

O frontend é Next.js (App Router). A tela de um ator fica no grupo de rotas desse ator. O que só aquela rota usa fica dentro dela.

A interface segue o design system da MTI. A referência visual é `frontend/.claude/skills/mti-ui/SKILL.md`.

## Árvore

```
frontend/
  app/
    layout.tsx
    (acesso_gestor)/
      <rota>/
        page.tsx
        formulario.tsx          # só se a página tiver formulário no cliente
        acesso.ts                # única porta de saída para a API desta rota
        schemas/
          <formulario>.ts
        modal/
          <nome>.tsx             # modal usado só por esta página
  components/
    rhf/                         # TextField, Select e CheckBox ligados ao React Hook Form
    theme/                       # tema do Material UI
  docs/arquitetura/
```

O grupo `(acesso_gestor)` não entra na URL. A entrada do gestor é `/login`.

## O que fica na rota

- Schema Zod, tipo inferido e mensagem de validação.
- Modal aberto por aquela página.
- Função que chama a API daquela operação (`acesso.ts`).
- Estado de carregamento, sucesso e erro daquela tela.

Não crie `schemas/` ou `modal/` na raiz do frontend. Não mova o schema de uma rota para `components/`.

## O que é compartilhado

- `components/rhf/` envelopa o Material UI. A tela não monta `Controller` de novo.
- `components/theme/` guarda a cor `#0048B6`, o raio de 4 px e a Roboto.
- Token visual novo entra no tema e em `app/globals.css`, não num arquivo solto da rota.

## Vocabulário

No acervo, o campo é **serviço**. Não use "área".

## Documentos

- [Formulários](formularios.md)
- [Interface](interface.md)
