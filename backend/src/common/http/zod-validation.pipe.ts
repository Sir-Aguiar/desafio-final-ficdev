import {
  type ArgumentMetadata,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';
import type { z } from 'zod';
import { ApplicationError } from '../errors/application-error.js';

export function createZodDto<Schema extends z.ZodType>(schema: Schema) {
  return class {
    static readonly zodSchema = schema;
  } as { new (): z.output<Schema>; readonly zodSchema: Schema };
}

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, { metatype }: ArgumentMetadata): unknown {
    if (!metatype || !('zodSchema' in metatype)) return value;

    const schema = metatype.zodSchema as z.ZodType;
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new ApplicationError(400, parsed.error.issues[0].message);
    }
    return parsed.data;
  }
}
