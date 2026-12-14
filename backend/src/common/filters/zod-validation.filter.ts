import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError, type ZodIssue } from 'zod';

type IssuePublica = {
  code: string;
  path: Array<string | number>;
  message: string;
};

function caminho(path: ZodIssue['path']): Array<string | number> {
  return path.filter(
    (parte): parte is string | number =>
      typeof parte === 'string' || typeof parte === 'number',
  );
}

function issuesPublicas(erro: ZodError): IssuePublica[] {
  return erro.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((chave) => ({
        code: issue.code,
        path: [chave],
        message: issue.message,
      }));
    }

    return [
      {
        code: issue.code,
        path: caminho(issue.path),
        message: issue.message,
      },
    ];
  });
}

@Catch(ZodValidationException)
export class ZodValidationFilter implements ExceptionFilter {
  catch(exception: ZodValidationException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const erro = exception.getZodError();

    response.status(400).json({
      statusCode: 400,
      message: 'Validation failed',
      errors: erro instanceof ZodError ? issuesPublicas(erro) : [],
    });
  }
}
