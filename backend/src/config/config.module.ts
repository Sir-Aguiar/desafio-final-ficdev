import { Global, Module } from '@nestjs/common';
import { EnvService } from './env.service.js';

function carregarArquivoDeAmbiente() {
  try {
    process.loadEnvFile();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

carregarArquivoDeAmbiente();

@Global()
@Module({
  providers: [EnvService],
  exports: [EnvService],
})
export class ConfigModule {}
