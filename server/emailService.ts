import { Resend } from 'resend';

export interface OrderEmailItem {
  name: string;
  sku?: string;
  quantity: number;
  price: number;
}

export interface SendOrderConfirmationParams {
  to: string;
  customerName: string;
  orderId: string;
  totalAmount: number;
  items?: OrderEmailItem[];
}

export interface SendNotificationEmailParams {
  to: string;
  subject: string;
  heading: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
}

export type EmailSendResult =
  | { ok: true; id: string }
  | { ok: false; status: number; code: string; error: string };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeActionUrl(url: string | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function getEmailClient():
  | { client: Resend; from: string }
  | { error: EmailSendResult } {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      error: {
        ok: false,
        status: 503,
        code: 'RESEND_KEY_MISSING',
        error:
          'Resend API key is not configured on the server. Set RESEND_API_KEY in environment secrets to enable email delivery.',
      },
    };
  }

  const from =
    process.env.EMAIL_FROM?.trim() || 'NirnayaAI <onboarding@resend.dev>';

  return {
    client: new Resend(apiKey),
    from,
  };
}

function mapResendError(err: unknown): EmailSendResult {
  const statusRaw = (err as { statusCode?: number; status?: number })?.statusCode ??
    (err as { status?: number })?.status;
  const name = String((err as { name?: string })?.name || '').toLowerCase();
  const message =
    err instanceof Error
      ? err.message
      : typeof (err as { message?: string })?.message === 'string'
      ? String((err as { message: string }).message)
      : 'Failed to send email via Resend.';
  const lower = message.toLowerCase();

  if (
    statusRaw === 401 ||
    statusRaw === 403 ||
    name.includes('invalid') ||
    lower.includes('api key is invalid') ||
    lower.includes('unauthorized')
  ) {
    return {
      ok: false,
      status: 502,
      code: 'RESEND_AUTH_ERROR',
      error:
        'Resend rejected the API key or sender address. Verify RESEND_API_KEY and EMAIL_FROM.',
    };
  }

  if (statusRaw === 429 || lower.includes('rate limit')) {
    return {
      ok: false,
      status: 429,
      code: 'RESEND_RATE_LIMITED',
      error: 'Email rate limit reached. Please retry in a few moments.',
    };
  }

  if (statusRaw === 422 || statusRaw === 400 || name.includes('validation')) {
    return {
      ok: false,
      status: 400,
      code: 'EMAIL_VALIDATION_ERROR',
      error: message,
    };
  }

  return {
    ok: false,
    status: 502,
    code: 'RESEND_SEND_FAILED',
    error: message,
  };
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8F7F2;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F8F7F2;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;">
            <tr>
              <td style="background-color:#073F35;padding:20px 24px;">
                <span style="font-size:16px;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em;">NirnayaAI</span>
                <span style="font-size:11px;color:#BCEBDD;display:block;margin-top:2px;">Turn Data Into Decisions</span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:14px 24px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
                Sent by NirnayaAI decision-support notifications.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOrderConfirmationEmail({
  to,
  customerName,
  orderId,
  totalAmount,
  items = [],
}: SendOrderConfirmationParams): Promise<EmailSendResult> {
  if (!isValidEmail(to)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EMAIL',
      error: 'A valid recipient email address is required.',
    };
  }

  const setup = getEmailClient();
  if ('error' in setup) return setup.error;

  const safeCustomer = escapeHtml(customerName || 'Valued Customer');
  const safeOrderId = escapeHtml(orderId);
  const safeTotal = escapeHtml(formatInr(totalAmount));

  const itemRowsHtml =
    items.length > 0
      ? items
          .map((item) => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const price = Number.isFinite(Number(item.price)) ? Number(item.price) : 0;
            const skuNote = item.sku
              ? `<span style="display:block;font-size:11px;color:#64748B;font-family:monospace;">${escapeHtml(
                  item.sku
                )}</span>`
              : '';
            return `<tr>
              <td style="padding:10px 8px;border-bottom:1px solid #F1F5F9;font-size:13px;color:#0F172A;">
                ${escapeHtml(item.name)}${skuNote}
              </td>
              <td style="padding:10px 8px;border-bottom:1px solid #F1F5F9;font-size:13px;color:#475569;text-align:center;">
                ${qty}
              </td>
              <td style="padding:10px 8px;border-bottom:1px solid #F1F5F9;font-size:13px;color:#0F172A;text-align:right;font-weight:600;">
                ${escapeHtml(formatInr(price * qty))}
              </td>
            </tr>`;
          })
          .join('')
      : '';

  const itemsSection = itemRowsHtml
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0 8px 0;border:1px solid #E2E8F0;">
        <thead>
          <tr style="background-color:#F8FAFC;">
            <th style="padding:8px;text-align:left;font-size:11px;text-transform:uppercase;color:#64748B;border-bottom:1px solid #E2E8F0;">Item</th>
            <th style="padding:8px;text-align:center;font-size:11px;text-transform:uppercase;color:#64748B;border-bottom:1px solid #E2E8F0;">Qty</th>
            <th style="padding:8px;text-align:right;font-size:11px;text-transform:uppercase;color:#64748B;border-bottom:1px solid #E2E8F0;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemRowsHtml}
        </tbody>
      </table>`
    : '';

  const subject = `Order Confirmation — ${String(orderId).replace(/[\r\n]+/g, ' ')}`;
  const bodyHtml = `
    <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#28B99B;">
      Order Verification &amp; Confirmation
    </p>
    <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:700;color:#073F35;">
      Thank you, ${safeCustomer}!
    </h1>
    <p style="margin:0 0 16px 0;font-size:13px;line-height:1.6;color:#334155;">
      Your order <strong>${safeOrderId}</strong> has been received and is queued for confirmation before dispatch. Please review your order summary below.
    </p>
    <div style="background-color:#F8F7F2;border:1px solid #E2E8F0;padding:12px 16px;margin-bottom:12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="font-size:12px;color:#64748B;">Order ID</td>
          <td style="font-size:13px;font-weight:700;color:#0F172A;text-align:right;font-family:monospace;">${safeOrderId}</td>
        </tr>
        <tr>
          <td style="font-size:12px;color:#64748B;padding-top:6px;">Order Total</td>
          <td style="font-size:15px;font-weight:700;color:#073F35;text-align:right;padding-top:6px;">${safeTotal}</td>
        </tr>
      </table>
    </div>
    ${itemsSection}
    <p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#64748B;">
      If you did not place this order or need to update delivery details, please reply to this email immediately so our team can assist before shipping.
    </p>
  `;

  try {
    const response = await setup.client.emails.send({
      from: setup.from,
      to: to.trim(),
      subject,
      html: wrapEmailLayout(subject, bodyHtml),
    });

    if (response.error) {
      return mapResendError(response.error);
    }

    return { ok: true, id: response.data?.id || 'sent' };
  } catch (err) {
    return mapResendError(err);
  }
}

export async function sendNotificationEmail({
  to,
  subject,
  heading,
  message,
  actionLabel,
  actionUrl,
}: SendNotificationEmailParams): Promise<EmailSendResult> {
  if (!isValidEmail(to)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EMAIL',
      error: 'A valid recipient email address is required.',
    };
  }

  const setup = getEmailClient();
  if ('error' in setup) return setup.error;

  const cleanSubject = String(subject || 'NirnayaAI Alert').replace(/[\r\n]+/g, ' ').slice(0, 180);
  const safeHeading = escapeHtml(heading || cleanSubject);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');
  const safeUrl = sanitizeActionUrl(actionUrl);
  const safeActionLabel = actionLabel ? escapeHtml(actionLabel) : 'Open NirnayaAI';

  const ctaHtml = safeUrl
    ? `<div style="margin-top:20px;">
        <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#073F35;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;">
          ${safeActionLabel}
        </a>
      </div>`
    : '';

  const bodyHtml = `
    <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#28B99B;">
      Operational Notification
    </p>
    <h1 style="margin:0 0 12px 0;font-size:19px;font-weight:700;color:#073F35;">
      ${safeHeading}
    </h1>
    <div style="font-size:13px;line-height:1.6;color:#334155;">
      ${safeMessage}
    </div>
    ${ctaHtml}
  `;

  try {
    const response = await setup.client.emails.send({
      from: setup.from,
      to: to.trim(),
      subject: cleanSubject,
      html: wrapEmailLayout(cleanSubject, bodyHtml),
    });

    if (response.error) {
      return mapResendError(response.error);
    }

    return { ok: true, id: response.data?.id || 'sent' };
  } catch (err) {
    return mapResendError(err);
  }
}
