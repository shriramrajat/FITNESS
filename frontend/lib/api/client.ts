/**
 * Centralized API Client for FITNESS OS.
 *
 * Handles base URL injection, JSON parsing, and standard error wrapping.
 * Expects NEXT_PUBLIC_API_URL to point to the backend (e.g. http://localhost:8000).
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface FastApiValidationError {
  loc?: string[];
  msg: string;
}

interface FastApiErrorBody {
  detail?: string | FastApiValidationError[];
}

export class ApiError extends Error {
  public status: number;
  public data: FastApiErrorBody;

  constructor(status: number, data: FastApiErrorBody, message: string) {
    super(message);
    this.status = status;
    this.data = data;
    this.name = 'ApiError';
  }
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean>;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers, ...customConfig } = options;

  let url = `${BASE_URL}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const query = searchParams.toString();
    if (query) {
      url += `?${query}`;
    }
  }

  const config: RequestInit = {
    ...customConfig,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  };

  const response = await fetch(url, config);

  if (!response.ok) {
    let errorData: FastApiErrorBody;
    try {
      errorData = (await response.json()) as FastApiErrorBody;
    } catch {
      errorData = { detail: response.statusText };
    }

    // Extract FastAPI detail array or string
    let message = 'An API error occurred';
    if (errorData.detail) {
      if (Array.isArray(errorData.detail)) {
        message = errorData.detail
          .map((e: FastApiValidationError) => `${e.loc?.join('.')}: ${e.msg}`)
          .join(', ');
      } else {
        message = errorData.detail;
      }
    }

    throw new ApiError(response.status, errorData, message);
  }

  // 204 No Content has no body
  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, body: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: <T>(endpoint: string, body: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(endpoint: string, body: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};

export function getErrorMessage(err: unknown, fallbackMessage = 'An unexpected error occurred'): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err && typeof err === 'object') {
    const anyErr = err as any;
    if (typeof anyErr.response?.data?.detail === 'string') {
      return anyErr.response.data.detail;
    }
    if (Array.isArray(anyErr.response?.data?.detail)) {
      return anyErr.response.data.detail
        .map((e: any) => `${e.loc?.join('.') || 'field'}: ${e.msg}`)
        .join(', ');
    }
    if (typeof anyErr.message === 'string') {
      return anyErr.message;
    }
  }
  return fallbackMessage;
}
