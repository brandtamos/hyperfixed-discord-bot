'use strict';

const { MAX_MESSAGE_LENGTH } = require('./send.js');

const CODE_FENCE = '```';

async function getFlightWx(type, airport) {
  const url = `https://aviationweather.gov/api/data/${type}?ids=${encodeURIComponent(airport)}&format=raw`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`HTTP error: ${response.status}`);
  }

  const data = await response.text();
  return data.replace(/ \$$/, "") ?? null;
}

async function wx(type, msg) {
 
  let response = '';

  const parts = (msg.content || '').split(" ");
  const airport = parts[1];

  if (!airport) {
    response = 'I need an ICAO airport code to give you a ' + type.toUpperCase() + '.';
  } else if (!/^[A-Za-z]{4}$/.test(airport)) {
    response = 'Incorrect airport code, use ICAO code (4 letters).';
  } else {
    try {
      const data = await getFlightWx(type, airport.toLowerCase());
      if (!data || data.length < 1) {
        response = `\`${airport}\` is not a valid ICAO airport code, or the API does not know about it.`;
      } else {
        // the text comes from elsewhere: it must not close the code block or push the message over the limit
        const text = data.replaceAll('`', "'").slice(0, MAX_MESSAGE_LENGTH - 2 * CODE_FENCE.length);
        response = CODE_FENCE + text + CODE_FENCE;
      }
    } catch (err) {
      console.error('Weather lookup failed:', err);
      response = 'Sorry, the weather service is unavailable right now. Try again later.';
    }
  }

  if (response.length > 0) {
    await msg.channel.send(response);
  }

}

exports.wx = wx 
