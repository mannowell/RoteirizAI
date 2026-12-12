'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const hotelsService = require('../services/hotelsService');

beforeEach(() => {
  delete process.env.HOTELS_API_KEY;
  delete process.env.SERPAPI_API_KEY;
});

test('sem chave de hotéis: isConfigured é falso e getHotelOffers falha com erro claro', async () => {
  assert.equal(hotelsService.isConfigured(), false);
  await assert.rejects(
    () =>
      hotelsService.getHotelOffers('Porto', {
        checkInDate: '2027-03-15',
        checkOutDate: '2027-03-18',
        people: 2,
      }),
    (error) => error.code === 'MISSING_HOTELS_API_KEY' && error.status === 503
  );
  assert.match(hotelsService.MISSING_KEY_WARNING, /HOTELS_API_KEY/);
  assert.match(hotelsService.MISSING_KEY_WARNING, /250 pesquisas\/mês/);
});

test('placeholder conta como chave em falta; alias SERPAPI_API_KEY é aceite', () => {
  process.env.HOTELS_API_KEY = 'SUA_CHAVE_SERPAPI_AQUI';
  assert.equal(hotelsService.isConfigured(), false);
  process.env.SERPAPI_API_KEY = 'chave-real-de-teste';
  assert.equal(hotelsService.isConfigured(), true);
});

test('normalizeStayDates: viagem de um dia consulta 1 noite', () => {
  assert.deepEqual(hotelsService.normalizeStayDates('2027-03-15', '2027-03-15'), {
    checkInDate: '2027-03-15',
    checkOutDate: '2027-03-16',
    nights: 1,
  });
  assert.deepEqual(hotelsService.normalizeStayDates('2027-03-15', '2027-03-18'), {
    checkInDate: '2027-03-15',
    checkOutDate: '2027-03-18',
    nights: 3,
  });
});

test('buildSearchParams: engine google_hotels, adultos limitados a 6, sem chave', () => {
  const params = hotelsService.buildSearchParams('Porto', {
    checkInDate: '2027-03-15',
    checkOutDate: '2027-03-18',
    people: 20,
  });
  assert.equal(params.engine, 'google_hotels');
  assert.equal(params.q, 'hotéis em Porto');
  assert.equal(params.check_in_date, '2027-03-15');
  assert.equal(params.check_out_date, '2027-03-18');
  assert.equal(params.adults, 6);
  assert.equal(params.currency, 'EUR');
  assert.equal('api_key' in params, false);
});

test('mapHotelOffers expõe só dados reais do Google Hotels, ordenados por preço', () => {
  const properties = [
    {
      name: 'Hotel Exemplo B',
      type: 'hotel',
      link: 'https://www.google.com/travel/hotels/entity/exemplo-b',
      rate_per_night: { lowest: '€120', extracted_lowest: 120 },
      total_rate: { lowest: '€360', extracted_lowest: 360 },
      overall_rating: 4.5,
      reviews: 1234,
      extracted_hotel_class: 4,
      amenities: ['Wi-Fi gratuito', 'Pequeno-almoço'],
      images: [{ thumbnail: 'https://example.com/b.jpg' }],
      gps_coordinates: { latitude: 41.15, longitude: -8.61 },
    },
    {
      name: 'Hotel Exemplo A',
      type: 'hotel',
      link: 'https://www.google.com/travel/hotels/entity/exemplo-a',
      rate_per_night: { lowest: '€80', extracted_lowest: 80 },
      total_rate: { lowest: '€240', extracted_lowest: 240 },
      // Sem overall_rating/reviews/classe: ficam a null, nunca inventados.
    },
    { name: 'Sem preço', link: 'https://example.com/sem-preco' },
    { rate_per_night: { extracted_lowest: 50 } }, // sem nome: descartado
  ];
  const hotels = hotelsService.mapHotelOffers(properties, {
    currency: 'EUR',
    nights: 3,
  });
  assert.equal(hotels.length, 2);
  assert.equal(hotels[0].name, 'Hotel Exemplo A'); // total real mais baixo primeiro
  assert.deepEqual(hotels[0].pricePerNight, { amount: 80, currency: 'EUR' });
  assert.deepEqual(hotels[0].totalPrice, { amount: 240, currency: 'EUR' });
  assert.equal(hotels[0].nights, 3);
  assert.equal(hotels[0].rating, null);
  assert.equal(hotels[0].reviews, null);
  assert.equal(hotels[0].hotelClass, null);
  assert.deepEqual(hotels[0].amenities, []);
  assert.equal(hotels[1].rating, 4.5);
  assert.equal(hotels[1].reviews, 1234);
  assert.equal(hotels[1].hotelClass, 4);
  assert.match(hotels[1].link, /^https:\/\//);
  assert.equal(hotels[1].source, 'Google Hotels via SerpApi');
  assert.match(hotels[1].priceNote, /Google Hotels via SerpApi/);
});

test('mapHotelOffers rejeita links não-https e entradas inválidas', () => {
  const hotels = hotelsService.mapHotelOffers(
    [
      {
        name: 'Hotel Link Mau',
        link: 'javascript:alert(1)',
        rate_per_night: { extracted_lowest: 60 },
      },
      null,
      'texto',
    ],
    { currency: 'EUR', nights: 1 }
  );
  assert.equal(hotels.length, 1);
  assert.equal(hotels[0].link, null);
  assert.equal(hotels[0].totalPrice, null);
  assert.deepEqual(hotelsService.mapHotelOffers(undefined), []);
});
