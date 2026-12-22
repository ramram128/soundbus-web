const policies = {
  privacy: ["Privacy policy", [
    ["Information we use", "We use your email for one-time codes, account access and booking updates. We store your name, mobile number, age and gender when provided. Booking records include passenger information, selected seats, journey details and payment and refund references."],
    ["Providing your journey", "We share booking details with the reservation provider and operator to hold seats, confirm travel and handle cancellations. Razorpay processes payments. Its checkout collects payment credentials. SoundBus stores transaction references and status. Our mail provider delivers sign-in codes and ticket notifications."],
    ["Your choices", "Edit your profile from the account menu. Save passenger details only with permission. Your browser stores a session token until you log out or clear site data. We keep booking, support and payment records for service, accounting and dispute handling."],
    ["Requests and corrections", "For questions, access, corrections or deletion requests, reply from your registered email to a SoundBus account or ticket email. Identify the relevant booking if needed. Never send an OTP or card details."],
  ]],
  terms: ["Terms of use", [
    ["Booking a seat", "Review the travel date, operator, boarding point, passenger details, total price and cancellation rules before paying. You need permission to submit another passenger's details. A seat hold is temporary. Travel requires a confirmed booking and a valid operator ticket."],
    ["Payments and confirmation", "If your payment is captured but confirmation is pending, check My bookings before attempting another payment. If the booking cannot be completed, SoundBus initiates a refund for the captured amount."],
    ["During travel", "Check boarding instructions, identification requirements and current ticket status. The operator provides the transport and sets service-specific rules. Training tickets cannot be used for travel."],
    ["Support", "Reply to your booking email with your booking ID for help. These terms do not limit rights provided by applicable law."],
  ]],
  refunds: ["Cancellation and refund policy", [
    ["Before payment", "Cancellation charges vary by operator and time. Review the policy for the chosen service. Cutoffs use the operator's service reference time in India, which may differ from your pickup time. Displayed estimates can change."],
    ["Cancel a seat", "Open My bookings, select a confirmed ticket and choose Check refund next to the seat. Review the operator quote, then confirm only if you want to cancel. The final amount depends on the operator rules at cancellation. Other seats remain active unless separately cancelled."],
    ["Follow your refund", "Eligible refunds go to the original payment method. Open the booking to see the request time, amount, status and available gateway reference. Processed means the gateway completed its step. Bank posting may take additional time."],
    ["If something goes wrong", "If a refund fails or a processed credit is missing, reply to the booking email with the booking ID and refund reference. Never include a password, OTP or card number."],
  ]],
};

export default function Policy({ page }) {
  const [title, sections] = policies[page];
  return <article className="wrap section policy-page" key={page}>
    <a href="#/" className="link">SoundBus</a>
    <h1>{title}</h1>
    {sections.map(([heading, text]) => <section key={heading}><h2>{heading}</h2><p>{text}</p></section>)}
    <a href="#/bookings" className="link">My bookings</a>
  </article>;
}
