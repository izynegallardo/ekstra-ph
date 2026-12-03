import { FailureReason, TaskStatus } from '@prisma/client'
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator'

export class ApplyTaskDto {
  @IsString()
  @IsOptional()
  note?: string
}

export class AcceptTaskDto {
  // Optional: set when Customer accepts a specific worker's application
  @IsUUID()
  @IsOptional()
  applicationId?: string
}

export class TransitionTaskDto {
  @IsEnum(TaskStatus)
  status: TaskStatus

  // Required for PURCHASING -> IN_TRANSIT (Pabili)
  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsOptional()
  receiptUrl?: string

  // Required for ARRIVED geofence verification when task address has coordinates
  @IsNumber()
  @Min(-90)
  @Max(90)
  @IsOptional()
  latitude?: number

  @IsNumber()
  @Min(-180)
  @Max(180)
  @IsOptional()
  longitude?: number

  // Required for ARRIVED -> COMPLETED (if verified by worker)
  @IsString()
  @Length(4, 4)
  @IsOptional()
  handoffPin?: string

  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsOptional()
  deliveryProofUrl?: string

  // Sad-path metadata (CANCELLED, NO_SHOW, DISPUTED)
  @IsEnum(FailureReason)
  @IsOptional()
  failureReason?: FailureReason

  @IsString()
  @IsOptional()
  failureNote?: string

  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  @IsOptional()
  failureProofUrl?: string
}
