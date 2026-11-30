import { Type } from 'class-transformer'
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator'

export class TaskFeedQueryDto {
  @IsString()
  @IsOptional()
  city?: string

  @IsString()
  @IsOptional()
  barangay?: string

  @IsUUID()
  @IsOptional()
  categoryId?: string

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  latitude?: number

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  longitute?: number

  @Type(() => Number)
  @IsInt()
  @Min(500)
  @Max(50000)
  @IsOptional()
  radiusMeters?: number = 5000

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  limit?: number = 20
}
