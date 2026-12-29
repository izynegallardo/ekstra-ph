import { AddressType } from '@prisma/client'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'

export class TaskAddressInputDto {
  @IsString()
  @IsOptional()
  label?: string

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
  landmark?: string

  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number

  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number

  @IsBoolean()
  @IsOptional()
  saveToFavorites?: boolean

  @IsEnum(AddressType)
  @IsOptional()
  type?: AddressType
}

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  title: string

  @IsString()
  @IsNotEmpty()
  description: string

  @IsUUID()
  categoryId: string

  @IsInt()
  @Min(3500) // minimum ₱35.00 (3500 centavos)
  @Max(10_000_000) // maximum ₱100,000.00
  budgetCentavos: number

  @IsInt()
  @Min(0)
  @Max(1_000_000) // maximum ₱10,000.00
  @IsOptional()
  itemBudgetCentavos?: number

  @IsIn(['WORKER_ABONO', 'MERCHANT_DIRECT_QR'])
  @IsOptional()
  pabiliFundingMethod?: 'WORKER_ABONO' | 'MERCHANT_DIRECT_QR'

  @IsIn(['COD', 'DIRECT_QR', 'IN_APP_WALLET'])
  @IsOptional()
  paymentMethod?: 'COD' | 'DIRECT_QR' | 'IN_APP_WALLET'

  // Either reference a saved Address or provide inline address fields
  @IsUUID()
  @IsOptional()
  addressId?: string

  @ValidateNested()
  @Type(() => TaskAddressInputDto)
  @IsOptional()
  address?: TaskAddressInputDto

  // Optional store/pickup location for Pabili or point-to-point errands
  @IsUUID()
  @IsOptional()
  pickupAddressId?: string

  @ValidateNested()
  @Type(() => TaskAddressInputDto)
  @IsOptional()
  pickupAddress?: TaskAddressInputDto

  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl(
    {
      protocols: ['https', 'http'],
      require_protocol: true,
      require_tld: false,
    },
    { each: true },
  )
  @IsOptional()
  photoUrls?: string[]

  @IsInt()
  @Min(10)
  @Max(4320) // up to 72 hours
  @IsOptional()
  expiresInMinutes?: number
}
