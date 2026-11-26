import { IsOptional, IsString, IsUrl, Matches } from 'class-validator';

export class UpdateProfileDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  primaryBarangay?: string;

  @IsString()
  @IsOptional()
  primaryCity?: string;

  @IsUrl({ require_tld: false })
  @IsOptional()
  qrCodeUrl?: string;

  @IsString()
  @Matches(/^(\+63|0)9\d{9}$/, {
    message:
      'payoutPhone must be a valid Philippine mobile number (e.g. 09171234567 or +639171234567)',
  })
  @IsOptional()
  payoutPhone?: string;
}
