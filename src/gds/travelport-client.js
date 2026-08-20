/**
 * Travelport Universal API (uAPI) v52 client — air shopping, pricing, booking,
 * ticketing, and Universal Record retrieval for Meridian Travel Group.
 *
 * All requests are hand-built SOAP/XML against the uAPI AirService /
 * UniversalRecordService endpoints, authenticated with Basic auth plus the
 * XAUTH_TRAVELPORT_ACCESSGROUP header. PNRs are created against provider 1G
 * (Galileo) under Meridian's pseudo city codes.
 */

const axios = require('axios');
const xml2js = require('xml2js');

const UAPI_BASE = process.env.TRAVELPORT_UAPI_BASE ||
  'https://americas.universal-api.pp.travelport.com/B2BGateway/connect/uAPI';

const AIR_SERVICE_URL = `${UAPI_BASE}/AirService`;
const UNIVERSAL_SERVICE_URL = `${UAPI_BASE}/UniversalRecordService`;

const TARGET_BRANCH = process.env.TRAVELPORT_TARGET_BRANCH || 'P7182734';

function soapHeaders() {
  const token = Buffer.from(
    `Universal API/${process.env.TRAVELPORT_USER}:${process.env.TRAVELPORT_PASSWORD}`
  ).toString('base64');
  return {
    'Content-Type': 'text/xml;charset=UTF-8',
    Authorization: `Basic ${token}`,
    XAUTH_TRAVELPORT_ACCESSGROUP: process.env.TRAVELPORT_ACCESS_GROUP,
  };
}

/**
 * Low-fare shopping. Returns priced itinerary options for a city pair + date.
 */
async function searchFlights({ origin, destination, departureDate, cabin = 'Economy', adults = 1 }) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <air:LowFareSearchReq xmlns:air="http://www.travelport.com/schema/air_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0"
        TargetBranch="${TARGET_BRANCH}" ReturnUpsellFare="true">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      <air:SearchAirLeg>
        <air:SearchOrigin><com:CityOrAirport Code="${origin}"/></air:SearchOrigin>
        <air:SearchDestination><com:CityOrAirport Code="${destination}"/></air:SearchDestination>
        <air:SearchDepTime PreferredTime="${departureDate}"/>
      </air:SearchAirLeg>
      <air:AirSearchModifiers>
        <air:PreferredProviders><com:Provider Code="1G"/></air:PreferredProviders>
        <air:PreferredCabins><com:CabinClass Type="${cabin}"/></air:PreferredCabins>
      </air:AirSearchModifiers>
      <com:SearchPassenger Code="ADT" BookingTravelerRef="p1"/>
    </air:LowFareSearchReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(AIR_SERVICE_URL, body, { headers: soapHeaders() });
  return parseLowFareResponse(res.data);
}

/**
 * Re-price a selected itinerary before booking (AirPriceReq).
 */
async function priceItinerary(segments, passengers) {
  const segmentXml = segments
    .map(
      (s, i) => `<air:AirSegment Key="s${i}" Origin="${s.origin}" Destination="${s.destination}"
        Carrier="${s.carrier}" FlightNumber="${s.flightNumber}" DepartureTime="${s.departureTime}"
        ProviderCode="1G" ClassOfService="${s.bookingClass}"/>`
    )
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <air:AirPriceReq xmlns:air="http://www.travelport.com/schema/air_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0" TargetBranch="${TARGET_BRANCH}">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      <air:AirItinerary>${segmentXml}</air:AirItinerary>
      <air:AirPricingModifiers InventoryRequestType="DirectAccess"/>
      ${passengers.map((p, i) => `<com:SearchPassenger Code="${p.type}" Key="p${i}"/>`).join('\n')}
    </air:AirPriceReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(AIR_SERVICE_URL, body, { headers: soapHeaders() });
  return parsePriceResponse(res.data);
}

/**
 * Create the PNR (AirCreateReservationReq) from a priced solution.
 */
async function createBooking({ pricingSolution, travelers }) {
  const travelerXml = travelers
    .map(
      (t, i) => `<com:BookingTraveler Key="p${i}" TravelerType="${t.type}">
        <com:BookingTravelerName First="${t.firstName}" Last="${t.lastName}"/>
        <com:PhoneNumber Number="${t.phone}" Type="Mobile"/>
        <com:Email EmailID="${t.email}"/>
      </com:BookingTraveler>`
    )
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <univ:AirCreateReservationReq xmlns:univ="http://www.travelport.com/schema/universal_v52_0"
        xmlns:air="http://www.travelport.com/schema/air_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0"
        TargetBranch="${TARGET_BRANCH}" ProviderCode="1G">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      ${travelerXml}
      ${pricingSolution}
      <air:ActionStatus Type="TAW" TicketDate="T*" ProviderCode="1G"/>
    </univ:AirCreateReservationReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(UNIVERSAL_SERVICE_URL, body, { headers: soapHeaders() });
  return parseBookingResponse(res.data);
}

/**
 * Retrieve a Universal Record by locator (UniversalRecordRetrieveReq).
 */
async function retrieveBooking(universalRecordLocator) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <univ:UniversalRecordRetrieveReq xmlns:univ="http://www.travelport.com/schema/universal_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0" TargetBranch="${TARGET_BRANCH}">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      <univ:UniversalRecordLocatorCode>${universalRecordLocator}</univ:UniversalRecordLocatorCode>
    </univ:UniversalRecordRetrieveReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(UNIVERSAL_SERVICE_URL, body, { headers: soapHeaders() });
  return parseRetrieveResponse(res.data);
}

/**
 * Issue tickets for a held PNR (AirTicketingReq).
 */
async function issueTicket({ airReservationLocator, fop }) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <air:AirTicketingReq xmlns:air="http://www.travelport.com/schema/air_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0"
        TargetBranch="${TARGET_BRANCH}">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      <air:AirReservationLocatorCode>${airReservationLocator}</air:AirReservationLocatorCode>
      <air:AirTicketingModifiers>
        <com:FormOfPayment Type="${fop.type}"/>
      </air:AirTicketingModifiers>
    </air:AirTicketingReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(AIR_SERVICE_URL, body, { headers: soapHeaders() });
  return parseTicketResponse(res.data);
}

async function parseLowFareResponse(xml) {
  const parsed = await xml2js.parseStringPromise(xml, { explicitArray: false });
  return parsed;
}
const parsePriceResponse = parseLowFareResponse;
const parseBookingResponse = parseLowFareResponse;
const parseRetrieveResponse = parseLowFareResponse;
const parseTicketResponse = parseLowFareResponse;

module.exports = {
  searchFlights,
  priceItinerary,
  createBooking,
  retrieveBooking,
  issueTicket,
};
