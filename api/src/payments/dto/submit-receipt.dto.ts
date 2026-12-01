import { IsInt, IsOptional, IsString, IsUrl, Min } from 'class-validator'

export class SubmitReceiptDto {
  @IsUrl({ require_tld: false })
  receiptUrl: string

  @IsInt()
  @Min(0)
  itemReceiptCentavos: number

  @IsString()
  @IsOptional()
  note?: string
}
