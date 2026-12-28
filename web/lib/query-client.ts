import { environmentManager, QueryClient } from '@tanstack/react-query'

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Keep data fresh for 60 seconds to avoid unnecessary immediate refetches
        staleTime: 60 * 1000,
        retry: 1,
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined = undefined

export function getQueryClient(): QueryClient {
  if (environmentManager.isServer()) {
    // Server: always create a fresh client per request
    return createQueryClient()
  }

  // Browser: reuse a single client across renders and route changes
  browserQueryClient ??= createQueryClient()
  return browserQueryClient
}
