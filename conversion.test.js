const { make, unitMap, conversions, conversionUnit } = require('./conversion');

describe('conversion unit tests', () => {
  it('should correctly convert units', () => {
    expect(make('20km')).toBe('20 km = 12.43 mi\n');
    expect(make('12mi')).toBe('12 mi = 19.31 km\n');
    expect(make('70F')).toBe('70 F = 21.11 °C\n');
    expect(make('21C')).toBe('21 C = 69.8 °F\n');
  });

  it('should handle multiple values in a single message', () => {
    const conversions = make('It is 20km, 12mi, 70F, and 21C.').trim().split('\n');
    expect(conversions).toEqual([
      '20 km = 12.43 mi',
      '12 mi = 19.31 km',
      '70 F = 21.11 °C',
      '21 C = 69.8 °F',
    ]);
  });

  it('should handle negative values', () => {
    expect(make('-20km')).toBe('-20 km = -12.43 mi\n');
    expect(make('-4F')).toBe('-4 F = -20 °C\n');
  });

  it('should handle different unit spellings', () => {
    expect(make('20 kilometers')).toBe('20 km = 12.43 mi\n');
    expect(make('12 miles')).toBe('12 mi = 19.31 km\n');
  });

  it('should handle floating point numbers', () => {
    expect(make('1.60934km')).toBe('1.60934 km = 1 mi\n');
    expect(make('0.621371mi')).toBe('0.621371 mi = 1 km\n');
    expect(make('69.8F')).toBe('69.8 F = 21 °C\n');
  });

  it('should not use fp precision if not necessary', () => {
    expect(make('20 km')).toBe('20 km = 12.43 mi\n');
    expect(make('20 mi')).toBe('20 mi = 32.19 km\n');
  });

  it('should handle symbolically coddled expressions', () => {
    expect(make('~2.5 meters')).toBe('2.5 m = 8.2 ft\n');
    expect(make('2.5 meters)')).toBe('2.5 m = 8.2 ft\n');
    expect(make('(~2.5 meters)')).toBe('2.5 m = 8.2 ft\n');
    expect(make('*2.5 meters*')).toBe('2.5 m = 8.2 ft\n');
    expect(make('*-2.5 meters*')).toBe('-2.5 m = -8.2 ft\n');
    expect(make('`-2.5 meters`')).toBe('-2.5 m = -8.2 ft\n');
    expect(make('-2.5 meters?')).toBe('-2.5 m = -8.2 ft\n');
    expect(make('-2.5 meters:')).toBe('-2.5 m = -8.2 ft\n');
  });

  it('should have a conversion for every unit defined', () => {
    const units = new Set(Object.values(unitMap));
    for (const unit of units) {
      // Check the conversion functions
      expect(conversions).toHaveProperty(unit);
      expect(typeof conversions[unit]).toBe('function');
      // Check the target units
      expect(conversionUnit).toHaveProperty(unit);
    }
  });

  // [message, expected answer without the line breaks at the end]
  const table = cases => it.each(cases)('%j -> %j', (text, expected) => expect(make(text).trim()).toBe(expected));

  describe('links and Discord markup', () => table([
    ['https://example.com/5km-run', ''],
    ['https://shop.com/item?size=10in&w=5kg', ''],
    ['<https://a.com/5m>', ''],
    ['www.site.com/5km', ''],
    ['example.com/5km', ''],
    ['[a 5 km run](https://a.com/6km)', '5 km = 3.11 mi'],
    ['ran 5 km today https://a.com/6km and 3 miles', '5 km = 3.11 mi\n3 mi = 4.83 km'],
    ['<@123456789012345678> 5 km', '5 km = 3.11 mi'],
    ['<:5m:123456789012345678>', ''],
    ['```\nwidth = 5 km\n```', ''],
    ['photo_5m.jpg 5m.jpg', ''],
  ]));

  describe('number formats', () => table([
    ['40,000 km', '40000 km = 24854.85 mi'],
    ['1,234,567 m', '1234567 m = 4050416.67 ft'],
    ['1.234.567 m', '1234567 m = 4050416.67 ft'],
    ['1,234.5 km', '1234.5 km = 767.08 mi'],
    ['1.234,5 km', '1234.5 km = 767.08 mi'],
    ['40 000 km', '40000 km = 24854.85 mi'],
    ['40\u00a0000 km', '40000 km = 24854.85 mi'],
    ["40'000 km", '40000 km = 24854.85 mi'],
    ['1,00,000 km', '100000 km = 62137.12 mi'],
    ['40k miles', '40000 mi = 64373.76 km'],
    ['1,5 km', '1.5 km = 0.93 mi'],
    ['0,125 kg', '0.125 kg = 0.28 lb'],
    ['0.500 kg', '0.5 kg = 1.1 lb'],
    ['.5 km', '0.5 km = 0.31 mi'],
    ['wait...5 km', '5 km = 3.11 mi'],
    ['1/2 mile', '0.5 mi = 0.8 km'],
    ['1/3 mile', '0.3333 mi = 0.54 km'],
    ['12/4 C', ''],
    ['1,000 000 m', ''],
    ['1 1/2 miles', '1.5 mi = 2.41 km'],
    ['\u22125 C', '-5 C = 23 °F'],
    ['1,2,3 km', ''],
    ['v1.5 m', ''],
    ['1.2.3 m', ''],
    ['12:30 m', ''],
    ['$5 m', ''],
    ['covid-19 c', ''],
  ]));

  // three digits after one comma or point: 1250 in some countries, 1.25 in others
  describe('numbers with two meanings', () => table([
    ['40.000 km', '40000 km = 24854.85 mi'],
    ['1,250 kg', '1250 kg = 2755.78 lb, or 1.25 kg = 2.76 lb'],
    ['1,500-2,000 km', '1500 to 2000 km = 932.06 to 1242.74 mi'],
    ['1.250-1.750 km', '1.25 to 1.75 km = 0.78 to 1.09 mi, or 1250 to 1750 km = 776.71 to 1087.4 mi'],
    ['1.250 kg', '1.25 kg = 2.76 lb, or 1250 kg = 2755.78 lb'],
  ]));

  describe('ranges', () => table([
    ['5-10 km', '5 to 10 km = 3.11 to 6.21 mi'],
    ['5 - 10 miles', '5 to 10 mi = 8.05 to 16.09 km'],
    ['5 to 10 km', '5 to 10 km = 3.11 to 6.21 mi'],
    ['90 or 95F', '90 or 95 F = 32.22 or 35 °C'],
    ['between 5 and 10 km', '5 and 10 km = 3.11 and 6.21 mi'],
    ['we are 4 and 5 km is far', '5 km = 3.11 mi'],
    ['-10 to -5 C', '-10 to -5 C = 14 to 23 °F'],
    ['5°C-10°C', '5 to 10 C = 41 to 50 °F'],
    ['5 ft - 10 in', '5 ft = 1.52 m\n10 in = 25.4 cm'],
    ['2024-12-25 m', ''],
  ]));

  describe('feet and inches', () => table([
    ['I am 5\'10"', '5 ft 10 in = 1.78 m'],
    ["I'm 5'10 and", '5 ft 10 in = 1.78 m'],
    ['5\u203210\u2033', '5 ft 10 in = 1.78 m'],
    ['5\' 10"', '5 ft 10 in = 1.78 m'],
    ['5 ft. 10 in.', '5 ft 10 in = 1.78 m'],
    ["he is 6'2", '6 ft 2 in = 1.88 m'],
    ['5 ft 10 in', '5 ft 10 in = 1.78 m'],
    ['5 feet 10 inches tall', '5 ft 10 in = 1.78 m'],
    ['5ft10', '5 ft 10 in = 1.78 m'],
    ['6 foot 2.', '6 ft 2 in = 1.88 m'],
    ['cut 6 ft 2 times', '6 ft = 1.83 m'],
  ]));

  describe('pounds and ounces', () => table([
    ['7 lb 3 oz', '7 lb 3 oz = 3.26 kg'],
    ['7lbs, 3oz', '7 lb 3 oz = 3.26 kg'],
    ['7 pounds and 3 ounces', '7 lb 3 oz = 3.26 kg'],
    ['7 lb 20 oz', '7 lb = 3.18 kg\n20 oz = 566.99 g'],
  ]));

  describe('messages that already have the conversion', () => table([
    ['20°C (68°F)', ''],
    ['it is 90F/32C', ''],
    ['20°C (70°F)', ''],
    ['between 5 and 10 km (3 and 6 mi)', ''],
    ['5 km (3.1 miles)', ''],
    ['6 ft (1.83 m)', ''],
    ['5 km and 10 miles', '5 km = 3.11 mi\n10 mi = 16.09 km'],
    ['20C here but 85F there', '20 C = 68 °F\n85 F = 29.44 °C'],
  ]));

  describe('words that look like units', () => table([
    ['I have 5 in my bag', ''],
    ['born 1990 in Ohio', ''],
    ['1 in 10 people', ''],
    ['a 5G phone and 5M users', ''],
    ['jag har 5 för dig', ''],
    ['a 7-in-1 tool', ''],
    ['5 C\'s', ''],
    ['5 in', '5 in = 12.7 cm'],
    ['a 12 in pizza', '12 in = 30.48 cm'],
    ['5 in wide', '5 in = 12.7 cm'],
    ['5 in x 7 in', '5 in = 12.7 cm\n7 in = 17.78 cm'],
    ['10in screen', '10 in = 25.4 cm'],
  ]));

  describe('casual ways to write a temperature', () => {
    it.each(['90F', '90f', '90 F', '90 f', '90°F', '90° F', '90 °F', '90º F', '90˚F', '90℉', '90 deg F', '90degF', '90 deg. F',
      '90degrees F', '90 degrees F', '90-degree F', '90 fahrenheit', '90Fahrenheit', '90 farenheit', '90 degrees Farenheight',
      'its 90F, lol', '"90F"', '90F!!', '90F...', '~90F', '90F-ish', '90F°', '90F\u{1F975}',
    ])('%j', text => expect(make(text)).toBe('90 F = 32.22 °C\n'));

    it.each(['39C', '39c', '39 C', '39°C', '39 °c', '39℃', '39 Celsius', '39celsius', '39 celcius', '39 degrees celcius',
      '39 centigrade', '39 deg C', '39 grader C', '39 Grad Celsius', '39 grados celsius', '39,0 °C',
    ])('%j', text => expect(make(text)).toBe('39 C = 102.2 °F\n'));

    table([
      ['minus 5 F', '-5 F = -20.56 °C'],
      ['negative 10 degrees C', '-10 C = 14 °F'],
      ['39 degrees', ''],
    ]);
  });

  describe('spellings and speeds', () => table([
    ['5 kms', '5 km = 3.11 mi'],
    ['10 kilometres', '10 km = 6.21 mi'],
    ['3 metres', '3 m = 9.84 ft'],
    ['5 centimetres', '5 cm = 1.97 in'],
    ['20 degrees celsius', '20 C = 68 °F'],
    ['20 ° C', '20 C = 68 °F'],
    ['a 10-mile run', '10 mi = 16.09 km'],
    ['5  km', '5 km = 3.11 mi'],
    ['5\nkm', ''],
    ['5 kilos', '5 kg = 11.02 lb'],
    ['5 kilogrammes', '5 kg = 11.02 lb'],
    ['60 miles per hour', '60 mph = 96.56 km/h'],
    ['100 kilometres an hour', '100 km/h = 62.14 mph'],
    ['60 miles/hour', '60 mph = 96.56 km/h'],
    ['I ran 5 km.Then more', '5 km = 3.11 mi'],
    ['100 km/hr', '100 km/h = 62.14 mph'],
    ['100 km/h', '100 km/h = 62.14 mph'],
    ['60 mph', '60 mph = 96.56 km/h'],
    ['5 m/s', ''],
    ['5 km\u00b2', ''],
  ]));

  it('should stay fast on a long message made to slow it down', () => {
    const start = performance.now();
    for (const part of ['a.', 'a-', '1-', '1.', '<@', '1 ', '1,111', '5km-1']) make(part.repeat(2000).slice(0, 4000));
    expect(performance.now() - start).toBeLessThan(1000);
  });

  describe('results', () => table([
    ['1000 g', '1000 g = 35.27 oz'],
    ['0.001 km', '0.001 km = 0.00062 mi'],
  ]));
});
