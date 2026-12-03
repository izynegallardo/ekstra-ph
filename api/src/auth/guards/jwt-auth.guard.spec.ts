import { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { vi } from 'vitest'
import { JwtAuthGuard } from './jwt-auth.guard.js'

describe('JwtAuthGuard', () => {
  let reflector: Reflector
  let guard: JwtAuthGuard

  beforeEach(() => {
    reflector = new Reflector()
    guard = new JwtAuthGuard(reflector)
  })

  it('should be defined', () => {
    expect(guard).toBeDefined()
  })

  it('should allow non-HTTP contexts (e.g. WebSocket)', () => {
    const executionContext = {
      getType: () => 'ws',
    } as unknown as ExecutionContext

    expect(guard.canActivate(executionContext)).toBe(true)
  })

  it('should allow routes marked with @Public()', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true)

    const executionContext = {
      getType: () => 'http',
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext

    expect(guard.canActivate(executionContext)).toBe(true)
  })
})
