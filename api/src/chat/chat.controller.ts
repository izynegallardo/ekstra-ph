import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common'
import { ChatService } from './chat.service.js'
import { CreateChatDto } from './dto/create-chat.dto.js'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js'

@UseGuards(JwtAuthGuard)
@Controller('tasks/:taskId/messages')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  create(
    @Req() request: { user: { id: string } },
    @Param('taskId') taskId: string,
    @Body() dto: CreateChatDto,
  ) {
    return this.chatService.create(taskId, request.user.id, dto)
  }

  @Get()
  findAll(
    @Req() request: { user: { id: string } },
    @Param('taskId') taskId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatService.findAll(
      taskId,
      request.user.id,
      cursor,
      limit ? Number(limit) : 30,
    )
  }

  @Patch('read')
  update(
    @Req() request: { user: { id: string } },
    @Param('taskId') taskId: string,
  ) {
    return this.chatService.updateAsRead(taskId, request.user.id)
  }
}
