import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Req,
  Query,
} from '@nestjs/common'
import { ChatService } from './chat.service.js'
import { CreateChatDto } from './dto/create-chat.dto.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

@Controller('tasks/:taskId/messages')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  create(
    @Req() request: { user: { id: string } },
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() createChatInput: CreateChatDto,
  ) {
    return this.chatService.create(taskId, request.user.id, createChatInput)
  }

  @Get()
  findAll(
    @Req() request: { user: { id: string } },
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    if (cursor !== undefined && !UUID_REGEX.test(cursor)) {
      throw new BadRequestException('cursor must be a valid UUID')
    }

    let parsedLimit = 30
    if (limit !== undefined) {
      const numericLimit = Number(limit)
      if (
        !Number.isInteger(numericLimit) ||
        numericLimit < 1 ||
        numericLimit > 100
      ) {
        throw new BadRequestException(
          'limit must be an integer between 1 and 100',
        )
      }
      parsedLimit = numericLimit
    }

    return this.chatService.findAll(
      taskId,
      request.user.id,
      cursor,
      parsedLimit,
    )
  }

  @Patch('read')
  update(
    @Req() request: { user: { id: string } },
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.chatService.updateAsRead(taskId, request.user.id)
  }
}
