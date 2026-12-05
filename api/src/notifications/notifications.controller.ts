import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Request,
} from '@nestjs/common'
import { NotificationQueryDto } from './dto/notification-query.dto.js'
import { NotificationsService } from './notifications.service.js'

interface AuthenticatedRequest {
  user: { id: string }
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @Request() request: AuthenticatedRequest,
    @Query() query: NotificationQueryDto,
  ) {
    return this.notificationsService.findAll(request.user.id, query)
  }

  @Patch('read-all')
  updateAllReadStatus(@Request() request: AuthenticatedRequest) {
    return this.notificationsService.updateAllReadStatus(request.user.id)
  }

  @Patch(':notificationId/read')
  updateReadStatus(
    @Request() request: AuthenticatedRequest,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ) {
    return this.notificationsService.updateReadStatus(
      request.user.id,
      notificationId,
    )
  }

  @Delete(':notificationId')
  delete(
    @Request() request: AuthenticatedRequest,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ) {
    return this.notificationsService.delete(request.user.id, notificationId)
  }
}
