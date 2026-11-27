import { FailureReason, TaskStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUrl, Length } from 'class-validator';

export class ApplyTaskDto {
  @IsString()
  @IsOptional()
  note?: string;
}

export class AcceptTaskDto {
  // Optional: set when Customer accepts a specific worker's application
  @IsString()
  @IsOptional()
  applicationId?: string;
}

export class TransitionTaskDto {
  @IsEnum(TaskStatus)
  status: TaskStatus;

  // Required for PURCHASING -> IN_TRANSIT (Pabili)
  @IsUrl({ require_tld: false })
  @IsOptional()
  receiptUrl?: string;

  // Required for ARRIVED -> COMPLETED (if verified by worker)
  @IsString()
  @Length(4, 4)
  @IsOptional()
  handoffPin?: string;

  @IsUrl({ require_tld: false })
  @IsOptional()
  deliveryProofUrl?: string;

  // Sad-path metadata (CANCELLED, NO_SHOW, DISPUTED)
  @IsEnum(FailureReason)
  @IsOptional()
  failureReason?: FailureReason;

  @IsString()
  @IsOptional()
  failureNote?: string;

  @IsUrl({ require_tld: false })
  @IsOptional()
  failureProofUrl?: string;
}