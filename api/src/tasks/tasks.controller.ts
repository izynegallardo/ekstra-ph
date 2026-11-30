import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js'
import { CreateTaskDto } from './dto/create-task.dto.js'
import { TaskFeedQueryDto } from './dto/task-feed-query.dto.js'
import {
  AcceptTaskDto,
  ApplyTaskDto,
  TransitionTaskDto,
} from './dto/transition-task.dto.js'
import { TasksService } from './tasks.service.js'

interface AuthenticatedRequest {
  user: { id: string }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Request() req: AuthenticatedRequest, @Body() dto: CreateTaskDto) {
    return this.tasksService.create(req.user.id, dto)
  }

  @Get('categories')
  listCategories() {
    return this.tasksService.findCategories()
  }

  @UseGuards(JwtAuthGuard)
  @Get('feed')
  findWorkerFeed(@Query() query: TaskFeedQueryDto) {
    return this.tasksService.findWorkerFeed(query)
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasksService.findOne(id, req.user.id)
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/apply')
  apply(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyTaskDto,
  ) {
    return this.tasksService.apply(id, req.user.id, dto)
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/accept')
  accept(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptTaskDto,
  ) {
    return this.tasksService.accept(id, req.user.id, dto)
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/status')
  updateTransitionStatus(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionTaskDto,
  ) {
    return this.tasksService.updatTransitionStatus(id, req.user.id, dto)
  }
}
