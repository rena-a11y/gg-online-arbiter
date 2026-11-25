export interface ApiRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: { authorization?: string | string[] };
  body: Record<string, unknown> | undefined;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
  setHeader(name: string, value: string): void;
}
