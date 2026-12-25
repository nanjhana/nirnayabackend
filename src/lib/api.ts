export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let inMemoryToken: string | null = null;
let onUnauthorizedHandler: ((code: string, message: string) => void) | null = null;

export function setInMemoryAccessToken(token: string | null): void {
  inMemoryToken = token;
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryToken;
}

export function registerUnauthorizedHandler(handler: (code: string, message: string) => void): void {
  onUnauthorizedHandler = handler;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {}
): Promise<T> {
  const { skipAuthRedirect, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    'X-Requested-With': 'Nirnaya',
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (rest.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const response = await fetch(url, {
    ...rest,
    headers,
    credentials: 'include',
  });

  let data: Record<string, unknown> = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const code = typeof data.code === 'string' ? data.code : `HTTP_${response.status}`;
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;

    if (response.status === 401 && !skipAuthRedirect && onUnauthorizedHandler) {
      onUnauthorizedHandler(code, message);
    }

    throw new ApiError(response.status, code, message);
  }

  return data as T;
}

export interface OrderEmailItemInput {
  name: string;
  sku?: string;
  quantity: number;
  price: number;
}

export interface SendOrderConfirmationEmailPayload {
  to: string;
  customerName: string;
  orderId: string;
  totalAmount: number;
  items?: OrderEmailItemInput[];
}

export interface SendEmailNotificationPayload {
  to: string;
  subject: string;
  heading: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
}

export async function sendOrderConfirmationEmail(
  payload: SendOrderConfirmationEmailPayload
): Promise<{ ok: boolean; id: string; orderId: string }> {
  return apiFetch<{ ok: boolean; id: string; orderId: string }>('/api/orders/confirm-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendEmailNotification(
  payload: SendEmailNotificationPayload
): Promise<{ ok: boolean; id: string }> {
  return apiFetch<{ ok: boolean; id: string }>('/api/notifications/send-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

