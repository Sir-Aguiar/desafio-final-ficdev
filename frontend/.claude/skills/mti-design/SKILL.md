---
name: mti-design
description: >-
  Projeta telas do SES-MT com o design system da MTI copiado no Figma,
  em Roboto, azul #0048B6, raio de 4 px e ritmo de 8 px. Use ao desenhar,
  revisar ou especificar interface, página, formulário, fluxo ou layout
  deste projeto, no Figma ou no frontend.
---

# MTI Design

Projeta telas com o design system da MTI que está na página `Marca e componentes` do arquivo Figma SES-MT (`gKf1pHGQaLWBd6AKqRg85m`). Os tokens estão em [DESIGN.md](DESIGN.md).

Não edite os frames copiados da MTI nem os pixels das logos. Componha telas novas a partir deles.

## Antes de desenhar

1. Leia [DESIGN.md](DESIGN.md).
2. No Figma, use a página `Marca e componentes`. A seção `Logos do Governo de Mato Grosso` é a única fonte de marca. A SES não tem logotipo próprio.
3. Escreva a intenção da tela em uma frase: quem faz o quê, e qual é a ação principal.

## Como a página se organiza

Toda tela usa o mesmo esqueleto. O que muda é o miolo.

1. Fundo `background.default` (`#FAFAFA`).
2. `App Bar` com a logo oficial, não um wordmark desenhado de novo.
3. Conteúdo numa coluna. Grupos de campos e blocos de leitura ficam em `Paper` branco, raio 4, padding 16 ou 24.
4. Título da página em `h5` ou `h6`. Texto corrido em `body1`. Apoio em 12.
5. Uma ação primária por tela: `Button` contained, `#0048B6`, altura 36. Hover `#00327F`.
6. Voltar ou cancelar: `Button` outlined. Ação discreta: `Button` text.
7. Espaço entre blocos: 24. Espaço entre campos: 16. Ritmo de 8.

Formulário, de cima para baixo: rótulo, controle, texto de apoio. Lista longa vira `Select`. Escolha única vira `Radio`. Escolha múltipla vira `Checkbox`. Erro usa `#D32F2F` no texto de apoio e na borda, com a mensagem dizendo o que corrigir.

Lista, detalhe, vazio e confirmação usam o mesmo esqueleto. Vazio e erro usam `Alert` ou um `Paper` curto, mais uma ação. Não invente um layout paralelo para esses estados.

## O que fazer

- Reusar o frame do arquivo quando o componente existir. Os nomes estão em [DESIGN.md](DESIGN.md).
- Mostrar os estados que a tela usa: default, hover, focus-visible, disabled, error.
- Escrever rótulos em português, curtos e específicos. "Continuar" só serve se o destino for óbvio; prefira o verbo da ação.
- Deixar o texto longo quebrar. Não cortar rótulo.

## O que não fazer

- Não criar outro botão, campo ou paleta ao lado da MTI.
- Não usar a rampa roxa do arquivo como cor de ação.
- Não usar `h1` de 96 px como título de produto.
- Não redesenhar a marca do governo nem trocar a cor dela.
- Não editar o componente-fonte para resolver uma tela. Ajuste a instância ou a tela nova.
- Não colocar duas ações contained na mesma faixa.

## Como entregar

Ao projetar uma tela, responda nesta ordem:

- Intenção, em uma frase.
- Regiões: barra, conteúdo, ação.
- Componentes do arquivo usados, com variante e estado.
- Textos visíveis na tela.
- O que ficou de fora de propósito.

No Figma, a tela nova fica fora dos frames da MTI e fora da seção de logos. No código, os mesmos tokens e a mesma hierarquia.

## Revisão

- A ação principal é a única contained e usa `#0048B6`.
- Fundo, paper, texto e erro batem com [DESIGN.md](DESIGN.md).
- Campos têm rótulo. Erro diz como corrigir.
- A marca veio da seção de logos.
- Nenhum frame da MTI foi alterado.
