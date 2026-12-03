import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator'

export class CreateChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @ValidateIf((object: CreateChatDto) => object.type === 'IMAGE')
  @IsUrl({
    protocols: ['https', 'http'],
    require_protocol: true,
    require_tld: false,
  })
  content: string

  @IsOptional()
  @IsIn(['TEXT', 'IMAGE'])
  type?: 'TEXT' | 'IMAGE'
}
