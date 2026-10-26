import { QueryClient } from "@tanstack/react-query";

/** The one app-wide cache. A singleton so the auth store can empty it the moment the signed-in user changes. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });
