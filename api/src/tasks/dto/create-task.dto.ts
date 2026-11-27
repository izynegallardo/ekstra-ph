import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';

export class TaskAddressInputDto {
  @IsString()
  @IsOptional()
  label?: string;

  @IsString()
  @IsOptional()
  house_number?: string;

  @IsString()
  @IsOptional()
  street?: string;

  @IsString()
  @IsNotEmpty()
  barangay: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsOptional()
  province?: string;

  @IsString()
  @IsOptional()
  landmark?: string;

  @IsNumber()
  latitude: number;

  @IsNumber()
  longitude: number;
}

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsUUID()
  categoryId: string;

  @IsInt()
  @Min(3500) // minimum ₱35.00 (3500 centavos)
  budgetCentavos: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  itemBudgetCentavos?: number;

  @IsIn(['WORKER_ABONO', 'MERCHANT_DIRECT_QR'])
  @IsOptional()
  pabiliFundingMethod?: 'WORKER_ABONO' | 'MERCHANT_DIRECT_QR';

  @IsIn(['COD', 'DIRECT_QR', 'IN_APP_WALLET'])
  @IsOptional()
  paymentMethod?: 'COD' | 'DIRECT_QR' | 'IN_APP_WALLET';

  // Either reference a saved Address or provide inline address fields
  @IsUUID()
  @IsOptional()
  addressId?: string;

  @ValidateNested()
  @Type(() => TaskAddressInputDto)
  @IsOptional()
  address?: TaskAddressInputDto;

  // Optional store/pickup location for Pabili or point-to-point errands
  @IsUUID()
  @IsOptional()
  pickupAddressId?: string;

  @ValidateNested()
  @Type(() => TaskAddressInputDto)
  @IsOptional()
  pickupAddress?: TaskAddressInputDto;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  photoUrls?: string[];

  @IsInt()
  @Min(10)
  @IsOptional()
  expiresInMinutes?: number;
}