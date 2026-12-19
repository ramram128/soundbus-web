# Sound Bus website (React)

A bus booking site in the spirit of redBus, talking to the Sound Bus backend (Django). Search a route, filter and sort the buses, pick seats and boarding points, enter passengers, pay with Razorpay, and manage the ticket.

## The flow

| Page | Address | What it does |
|---|---|---|
| Home | `#/` | Search box (From, To, date, Today and Tomorrow) and popular routes |
| Results | `#/search?from=&to=&date=` | Filters (AC, seater or sleeper, departure and arrival time, price, operator) with live counts, sort by departure, arrival, duration, price or seats, day arrows. Each bus opens its seat map, boarding and dropping points and cancellation policy right under it |
| Passenger details | `#/checkout?trip=&seats=&bp=&dp=` | Passengers (saved ones can be reused), contact email, sticky fare summary, **Proceed to pay** |
| Ticket | `#/booking/<id>` | Payment countdown, the ticket with a Print button, cancel a seat with a refund preview, driver details |
| My bookings | `#/bookings` | Upcoming, completed and cancelled |

**Proceed to pay** holds the seats and opens Razorpay in one click. Login (email address and a 6 digit code) pops up at that moment if needed, and the click carries on afterwards.

## Efficient on purpose

- Filters and sorting work in the browser at once, with no new request.
- Searches and city lists are remembered for the visit, so Back is instant.
- The address carries the search, the trip and the booking, so a refresh or a shared link keeps your place.
- The pages after the search are downloaded only when someone gets there, and the payment script is loaded ahead of time on the seat panel.
- The request log lives outside React, so requests never redraw the page.

## Run it

You need the backend running first (port 3000).

```powershell
npm install
npm run dev
```

Open <http://127.0.0.1:5180>. The dev server forwards `/api` to the backend, so no CORS setup is needed. To use another backend, copy `.env.example` to `.env.local` and set `VITE_API_TARGET`. The footer's **Developer tools** show which backend is in use and the last requests.

## Live site and your laptop backend

The deployed site can use a backend running on your laptop. Run `run-backend.bat` in the backend folder. It prints a link like `https://soundbus-web.vercel.app/?api=https://xxxx.trycloudflare.com`. Open it, and the site remembers that address in your browser. Only Cloudflare tunnel addresses and `localhost` are accepted. Add `?api=reset` to forget it.

## Payment test card

Razorpay test mode with this account needs an **Indian** card: `4386 2894 0766 0153`, any future date, any CVV, then any OTP such as `123456`. Choose "Maybe later" if it offers to save the card.
