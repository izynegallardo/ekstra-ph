import { IsBoolean, IsNotEmpty, IsOptional, IsUrl } from 'class-validator';

export class SubmitKycDto {
  @IsUrl({ require_tld: false })
  @IsNotEmpty()
  govIdUrl: string;

  @IsUrl({ require_tld: false })
  @IsNotEmpty()
  selfieUrl: string;

  /**
   * Optional dev/demo flag to immediately mark KYC as VERIFIED
   * instead of PENDING (ignored in production).
   */
  @IsBoolean()
  @IsOptional()
  autoVerify?: boolean;
}
