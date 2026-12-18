import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { CifraCpf } from './cifra-cpf.js';
import { mascaraDoCpf, normalizarCpf } from './cpf.js';
import { TitularRepository } from './repositories/titular.repository.js';

export type TitularRef = { ref: string; mascara: string };

/**
 * Único ponto do backend que toca no CPF. Nenhum método devolve o número: só a
 * referência do titular e a máscara `***.***.***-NN`.
 */
@Injectable()
export class TitularService {
  constructor(
    @Inject(TitularRepository) private readonly titulares: TitularRepository,
    @Inject(CifraCpf) private readonly cifra: CifraCpf,
  ) {}

  /** CPF com ou sem pontuação. Acha o titular pelo hash ou cria; 422 se os dígitos não conferem. */
  async obterOuCriar(cpf: string): Promise<TitularRef> {
    const digitos = normalizarCpf(cpf);
    if (!digitos) throw new ApplicationError(422, 'CPF inválido.');
    const { cifrado, chaveVersao } = this.cifra.cifrar(digitos);
    const titular = await this.titulares.obterOuCriar({
      cpfHash: this.cifra.hash(digitos),
      cpfCifrado: cifrado,
      chaveVersao,
    });
    return { ref: titular.id, mascara: mascaraDoCpf(digitos) };
  }

  /** Só busca; não cria. `null` se o CPF é inválido ou não existe. */
  async buscarPorCpf(cpf: string): Promise<TitularRef | null> {
    const digitos = normalizarCpf(cpf);
    if (!digitos) return null;
    const titular = await this.titulares.buscarPorHash(
      this.cifra.hash(digitos),
    );
    return titular ? { ref: titular.id, mascara: mascaraDoCpf(digitos) } : null;
  }

  /** Máscara de um titular já gravado (decifra só para tirar os dois últimos dígitos). */
  async mascaraDe(ref: string): Promise<string | null> {
    const titular = await this.titulares.buscarPorId(ref);
    if (!titular) return null;
    return mascaraDoCpf(
      this.cifra.decifrar(titular.cpfCifrado, titular.chaveVersao),
    );
  }
}
