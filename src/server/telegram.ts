import { DEFAULT_TEMPLATE, parseUserAgent, renderTemplate } from "@/lib/telegram";

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

export async function sendTelegramText(text: string): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { ok: false, error: "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel env vars." };
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!response.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}

export type OrderNotifyInput = {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  productTitles: string[];
  total: number;
  subtotal: number;
  discount: number;
  paymentMethod: string;
  couponCode: string | null;
  headers: Headers;
  clientMeta?: {
    user_agent?: string | null;
    language?: string | null;
    referrer?: string | null;
    screen?: string | null;
  } | null;
};

export async function notifyOrder(input: OrderNotifyInput) {
  if (!telegramConfigured()) return { ok: false, error: "Telegram not configured" };
  const ua = input.clientMeta?.user_agent || input.headers.get("user-agent") || "";
  const parsed = parseUserAgent(ua);
  const now = new Date();
  const text = renderTemplate(DEFAULT_TEMPLATE, {
    order_id: input.orderNumber,
    customer_name: input.customerName,
    customer_email: input.customerEmail,
    products: input.productTitles.map((title) => `- ${title}`).join("\n"),
    product_titles: input.productTitles.join(", "),
    total: input.total.toFixed(2),
    subtotal: input.subtotal.toFixed(2),
    discount: input.discount.toFixed(2),
    currency: "BDT",
    payment_method: input.paymentMethod,
    coupon_code: input.couponCode || "",
    country: input.headers.get("x-vercel-ip-country") || input.headers.get("cf-ipcountry") || "",
    ip: (input.headers.get("x-forwarded-for") || "").split(",")[0].trim(),
    user_agent: ua,
    device: parsed.device,
    os: parsed.os,
    browser: parsed.browser,
    referrer: input.clientMeta?.referrer || "",
    language: input.clientMeta?.language || input.headers.get("accept-language") || "",
    date: now.toISOString().slice(0, 10),
    time: now.toISOString().slice(11, 19),
  });
  return sendTelegramText(text);
}
