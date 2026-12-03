import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class LoginAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  identifier: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string
}
