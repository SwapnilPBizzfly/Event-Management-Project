# Payment setup (Razorpay sandbox)

Online payments are intentionally disabled until real gateway credentials are provided.
The backend will return **503 `Online payments are not configured for this deployment.`**
from `POST /api/payments/orders` and `POST /api/payments/create-order` when the keys are
missing. It never marks a paid order as successful locally: confirmation requires either a
verified checkout signature plus authoritative provider fetch, or a signature-verified webhook.

## Environment variables

Copy `backend/.env.example` to the project `.env` (or `backend/.env`) and set:

```dotenv
RAZORPAY_KEY_ID="rzp_test_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."
CLIENT_URL="http://127.0.0.1:5174"
```

- Use **Test mode** keys from the Razorpay dashboard while developing.
- `RAZORPAY_KEY_ID` is the only gateway value sent to the browser (`GET /api/payments/config`).
- `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` must stay server-side. Never place them
  in `frontend/.env`, commit them, or expose them in API responses/logs.
- The webhook secret must match the secret configured in the Razorpay dashboard exactly.

The frontend loads `https://checkout.razorpay.com/v1/checkout.js`. Card/UPI details are entered
inside Razorpay's hosted iframe; this application never receives or stores card data.

## Sandbox flow

1. Start the API and frontend (`npm run dev` from the project root).
2. Confirm `GET /api/payments/config` returns `configured: true`.
3. In Razorpay Test mode, add a webhook for:
   `POST http://<public-host>/api/payments/webhook`
   and subscribe to `payment.captured`, `payment.failed`, `order.paid`, and refund events.
   For local testing, expose the backend through a trusted HTTPS tunnel and use that URL.
4. Browse a published event with an active paid ticket, select quantity, and continue to checkout.
5. Pay using a Razorpay test payment method. Do **not** use production credentials for this flow.
6. The browser verifies with `POST /api/payments/verify`; the webhook is the authoritative backup
   if the browser closes before verification. Both paths verify signatures and provider status.

## What is stored

- `orders`: server-recalculated totals, status, gateway order id, idempotency key, expiry.
- `payments`: gateway payment id, status, amount, method, verification channel, timestamps.
- `refunds`: gateway refund id, amount, status, requester/processor.
- No card number, CVV, expiry date, or cardholder secrets are stored.

## Troubleshooting

- `503 Online payments are not configured`: keys are absent or empty; restart the API after setting them.
- `Payment signature could not be verified`: check that `RAZORPAY_KEY_SECRET` matches the key pair used for the order.
- Webhook events not updating orders: confirm the exact raw-body secret, subscribed events, and publicly reachable URL. Webhook requests are exempt from the browser rate limiter and are verified with HMAC over the raw request body.
- Free tickets use the same checkout flow but complete in a server transaction without contacting the gateway.
- Pay-at-Venue reservations stay `PENDING` until an organizer marks them collected from **Participants**; no gateway call is made.
