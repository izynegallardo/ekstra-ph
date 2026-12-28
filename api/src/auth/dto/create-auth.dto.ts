import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsEmail,
  MinLength,
  MaxLength,
  IsIn,
  IsArray,
  ArrayMaxSize,
  IsNumber,
  Min,
  Max,
  Matches,
} from 'class-validator'
import { Role } from '@prisma/client'

export class CreateAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  firstName: string

  @IsString()
  @MaxLength(60)
  @IsOptional()
  middleName?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  lastName: string

  @IsString()
  @MaxLength(20)
  @IsOptional()
  suffix?: string

  @IsString()
  @Matches(/^(\+63|0)9\d{9}$/, {
    message:
      'phone must be a valid Philippine mobile number (e.g. 09171234567 or +639171234567)',
  })
  phone: string

  @IsEmail()
  @IsOptional()
  email?: string

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string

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

  @IsArray()
  @ArrayMaxSize(1)
  @IsIn([Role.CUSTOMER, Role.WORKER], { each: true })
  @IsOptional()
  roles?: Role[]
}
