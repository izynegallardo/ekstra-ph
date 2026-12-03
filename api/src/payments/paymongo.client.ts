import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export interface CreateCheckoutSessionInput {
  taskId: string
  title: string
  amountCentavos: number
  method: string
}

export interface CheckoutSessionResult {
  providerRefId: string
  checkoutUrl: string
  isSandboxMock: boolean
  rawResponse: Record<string, unknown>
}

@Injectable()
export class PaymongoClient {
  private readonly logger = new Logger(PaymongoClient.name)

  constructor(private readonly configService: ConfigService) {}

  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<CheckoutSessionResult> {
    const secretKey = this.configService
      .get<string>('PAYMONGO_SECRET_KEY')
      ?.trim()
    const appBaseUrl =
      this.configService.get<string>('APP_BASE_URL')?.trim() ||
      'http://localhost:3000'

    if (!secretKey) {
      const mockReferenceId = `cs_mock_${randomUUID()}`
      this.logger.warn(
        `PAYMONGO_SECRET_KEY not set - returning sandbox mock checkout session (${mockReferenceId})`,
      )
      return {
        providerRefId: mockReferenceId,
        checkoutUrl: `${appBaseUrl}/payments/mock-checkout/${mockReferenceId}?taskId=${input.taskId}`,
        isSandboxMock: true,
        rawResponse: {
          mode: 'mock_sandbox',
          referenceId: mockReferenceId,
          amountCentavos: input.amountCentavos,
        },
      }
    }

    const paymentMethodTypes = this.resolvePaymongoPaymentMethods(input.method)
    const authorizationToken = Buffer.from(`${secretKey}:`).toString('base64')

    const response = await fetch(
      'https://api.paymongo.com/v2/checkout_sessions',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Basic ${authorizationToken}`,
        },
        body: JSON.stringify({
          data: {
            attributes: {
              line_items: [
                {
                  name: `Ekstra Task: ${input.title}`,
                  amount: input.amountCentavos,
                  currency: 'PHP',
                  quantity: 1,
                },
              ],
              payment_method_types: paymentMethodTypes,
              success_url: `${appBaseUrl}/tasks/${input.taskId}?payment=success`,
              cancel_url: `${appBaseUrl}/tasks/${input.taskId}?payment=cancelled`,
              reference_number: input.taskId,
              metadata: {
                taskId: input.taskId,
              },
            },
          },
        }),
      },
    )

    const responseBody = (await response.json()) as {
      data?: {
        id: string
        attributes?: { checkout_url?: string }
      }
      errors?: Array<{ detail?: string }>
    }

    if (!response.ok || !responseBody.data?.id) {
      const errorDetail =
        responseBody.errors?.[0]?.detail ?? `HTTP ${response.status}`
      throw new Error(`PayMongo checkout creation failed: ${errorDetail}`)
    }

    return {
      providerRefId: responseBody.data.id,
      checkoutUrl: responseBody.data.attributes?.checkout_url ?? '',
      isSandboxMock: false,
      rawResponse: responseBody as unknown as Record<string, unknown>,
    }
  }

  verifyWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
    const webhookSecret = this.configService
      .get<string>('PAYMONGO_WEBHOOK_SECRET')
      ?.trim()

    if (!webhookSecret) {
      return this.configService.get<string>('NODE_ENV') === 'test'
    }

    if (!signatureHeader) return false

    const parsedParts: Record<string, string> = {}
    for (const part of signatureHeader.split(',')) {
      const [key, value] = part.split('=')
      if (key && value) parsedParts[key.trim()] = value.trim()
    }

    const timestamp = parsedParts['t']
    const isProduction =
      (this.configService.get<string>('NODE_ENV') ?? '').toLowerCase() ===
      'production'
    const expectedSignature = isProduction
      ? parsedParts['li']
      : parsedParts['te']
    if (!timestamp || !expectedSignature) return false

    // Prevent replay attacks: reject timestamps outside a ±5 minute window
    const parsedTimestamp = Number(timestamp)
    if (!Number.isInteger(parsedTimestamp)) return false
    const currentUnixSeconds = Math.floor(Date.now() / 1000)
    if (Math.abs(currentUnixSeconds - parsedTimestamp) > 300) return false

    if (!/^[0-9a-f]+$/i.test(expectedSignature)) return false

    const signedPayload = `${timestamp}.${rawBody}`
    const computedSignature = createHmac('sha256', webhookSecret)
      .update(signedPayload)
      .digest('hex')
    const computedBuffer = Buffer.from(computedSignature, 'hex')
    const expectedBuffer = Buffer.from(expectedSignature, 'hex')
    if (computedBuffer.length !== expectedBuffer.length) return false

    return timingSafeEqual(computedBuffer, expectedBuffer)
  }

  private resolvePaymongoPaymentMethods(method: string): string[] {
    switch (method) {
      case 'GCASH':
        return ['gcash']
      case 'MAYA':
        return ['maya']
      case 'QRPH':
        return ['qrph']
      default:
        return ['gcash', 'maya', 'qrph', 'card']
    }
  }
}
