---
name: MTI
colors:
  primary: "#0048B6"
  primaryDark: "#00327F"
  primaryLight: "#336CC4"
  error: "#D32F2F"
  warning: "#ED6C02"
  success: "#2E7D32"
  info: "#2B5DC6"
  textPrimary: "#000000"
  textSecondary: "#646464"
  background: "#FAFAFA"
  paper: "#FFFFFF"
  dark: "#121212"
  snackbar: "#323232"
  rating: "#FFB400"
typography:
  fontFamily: "Roboto"
  h1: "96 / Light"
  h2: "60 / Light"
  h3: "48 / Regular"
  h4: "34"
  h5: "24 / Regular"
  h6: "20 / Medium"
  subtitle1: "16"
  body1: "16"
  buttonLarge: "15"
  buttonSmall: "13"
  caption: "12"
rounded:
  control: 4px
spacing:
  unit: 8px
  scale: "8/16/24/32"
components:
  buttonHeight: 36px
---

## Overview

Design system da MTI copiado para a página `Marca e componentes` do arquivo Figma SES-MT (`gKf1pHGQaLWBd6AKqRg85m`). É um kit Material com o tema do estado. A ação principal é o azul `#0048B6`. A interface usa Roboto, raio de 4 px e ritmo de 8 px.

A marca institucional do governo não se redesenha aqui. As logos oficiais estão na seção `Logos do Governo de Mato Grosso`, na mesma página.

## Colors

- **Primary / main (`#0048B6`):** botão contido, ação principal, controle selecionado.
- **Primary / dark (`#00327F`):** hover da ação principal.
- **Primary / light (`#336CC4`):** apoio do azul, não substitui o main.
- **Error (`#D32F2F`):** erro de campo, alerta de falha.
- **Warning (`#ED6C02`):** alerta de atenção.
- **Success (`#2E7D32`):** confirmação.
- **Info (`#2B5DC6`):** informação neutra. Não usar no lugar do botão primário.
- **Text primary (`#000000`) e secondary (`#646464`):** texto e apoio.
- **Background default (`#FAFAFA`) e paper (`#FFFFFF`):** fundo da página e superfície de conteúdo.
- **Dark (`#121212`):** superfície do tema escuro, quando a tela pedir dark.
- **Snackbar (`#323232`):** fundo de snackbar.

Há uma rampa roxa no arquivo. Ela não é a cor de ação. Ação continua no primary.

## Typography

A escala do arquivo é a do Material, em Roboto. Em tela de produto, o título da página é `h5` (24) ou `h6` (20). `h1` a `h4` são a escala do espécime, grandes demais para o miolo de um sistema interno.

- Corpo: `body1`, 16.
- Botão: 15 no large, 13 no small. Peso Medium.
- Apoio, legenda e overline: 12 ou 10.

Uni Neue é a fonte da marca impressa do governo. Não recriar o logotipo com ela. Usar o arquivo da seção de logos.

## Shape and spacing

- Raio dos controles: 4 px.
- Botão contido, outlined e text: altura 36 px.
- Espaçamento em múltiplos de 8: 8, 16, 24, 32.
- Padding interno de superfície: 16 ou 24.

## Componentes no arquivo

Usar os frames já copiados. Não desenhar um controle paralelo se o frame existir.

Ação: `Button`, `Button Group`, `Icon Button`, `Floating Action Button`.

Entrada: `Text Field`, `Select`, `Multiline`, `Autocomplete`, `Checkbox`, `Radio`, `Switch`, `Slider`.

Estrutura: `App Bar`, `Drawer`, `Paper`, `Card`, `Divider`, `Tabs`, `Breadcrumbs`, `Stepper`, `List`, `Table`, `Pagination`.

Feedback: `Alert`, `Dialog`, `Snackbar`, `Progress`, `Skeleton`, `Tooltip`, `Backdrop`.

O conjunto mínimo de uma tela de formulário é `App Bar`, `Paper`, `Text Field`, `Select`, `Radio` ou `Checkbox`, e `Button`.
