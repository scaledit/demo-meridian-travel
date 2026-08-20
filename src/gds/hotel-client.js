/**
 * Travelport uAPI v52 hotel availability shopping (HotelService) for
 * Meridian Travel Group. Same auth model as the air client.
 */

const axios = require('axios');
const xml2js = require('xml2js');

const HOTEL_SERVICE_URL =
  (process.env.TRAVELPORT_UAPI_BASE ||
    'https://americas.universal-api.pp.travelport.com/B2BGateway/connect/uAPI') + '/HotelService';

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
 * Hotel availability search (HotelSearchAvailabilityReq) by city + stay dates.
 */
async function searchHotels({ cityCode, checkIn, checkOut, adults = 1 }) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <hot:HotelSearchAvailabilityReq xmlns:hot="http://www.travelport.com/schema/hotel_v52_0"
        xmlns:com="http://www.travelport.com/schema/common_v52_0"
        TargetBranch="${TARGET_BRANCH}">
      <com:BillingPointOfSaleInfo OriginApplication="UAPI"/>
      <hot:HotelSearchLocation>
        <hot:HotelLocation Location="${cityCode}"/>
      </hot:HotelSearchLocation>
      <hot:HotelSearchModifiers NumberOfAdults="${adults}" ProviderCode="1G"/>
      <hot:HotelStay>
        <hot:CheckinDate>${checkIn}</hot:CheckinDate>
        <hot:CheckoutDate>${checkOut}</hot:CheckoutDate>
      </hot:HotelStay>
    </hot:HotelSearchAvailabilityReq>
  </soapenv:Body>
</soapenv:Envelope>`;
  const res = await axios.post(HOTEL_SERVICE_URL, body, { headers: soapHeaders() });
  return xml2js.parseStringPromise(res.data, { explicitArray: false });
}

module.exports = { searchHotels };
