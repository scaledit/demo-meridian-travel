/**
 * Meridian Travel Group — booking middleware entry point.
 * REST facade (see openapi.json) over the Travelport uAPI clients.
 */

const express = require('express');
const gds = require('./gds/travelport-client');
const hotels = require('./gds/hotel-client');

const app = express();
app.use(express.json());

// --- Air ---------------------------------------------------------------

app.post('/api/flights/search', async (req, res) => {
  try {
    const results = await gds.searchFlights(req.body);
    res.json(results);
  } catch (err) {
    res.status(502).json({ error: 'GDS search failed', detail: err.message });
  }
});

app.post('/api/flights/price', async (req, res) => {
  try {
    const priced = await gds.priceItinerary(req.body.segments, req.body.passengers);
    res.json(priced);
  } catch (err) {
    res.status(502).json({ error: 'GDS pricing failed', detail: err.message });
  }
});

// --- Bookings ----------------------------------------------------------

app.post('/api/bookings', async (req, res) => {
  try {
    const booking = await gds.createBooking(req.body);
    res.status(201).json(booking);
  } catch (err) {
    res.status(502).json({ error: 'PNR create failed', detail: err.message });
  }
});

app.get('/api/bookings/:locator', async (req, res) => {
  try {
    const record = await gds.retrieveBooking(req.params.locator);
    res.json(record);
  } catch (err) {
    res.status(502).json({ error: 'Universal Record retrieve failed', detail: err.message });
  }
});

app.post('/api/bookings/:locator/tickets', async (req, res) => {
  try {
    const ticket = await gds.issueTicket({
      airReservationLocator: req.params.locator,
      fop: req.body.formOfPayment,
    });
    res.status(201).json(ticket);
  } catch (err) {
    res.status(502).json({ error: 'Ticketing failed', detail: err.message });
  }
});

// --- Hotels ------------------------------------------------------------

app.post('/api/hotels/search', async (req, res) => {
  try {
    const availability = await hotels.searchHotels(req.body);
    res.json(availability);
  } catch (err) {
    res.status(502).json({ error: 'Hotel availability failed', detail: err.message });
  }
});

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'meridian-booking-service' }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`meridian-booking-service listening on :${port}`));
