import { Controller, Get, Post, Body, Request, UseGuards } from '@nestjs/common'
import { AuthService } from './auth.service.js'
import { CreateAuthDto } from './dto/create-auth.dto.js'
import { LoginAuthDto } from './dto/login-auth.dto.js'
import { Public } from './decorators/public.decorator.js'

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post()
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto)
  }

  @Public()
  @Post('login')
  login(@Body() loginAuthDto: LoginAuthDto) {
    return this.authService.login(loginAuthDto)
  }

  @Get('me')
  findProfile(@Request() request: any) {
    return request.user
  }
}
