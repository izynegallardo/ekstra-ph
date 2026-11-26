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
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto.js';
import { SubmitKycDto } from './dto/submit-kyc.dto.js';
import { SwitchRoleDto } from './dto/switch-role.dto.js';
import { ToggleOnlineDto } from './dto/toggle-online.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
  };
}

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Get('me')
  getProfile(@Request() request: AuthenticatedRequest) {
    return this.usersService.getProfile(request.user.id);
  }

  @Patch('me')
  updateProfile(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(request.user.id, dto);
  }

  @Patch('me/online')
  toggleOnline(
    @Request() request: AuthenticatedRequest,
    @Body() dto: ToggleOnlineDto,
  ) {
    return this.usersService.toggleOnline(request.user.id, dto.isOnline);
  }

  @Patch('me/role')
  switchRole(
    @Request() request: AuthenticatedRequest,
    @Body() dto: SwitchRoleDto,
  ) {
    return this.usersService.switchRole(request.user.id, dto.role);
  }

  @Get('me/addresses')
  listAddresses(@Request() request: AuthenticatedRequest) {
    return this.usersService.listAddresses(request.user.id);
  }

  @Post('me/addresses')
  createAddress(
    @Request() request: AuthenticatedRequest,
    @Body() dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(request.user.id, dto);
  }

  @Patch('me/addresses/:addressId')
  updateAddress(
    @Request() request: AuthenticatedRequest,
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.usersService.updateAddress(request.user.id, addressId, dto);
  }

  @Delete('me/addresses/:addressId')
  deleteAddress(
    @Request() request: AuthenticatedRequest,
    @Param('addressId', ParseUUIDPipe) addressId: string,
  ) {
    return this.usersService.deleteAddress(request.user.id, addressId);
  }

  @Post('me/kyc/upload-url')
  getKycUploadUrls(@Request() request: AuthenticatedRequest) {
    return this.usersService.generateKycUploadUrls(request.user.id);
  }

  @Post('me/kyc')
  submitKyc(@Request() request: AuthenticatedRequest, @Body() dto: SubmitKycDto) {
    return this.usersService.submitKyc(request.user.id, dto);
  }
}
