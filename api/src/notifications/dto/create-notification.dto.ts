import { IsObject, IsString, MaxLength } from 'class-validator'

export class CreateNotificationDto {
  @IsString()
  @MaxLength(100)
  type!: string

  @IsObject()
  payload!: Record<string, unknown>
}
