import { Injectable } from '@nestjs/common';
import { validateEnv, type Env } from './env.schema.js';

@Injectable()
export class EnvService {
  private readonly env: Env;

  constructor() {
    this.env = validateEnv(process.env);
  }

  get<K extends keyof Env>(key: K): Env[K] {
    return this.env[key];
  }
}
