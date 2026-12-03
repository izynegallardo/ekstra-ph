import { IsBoolean, IsNotEmpty, IsOptional, IsUrl } from 'class-validator'

export class SubmitKycDto {
  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsNotEmpty()
  govIdUrl: string

  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsNotEmpty()
  selfieUrl: string

  /**
   * Optional dev/demo flag to immediately mark KYC as VERIFIED
   * instead of PENDING (requires ALLOW_DEMO_KYC_AUTOVERIFY=true outside production).
   */
  @IsBoolean()
  @IsOptional()
  autoVerify?: boolean
}
