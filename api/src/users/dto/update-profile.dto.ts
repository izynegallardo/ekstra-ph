import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator'

export class UpdateProfileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @IsOptional()
  firstName?: string

  @IsString()
  @MaxLength(60)
  @IsOptional()
  middleName?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @IsOptional()
  lastName?: string

  @IsString()
  @MaxLength(20)
  @IsOptional()
  suffix?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @IsOptional()
  primaryBarangay?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @IsOptional()
  primaryCity?: string

  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsOptional()
  qrCodeUrl?: string

  @IsString()
  @Matches(/^(\+63|0)9\d{9}$/, {
    message:
      'payoutPhone must be a valid Philippine mobile number (e.g. 09171234567 or +639171234567)',
  })
  @IsOptional()
  payoutPhone?: string
}
