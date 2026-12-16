import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { LoginDto, loginSchema } from './dto/login.dto.js';
import { Public } from './guards/jwt-auth.guard.js';

type ApiBodySchema = Extract<
  Parameters<typeof ApiBody>[0],
  { schema: unknown }
>['schema'];

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Autentica um gestor por e-mail e senha' })
  @ApiBody({
    schema: z.toJSONSchema(loginSchema, {
      io: 'input',
      target: 'openapi-3.0',
    }) as ApiBodySchema,
  })
  login(@Body() dados: LoginDto) {
    return this.auth.login(dados);
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Consulta o gestor da sessão atual' })
  me(@CurrentUser() gestor: AuthUser) {
    return gestor;
  }
}
