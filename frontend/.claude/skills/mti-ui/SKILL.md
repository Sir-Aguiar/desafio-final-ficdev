---
name: mti-ui
description: >-
  Implementa a interface do SES-MT em Next.js e Tailwind com os tokens da MTI:
  Roboto, azul #0048B6, raio de 4 px e ritmo de 8 px. Use ao programar tela,
  componente, formulário, layout ou estilo deste frontend.
---

# MTI UI

Implementa no `frontend` o mesmo sistema usado no Figma. A referência visual é [DESIGN.md](../mti-design/DESIGN.md). Não invente outra paleta, outro botão ou outra fonte de interface.

Antes da primeira tela, troque o tema do template (Geist, Arial, `#ffffff` / `#171717`) pelos tokens abaixo. `lang` do documento é `pt-BR`.

## Tokens

Em `app/layout.tsx`, carregue Roboto com `next/font/google` na variável `--font-roboto`.

Em `app/globals.css`:

```css
@import "tailwindcss";

@theme inline {
  --font-sans: var(--font-roboto), ui-sans-serif, system-ui, sans-serif;
  --color-primary: #0048b6;
  --color-primary-dark: #00327f;
  --color-primary-light: #336cc4;
  --color-error: #d32f2f;
  --color-warning: #ed6c02;
  --color-success: #2e7d32;
  --color-info: #2b5dc6;
  --color-muted: #646464;
  --color-canvas: #fafafa;
  --color-paper: #ffffff;
  --radius-control: 4px;
}
```

Espaçamento continua o do Tailwind: `2` = 8 px, `4` = 16 px, `6` = 24 px, `8` = 32 px. Não crie outra escala.

## Esqueleto da página

```tsx
<div className="min-h-full bg-canvas text-black">
  <header className="flex h-16 items-center gap-4 bg-primary px-4 text-white">
    {/* logo oficial, não um wordmark desenhado */}
  </header>
  <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-8 py-8">
    <header className="flex flex-col gap-2">
      <h1 className="text-2xl leading-8">Solicitação de exame</h1>
      <p className="text-base leading-6 text-muted">Texto de apoio da página.</p>
    </header>
    <section className="flex flex-col gap-4 rounded-control bg-paper p-6 shadow-sm">
      {/* campos */}
    </section>
  </main>
</div>
```

O título da página é `text-2xl` (24 px) ou `text-xl` (20 px). Não use os tamanhos de espécime (96, 60, 48, 34). Corpo é `text-base`. Apoio é `text-xs` (12 px) em `text-muted`.

Uma ação primária por tela. Cancelar é o botão outlined. Não coloque dois `bg-primary` na mesma faixa.

## Controles

Botão, altura 36 px, raio `--radius-control`, texto 15 px em Medium:

```tsx
<button className="inline-flex h-9 items-center rounded-control bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40">
  Solicitar exame
</button>
```

Outlined: `border border-primary bg-paper text-primary hover:bg-canvas`.

Campo, select, rádio e checkbox são controles nativos. Rótulo visível, ligado por `htmlFor` / `fieldset` + `legend`. Texto de apoio no `id` apontado por `aria-describedby`.

```tsx
<div className="flex flex-col gap-1">
  <label htmlFor="cpf" className="text-base text-black">CPF</label>
  <input
    id="cpf"
    name="cpf"
    aria-invalid={Boolean(error)}
    aria-describedby="cpf-help"
    className="h-14 rounded-control border border-black/25 px-3 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-error"
  />
  <p id="cpf-help" className={error ? "text-xs text-error" : "text-xs text-muted"}>
    {error ?? "Informe um CPF válido, com 11 números."}
  </p>
</div>
```

Select usa o mesmo invólucro. Rádio e checkbox ficam em `fieldset`, com o controle ao lado do rótulo (`gap-2`, 42 px de linha). Grupo de rádio tem uma opção marcada por padrão quando a tela exige escolha.

Erro usa `text-error` e `border-error`, e a frase diz como corrigir. Não use só "inválido".

## Como escrever

Português, rótulo curto e específico. "Continuar" só se o destino estiver óbvio. A marca do governo entra como a imagem oficial, sem recriar o logotipo em texto.

## O que não fazer

- Não manter Geist, Arial nem o tema escuro automático do template nas telas da SES.
- Não usar a rampa roxa como cor de ação.
- Não criar uma biblioteca paralela de botões com outra altura, outro raio ou outro azul.
- Não remover o rótulo visível em favor de placeholder.
- Não adicionar `"use client"` se o controle nativo e um formulário do servidor resolvem a tela.

## Revisão

- Fundo `bg-canvas`, superfície `bg-paper`, ação única `bg-primary`.
- Fonte Roboto e `lang="pt-BR"`.
- Todo campo tem rótulo, foco visível e, se houver erro, mensagem que explica a correção.
- Teclado percorre os controles na ordem da página.
