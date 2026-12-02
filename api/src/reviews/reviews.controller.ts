import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js'
import { CreateReviewDto } from './dto/create-review.dto.js'
import { ReviewsService } from './reviews.service.js'

interface AuthenticatedRequest {
  user: { id: string }
}

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('tasks/:taskId')
  create(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(taskId, request.user.id, dto)
  }

  @UseGuards(JwtAuthGuard)
  @Get('tasks/:taskId')
  findByTaskId(@Param('taskId', ParseUUIDPipe) taskId: string) {
    return this.reviewsService.findByTaskId(taskId)
  }

  @Get('users/:userId')
  findUserTrustProfile(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.reviewsService.findUserTrustProfile(userId)
  }
}
