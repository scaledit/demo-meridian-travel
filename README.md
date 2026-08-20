# Meridian Travel Group — Booking Middleware

> **Demo fixture.** Meridian Travel Group is a fictional mid-market travel management
> company used to demonstrate AptForge migration projects. All code is representative
> of a typical agency integration; no real credentials, PCCs, or customer data.

Node.js booking middleware that fronts Meridian's agent desktop and OBT. All GDS
content is sourced from **Travelport Universal API (uAPI) v52** over SOAP:

- Air low-fare shopping, pricing, booking (PNR create), ticketing
- Universal Record retrieve / queue management
- Hotel availability shopping

## Architecture

```
agent desktop / OBT
        │  REST (openapi.json)
        ▼
  src/server.js (Express)
        │
        ▼
  src/gds/travelport-client.js   ← uAPI SOAP request builders (air, booking, ticketing)
  src/gds/hotel-client.js        ← uAPI hotel availability
        │  SOAP/XML
        ▼
  Travelport Universal API (pre-production gateway)
```

## Why this repo exists

Typical of the ~2,000-file production estates agencies run on legacy GDS
integrations: hand-built XML request builders, header-based auth
(`XAUTH_TRAVELPORT_ACCESSGROUP`), provider-coded PNR flows (`providerCode: "1G"`),
and no abstraction layer — exactly the shape AptForge's source analysis,
GDS fingerprinting, and migration planning are built to handle.

## Run

```bash
npm install
TRAVELPORT_USER=... TRAVELPORT_PASSWORD=... TRAVELPORT_ACCESS_GROUP=... npm start
```
