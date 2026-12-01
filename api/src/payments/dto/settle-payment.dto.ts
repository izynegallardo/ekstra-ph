import { IsBoolean, IsOptional, IsString } from 'class-validator'

export class SettlePaymentDto {
  @IsString()
  @IsOptional()
  referenceNote?: string
}

export class RefundPaymentDto {
  @IsBoolean()
  @IsOptional()
  freezeOnly?: boolean

  @IsString()
  @IsOptional()
  reason?: string
}
