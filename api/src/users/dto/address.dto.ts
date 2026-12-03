import { PartialType } from '@nestjs/mapped-types'
import { AddressType } from '@prisma/client'
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'

export class CreateAddressDto {
  @IsString()
  @IsOptional()
  label?: string

  @IsEnum(AddressType)
  @IsOptional()
  type?: AddressType

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean

  @IsString()
  @IsOptional()
  house_number?: string

  @IsString()
  @IsOptional()
  street?: string

  @IsString()
  @IsNotEmpty()
  barangay: string

  @IsString()
  @IsNotEmpty()
  city: string

  @IsString()
  @IsOptional()
  province?: string

  @IsString()
  @IsOptional()
  region?: string

  @IsString()
  @IsOptional()
  postalCode?: string

  @IsString()
  @IsOptional()
  landmark?: string

  @IsNumber()
  @Min(-90)
  @Max(90)
  @IsOptional()
  latitude?: number

  @IsNumber()
  @Min(-180)
  @Max(180)
  @IsOptional()
  longitude?: number
}

export class UpdateAddressDto extends PartialType(CreateAddressDto) {}
