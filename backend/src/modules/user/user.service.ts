import { Inject, Injectable } from '@nestjs/common';
import { GetUsersQueryDto } from './dto/get-users-query.dto.js';
import { UserRepository } from './repositories/user.repository.js';

@Injectable()
export class UserService {
  constructor(@Inject(UserRepository) private readonly users: UserRepository) {}

  async listar(query: GetUsersQueryDto) {
    const { usuarios, total } = await this.users.consultarPagina(query);
    return {
      usuarios: usuarios.map(({ id, nome, email, ativo, criadoEm }) => ({
        id,
        nome,
        email,
        ativo,
        criadoEm,
      })),
      total,
    };
  }
}
