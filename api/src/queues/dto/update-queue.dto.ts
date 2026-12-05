import { PartialType } from '@nestjs/mapped-types'
import { CreateQueueDto } from './create-queue.dto.js'

export class UpdateQueueDto extends PartialType(CreateQueueDto) {}
