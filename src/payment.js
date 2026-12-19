// Razorpay Checkout. The script is only loaded when it is needed, or ahead of time on the checkout page.
let loading = null;
export function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = "https://checkout.razorpay.com/v1/checkout.js";
      el.async = true;
      el.onload = resolve;
      el.onerror = () => {
        loading = null;
        reject(new Error("Could not load the payment window. Check your connection and try again."));
      };
      document.body.appendChild(el);
    });
  }
  return loading;
}
export const preloadCheckout = () => loadCheckout().catch(() => {});

/*
 * Start a payment for a held booking.
 * 1. The server makes a Razorpay order (the same one if we ask twice).
 * 2. Razorpay Checkout opens.
 * 3. When it finishes, the server checks the payment with Razorpay before it confirms anything.
 * Callbacks: onState("opening" | "verifying" | "idle"), onBooking(booking), onError(text).
 */
export async function startPayment({ exec, booking, explain, onState, onBooking, onError }) {
  onState("opening");
  const o = await exec("POST", `/bookings/${booking.id}/pay`, {});
  if (!o.ok) {
    onState("idle");
    onError(explain(o));
    return;
  }
  try {
    await loadCheckout();
  } catch (e) {
    onState("idle");
    onError(e.message);
    return;
  }
  onBooking(null); // tell the page to refresh: the booking now says "awaiting payment"
  const info = o.body;
  const box = new window.Razorpay({
    key: info.keyId,
    amount: info.amount,
    currency: info.currency,
    name: "Sound Bus",
    description: `${booking.trip.origin} to ${booking.trip.destination}, seats ${booking.passengers.map((p) => p.seat).join(", ")}`,
    order_id: info.orderId,
    prefill: { contact: "+91" + info.prefill.contact, email: info.prefill.email, name: info.prefill.name },
    theme: { color: "#d63e3e" },
    modal: { ondismiss: () => onState("idle") },
    handler: async (done) => {
      onState("verifying");
      const r = await exec("POST", `/bookings/${booking.id}/pay/verify`, {
        razorpayOrderId: done.razorpay_order_id,
        razorpayPaymentId: done.razorpay_payment_id,
        razorpaySignature: done.razorpay_signature,
      });
      onState("idle");
      if (r.ok) onBooking(r.body);
      else {
        onError(explain(r));
        onBooking(null);
      }
    },
  });
  box.on("payment.failed", (f) => {
    onState("idle");
    onError(`Payment failed${f?.error?.description ? ": " + f.error.description : ""}. You can try again while the seats are held.`);
  });
  box.open();
}
