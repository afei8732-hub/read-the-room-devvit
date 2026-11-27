import type {
  AnswerRequest,
  AnswerResponse,
  InitResponse,
  RoomApi,
  SecondRequest,
  SecondResponse,
  SuggestRequest,
  SuggestResponse,
} from '../../shared/types';

export class RoomApiError extends Error {
  readonly status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'RoomApiError';
    this.status = status;
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  const init: RequestInit = { credentials: 'same-origin' };
  if (body !== undefined) {
    init.method = 'POST';
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  try {
    response = await fetch(path, init);
  } catch {
    throw new RoomApiError('Network hiccup. Check your connection and try again.', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body (proxy error page, empty 204): leave payload null.
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? String((payload as { message: unknown }).message)
        : 'Something went wrong in the room.';
    throw new RoomApiError(message, response.status);
  }
  return payload as T;
}

export function createFetchApi(): RoomApi {
  return {
    init: () => request<InitResponse>('/api/init'),
    answer: (body: AnswerRequest) => request<AnswerResponse>('/api/answer', body),
    suggest: (body: SuggestRequest) => request<SuggestResponse>('/api/suggest', body),
    second: (body: SecondRequest) => request<SecondResponse>('/api/second', body),
  };
}
