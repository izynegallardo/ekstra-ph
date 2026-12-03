import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
} from '@nestjs/common'
import { Role } from '@prisma/client'
import { CreateReviewDto } from './dto/create-review.dto.js'
import { ReviewsService } from './reviews.service.js'

interface AuthenticatedRequest {
  user: { id: string; roles: Role[] }
}

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('tasks/:taskId')
  create(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() createReviewInput: CreateReviewDto,
  ) {
    return this.reviewsService.create(
      taskId,
      request.user.id,
      createReviewInput,
    )
  }

  @Get('tasks/:taskId')
  findByTaskId(@Param('taskId', ParseUUIDPipe) taskId: string) {
    return this.reviewsService.findByTaskId(taskId)
  }

  @Get('users/:userId')
  findUserTrustProfile(
    @Request() request: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.reviewsService.findUserTrustProfile(
      userId,
      request.user.id,
      request.user.roles,
    )
  }
}
