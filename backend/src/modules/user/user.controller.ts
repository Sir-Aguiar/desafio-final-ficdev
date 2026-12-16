import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginate } from '../../common/pagination/pagination.types.js';
import { GetUsersQueryDto } from './dto/get-users-query.dto.js';
import { UserService } from './user.service.js';

@ApiTags('Usuários')
@ApiBearerAuth('bearer')
@Controller('user')
export class UserController {
  constructor(@Inject(UserService) private readonly users: UserService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consulta usuários internos, sem administrar acessos',
  })
  async listar(@Query() query: GetUsersQueryDto) {
    const { usuarios, total } = await this.users.listar(query);
    return paginate(usuarios, total, query);
  }
}
