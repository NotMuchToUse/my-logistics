# Vietstar Logistics — Web Customer

React, TypeScript, Vite, Tailwind CSS and Shadcn UI application for Vietstar
Logistics customers. The codebase is organized by feature under `src/features`,
with shared contracts, API configuration, authentication and routing under
`src/core`.

## Development

```sh
npm install
npm run dev
```

Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to the PHP API
(defaults to `http://localhost:8000` in Vite development). This application
uses the real API; it has no mock-data mode or automatic mock fallback.
Configure the backend database and `CORS_ALLOWED_ORIGINS` to include the
frontend origin.

The customer UI calls implemented backend routes for authentication, public
tracking, branches, rate calculation, address book, and pickup requests. The
backend does not currently provide a customer shipment-history route, so
`/customer/shipments` shows pickup-request history only and explains that
limitation rather than calling an internal shipment endpoint.

## Validation

```sh
npm run build
npm run lint
```
