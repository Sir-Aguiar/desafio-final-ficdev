# Formulários

Cada formulário tem um schema Zod na pasta `schemas/` da rota. O tipo do formulário é `z.infer<typeof schema>`. O React Hook Form usa `zodResolver(schema)`.

Os campos visíveis são `RHFTextField`, `RHFSelect` e `RHFCheckBox`, importados de `@/components/rhf`. Eles recebem `control`, `name` e `errors`.

## Validação

A mensagem diz como corrigir, em português. E-mail vazio e e-mail inválido são mensagens diferentes.

- Vazio: `Informe o e-mail.`
- Formato: `Informe um e-mail válido, como nome@ses.mt.gov.br.`
- Senha vazia: `Informe a senha.`

O schema compartilhado por dois formulários da mesma rota fica em `schemas/`, como `email.ts`. Não duplique a regra.

```tsx
const form = useForm<LoginForm>({
  resolver: zodResolver(loginSchema),
  defaultValues: { email: "", senha: "" },
  reValidateMode: "onChange",
});
```

O `<form>` leva `noValidate`. Quem valida é o schema.

## Erro, carregamento e sucesso

Os três estados aparecem na tela.

- Erro de schema: o campo fica vermelho e a mensagem fica no próprio campo.
- Erro de API: um alerta vermelho e o campo indicado em `FalhaAcesso.campo`. Sem campo, marque o e-mail e mostre o alerta.
- Carregamento: `loading` no botão que disparou a ação e campos desabilitados.
- Sucesso: um alerta. Não invente navegação para uma tela que não existe.

```tsx
try {
  await solicitarEntrada(dados);
  setSucesso("Entrada aceita.");
} catch (error) {
  const falha = mensagemDaFalha(error);
  setError("root", { message: falha.message });
  setError(falha.campo ?? "email", { message: falha.message });
}
```

`acesso.ts` é o único arquivo da rota que fala com a API. Enquanto o endpoint não existir, a função espera e devolve sucesso, e a falha continua sendo `FalhaAcesso` com mensagem em português. Não chame `fetch` espalhado no componente.

## Modal

O modal da página fica em `modal/`. Ele tem o próprio `useForm` e o próprio schema. O e-mail já digitado no login entra como `defaultValues`. Se não houver e-mail, o campo abre vazio. Cancelar fecha. Confirmar só segue depois do schema.
