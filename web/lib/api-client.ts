const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

interface RequestOptions extends RequestInit {
  accessToken?: string | null
}

export async function apiRequest<TResponse>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const { accessToken, headers, ...fetchOptions } = options

  const requestHeaders = new Headers(headers)
  if (!requestHeaders.has('Content-Type') && fetchOptions.body) {
    requestHeaders.set('Content-Type', 'application/json')
  }
  if (accessToken) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`)
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...fetchOptions,
    credentials: 'include',
    headers: requestHeaders,
  })

  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null)
    const errorMessage =
      errorPayload?.message ?? `Request failed with status ${response.status}`
    throw new ApiError(response.status, String(errorMessage))
  }

  if (response.status === 204) {
    return undefined as TResponse
  }

  return (await response.json()) as TResponse
}
