import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js'
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto.js'
import { SubmitKycDto } from './dto/submit-kyc.dto.js'
import { UpdateRoleDto } from './dto/update-role.dto.js'
import { UpdateOnlineStatusDto } from './dto/update-online-status.dto.js'
import { UpdateProfileDto } from './dto/update-profile.dto.js'
import { UsersService } from './users.service.js'

interface AuthenticatedRequest {
  user: {
    id: string
  }
}

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('me/kyc/upload-url')
  getKycUploadUrls(@Request() request: AuthenticatedRequest) {
    return this.usersService.generateKycUploadUrls(request.user.id)
  }

  @Post('me/kyc')
  submitKyc(
    @Request() request: AuthenticatedRequest,
    @Body() dto: SubmitKycDto,
  ) {
    return this.usersService.submitKyc(request.user.id, dto)
  }

  @Post('me/addresses')
  createAddress(
    @Request() request: AuthenticatedRequest,
    @Body() dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(request.user.id, dto)
  }

  @Get('me/addresses')
  findAddresses(@Request() request: AuthenticatedRequest) {
    return this.usersService.findAddresses(request.user.id)
  }

  @Get('me')
  findProfile(@Request() request: AuthenticatedRequest) {
    return this.usersService.findProfile(request.user.id)
  }

  @Patch('me/online')
  updateOnlineStatus(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UpdateOnlineStatusDto,
  ) {
    return this.usersService.updateOnlineStatus(request.user.id, dto.isOnline)
  }

  @Patch('me/role')
  updateRole(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.usersService.updateRole(request.user.id, dto.role)
  }

  @Patch('me/addresses/:addressId')
  updateAddress(
    @Request() request: AuthenticatedRequest,
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.usersService.updateAddress(request.user.id, addressId, dto)
  }

  @Patch('me')
  updateProfile(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(request.user.id, dto)
  }

  @Delete('me/addresses/:addressId')
  deleteAddress(
    @Request() request: AuthenticatedRequest,
    @Param('addressId', ParseUUIDPipe) addressId: string,
  ) {
    return this.usersService.deleteAddress(request.user.id, addressId)
  }
}
