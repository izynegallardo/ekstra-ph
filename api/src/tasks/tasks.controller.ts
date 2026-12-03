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
} from '@nestjs/common'
import { Role } from '@prisma/client'
import { CreateTaskDto } from './dto/create-task.dto.js'
import { TaskFeedQueryDto } from './dto/task-feed-query.dto.js'
import {
  AcceptTaskDto,
  ApplyTaskDto,
  TransitionTaskDto,
} from './dto/transition-task.dto.js'
import { TasksService } from './tasks.service.js'

interface AuthenticatedRequest {
  user: { id: string; roles: Role[]; activeRole: Role }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  create(
    @Request() request: AuthenticatedRequest,
    @Body() createTaskInput: CreateTaskDto,
  ) {
    return this.tasksService.create(request.user.id, createTaskInput)
  }

  @Get('categories')
  listCategories() {
    return this.tasksService.findCategories()
  }

  @Get('feed')
  findWorkerFeed(
    @Request() request: AuthenticatedRequest,
    @Query() query: TaskFeedQueryDto,
  ) {
    return this.tasksService.findWorkerFeed(
      query,
      request.user.id,
      request.user.roles,
    )
  }

  @Get(':id')
  findOne(
    @Request() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasksService.findOne(id, request.user.id, request.user.roles)
  }

  @Post(':id/apply')
  apply(
    @Request() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() applyTaskInput: ApplyTaskDto,
  ) {
    return this.tasksService.apply(id, request.user.id, applyTaskInput)
  }

  @Post(':id/accept')
  accept(
    @Request() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() acceptTaskInput: AcceptTaskDto,
  ) {
    return this.tasksService.accept(id, request.user.id, acceptTaskInput)
  }

  @Patch(':id/status')
  updateTransitionStatus(
    @Request() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() transitionTaskInput: TransitionTaskDto,
  ) {
    return this.tasksService.updateTransitionStatus(
      id,
      request.user.id,
      transitionTaskInput,
      request.user.roles,
    )
  }
}
