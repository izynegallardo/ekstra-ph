import { IsIn, IsOptional, IsString } from 'class-validator'

export const SUPPORTED_PAYMENT_METHODS = [
  'COD',
  'DIRECT_QR',
  'IN_APP_WALLET',
  'GCASH',
  'MAYA',
  'QRPH',
] as const

export type SupportedPaymentMethod = (typeof SUPPORTED_PAYMENT_METHODS)[number]

export class CreatePaymentDto {
  @IsString()
  @IsIn(SUPPORTED_PAYMENT_METHODS)
  @IsOptional()
  method?: SupportedPaymentMethod
}
