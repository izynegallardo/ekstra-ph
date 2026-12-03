import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Request,
  ParseUUIDPipe,
  type RawBodyRequest,
  Req,
  Headers,
  BadRequestException,
} from '@nestjs/common'
import { Role } from '@prisma/client'
import { PaymentsService } from './payments.service.js'
import { CreatePaymentDto } from './dto/create-payment.dto.js'
import { Request as ExpressRequest } from 'express'
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js'
import { RefundPaymentDto, SettlePaymentDto } from './dto/settle-payment.dto.js'
import { Public } from '../auth/decorators/public.decorator.js'

interface AuthenticatedRequest {
  user: { id: string; roles: Role[] }
}

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('tasks/:taskId')
  create(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() createPaymentInput: CreatePaymentDto,
  ) {
    return this.paymentsService.create(
      taskId,
      request.user.id,
      createPaymentInput,
    )
  }

  @Public()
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

  @Get('tasks/:taskId')
  findByTaskId(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.paymentsService.findByTaskId(
      taskId,
      request.user.id,
      request.user.roles,
    )
  }

  @Patch('tasks/:taskId/receipt')
  updateReceipt(
    @Request() request: AuthenticatedRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() submitReceiptInput: SubmitReceiptDto,
  ) {
    return this.paymentsService.updateReceipt(
      taskId,
      request.user.id,
      submitReceiptInput,
    )
  }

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
      request.user.roles,
    )
  }
}
