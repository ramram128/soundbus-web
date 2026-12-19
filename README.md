# Sound Bus – Testing Console (React)

Backend repo: sound-bus (Django). This repo is only the test website.

A small React + Vite site for trying the backend by hand: pick a date, pick **From**, pick **To**, search, filter, and open a trip's boarding points, dropping points and cancellation policy. A request log at the bottom shows every call, its status, its time and the raw JSON.

It is a testing tool, not the customer site. There is no login, seat selection or payment yet.

## Run it

You need the backend running first (it listens on port 3000).

```powershell
# 1. Backend (from the sound-bus folder). Docker Desktop must be running.
docker compose up -d --wait mysql redis
.\.venv\Scripts\Activate.ps1
python manage.py migrate
python manage.py runserver 127.0.0.1:3000

# 2. This site (from this repo folder)
npm install
npm run dev
```

Open <http://127.0.0.1:5180>. The pill in the top right shows **backend: ready** when the backend and its stores are reachable.

## Mock data or live Vaagai data

The backend decides. In the sound-bus `.env`:

| Want | Set |
|---|---|
| Fake buses (safe default) | `BUS_SUPPLIER=mock` |
| Real Vaagai trips (read-only here) | `BUS_SUPPLIER=vaagai`, `VAAGAI_BASE_URL=https://ops.vaagaibus.com/api`, `VAAGAI_USERNAME`, `VAAGAI_TOKEN` |

Restart the backend after changing it. This site only searches, so it never books or cancels anything.

## Live site (Vercel) and your laptop backend

The deployed site can use a backend running on your laptop. Run `run-backend.bat` in the backend folder. It prints a link like `https://soundbus-web.vercel.app/?api=https://xxxx.trycloudflare.com`. Open it, and the site remembers that address in your browser. Only Cloudflare tunnel addresses and `localhost` are accepted. Add `?api=reset` to forget it.

## How it connects

The browser calls `/api/...` on this site's own server. Vite forwards it to the backend and removes the `/api` prefix, so **no CORS setup is needed**. To point at a different backend, copy `.env.example` to `.env.local` and change `VITE_API_TARGET`.

The port is fixed at **5180** on purpose, because 5173 and 5174 are often taken by other projects. If 5180 is busy, Vite stops with an error instead of quietly using another port.

## What each part uses

| UI | Backend call |
|---|---|
| Status pill | `GET /ready` |
| From list | `GET /origins?date=` |
| To list (after choosing From) | `GET /destinations?from=&date=` |
| "Any station" checkbox | `GET /stations` (all stations) |
| Search | `GET /trips/search?from=&to=&date=&ac=&seatType=&sort=&maxPrice=` |

The From and To lists come from the supplier's list of trips for that day. It is a shortlist, so a pair can still return "No buses". That is normal and shows as an empty result, not an error.
