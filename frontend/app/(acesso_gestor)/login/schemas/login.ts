import { z } from "zod";
import { emailSchema } from "./email";

export const loginSchema = z.object({
  email: emailSchema,
  senha: z.string().trim().min(1, "Informe a senha."),
  lembrar: z.boolean(),
});

export type LoginForm = z.infer<typeof loginSchema>;
