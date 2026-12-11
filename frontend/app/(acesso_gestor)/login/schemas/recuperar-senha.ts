import { z } from "zod";
import { emailSchema } from "./email";

export const recuperarSenhaSchema = z.object({
  email: emailSchema,
});

export type RecuperarSenhaForm = z.infer<typeof recuperarSenhaSchema>;
