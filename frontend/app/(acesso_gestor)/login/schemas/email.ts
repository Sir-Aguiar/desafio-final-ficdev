import { z } from "zod";

const emailVazio = "Informe o e-mail.";
const emailInvalido = "Informe um e-mail válido, como nome@ses.mt.gov.br.";

export const emailSchema = z.string().trim().superRefine((value, ctx) => {
  if (!value) {
    ctx.addIssue({ code: "custom", message: emailVazio });
    return;
  }

  if (!z.email().safeParse(value).success) {
    ctx.addIssue({ code: "custom", message: emailInvalido });
  }
});
