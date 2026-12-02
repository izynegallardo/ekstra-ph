import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  UseGuards,
  Request,
  ParseUUIDPipe,
  type RawBodyRequest,
  Req,
  Headers,
  BadRequestException,
} from '@nestjs/common'
import { PaymentsService } from './payments.service.js'
import { CreatePaymentDto } from './dto/create-payment.dto.js'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js'
import { Request as ExpressRequest } from 'express'
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js'
import { RefundPaymentDto, SettlePaymentDto } from './dto/settle-payment.dto.js'

interface AuthenticatedRequest {
  user: { id: string }
}

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('tasks/:taskId')
  create(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CreatePaymentDto,
  ) {
    return this.paymentsService.create(taskId, request.user.id, dto)
  }

  @Post('webhooks/paymongo')
  createPaymongoWebhook(
    @Req() request: RawBodyRequest<ExpressRequest>,
    @Headers('paymongo-signature') signatureHeader: string | undefined,
    @Body() payload: Record<string, any>,
  ) {
    const rawBody = request.rawBody?.toString('utf8')
    if (!rawBody) throw new BadRequestException('Missing raw request body')
    return this.paymentsService.createPaymongoWebhook(
      rawBody,
      signatureHeader,
      payload,
    )
  }

  @UseGuards(JwtAuthGuard)
  @Get('tasks/:taskId')
  findByTaskId(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.paymentsService.findByTaskId(taskId, request.user.id)
  }

  @UseGuards(JwtAuthGuard)
  @Patch('tasks/:taskId/receipt')
  updateReceipt(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: SubmitReceiptDto,
  ) {
    return this.paymentsService.updateReceipt(taskId, request.user.id, dto)
  }

  @UseGuards(JwtAuthGuard)
  @Patch('tasks/:taskId/settle')
  updateSettlement(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() settlementInput: SettlePaymentDto,
  ) {
    return this.paymentsService.updateSettlement(
      taskId,
      request.user.id,
      settlementInput,
    )
  }

  @UseGuards(JwtAuthGuard)
  @Patch('tasks/:taskId/refund')
  updateRefund(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() refundInput: RefundPaymentDto,
  ) {
    return this.paymentsService.updateRefund(
      taskId,
      request.user.id,
      refundInput,
    )
  }
}
