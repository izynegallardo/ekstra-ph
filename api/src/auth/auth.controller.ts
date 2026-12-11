import {
  Controller,
  Get,
  Post,
  Body,
  Request,
  Response,
  HttpCode,
  HttpStatus,
} from '@nestjs/common'
import { AuthService } from './auth.service.js'
import { CreateAuthDto } from './dto/create-auth.dto.js'
import { LoginAuthDto } from './dto/login-auth.dto.js'
import { Public } from './decorators/public.decorator.js'
import type { Response as ExpressResponse, CookieOptions } from 'express'

export const ACCESS_TOKEN_COOKIE_NAME = 'ekstra_access_token'
const SEVEN_DAYS_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000
const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: SEVEN_DAYS_IN_MILLISECONDS,
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post()
  async create(
    @Body() createAuthDto: CreateAuthDto,
    @Response({ passthrough: true }) response: ExpressResponse,
  ) {
    const result = await this.authService.create(createAuthDto)
    response.cookie(
      ACCESS_TOKEN_COOKIE_NAME,
      result.accessToken,
      AUTH_COOKIE_OPTIONS,
    )
    return result
  }

  @Public()
  @Post('login')
  async login(
    @Body() loginAuthDto: LoginAuthDto,
    @Response({ passthrough: true }) response: ExpressResponse,
  ) {
    const result = await this.authService.login(loginAuthDto)
    response.cookie(
      ACCESS_TOKEN_COOKIE_NAME,
      result.accessToken,
      AUTH_COOKIE_OPTIONS,
    )
    return result
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Response({ passthrough: true }) response: ExpressResponse) {
    response.clearCookie(ACCESS_TOKEN_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    })
  }

  @Get('me')
  findProfile(@Request() request: any) {
    return request.user
  }
}
