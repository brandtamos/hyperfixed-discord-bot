const { wx } = require('./flightwx');

describe('flight weather', () => {
    const realFetch = global.fetch;
    let msg;

    const answer = (text, status = 200) => global.fetch.mockResolvedValue({ ok: status < 400, status, text: async () => text });
    const sent = () => msg.channel.send.mock.calls[0][0];

    beforeEach(() => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        global.fetch = jest.fn();
        msg = { content: '', channel: { send: jest.fn().mockResolvedValue({}) } };
    });
    afterEach(() => {
        global.fetch = realFetch;
        jest.restoreAllMocks();
    });

    it.each([['metar', '!metar KJFK'], ['taf', '!taf kjfk']])('should ask for the %s of one airport', async (type, content) => {
        answer('KJFK 251151Z 31008KT 10SM FEW250 04/M06 A3021 $');
        msg.content = content;
        await wx(type, msg);
        expect(global.fetch.mock.calls[0][0]).toBe(`https://aviationweather.gov/api/data/${type}?ids=kjfk&format=raw`);
        expect(sent()).toBe('```KJFK 251151Z 31008KT 10SM FEW250 04/M06 A3021```');
    });

    it('should ask for a code when there is none', async () => {
        msg.content = '!metar';
        await wx('metar', msg);
        expect(sent()).toBe('I need an ICAO airport code to give you a METAR.');
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it.each(['a&b=', 'KJ#K', 'KJ?K', 'K%26', '../x', 'KJ/K', 'KJFKX', 'JFK', 'éééé'])('should not send "%s" to the weather service', async code => {
        msg.content = `!metar ${code}`;
        await wx('metar', msg);
        expect(global.fetch).not.toHaveBeenCalled();
        expect(sent()).toBe('Incorrect airport code, use ICAO code (4 letters).');
    });

    it('should say so when the airport is not known', async () => {
        answer('');
        msg.content = '!metar ZZZZ';
        await wx('metar', msg);
        expect(sent()).toContain('not a valid ICAO airport code');
    });

    it.each([400, 404, 429, 500, 503])('should apologise for HTTP status %i', async status => {
        answer('error', status);
        msg.content = '!metar KJFK';
        await wx('metar', msg);
        expect(sent()).toContain('weather service is unavailable');
    });

    it('should apologise when the network fails', async () => {
        global.fetch.mockRejectedValue(new TypeError('fetch failed'));
        msg.content = '!taf KJFK';
        await wx('taf', msg);
        expect(sent()).toContain('weather service is unavailable');
    });

    it('should stay inside its code block and within the 2000 characters Discord allows', async () => {
        answer('```@everyone'.repeat(400));
        msg.content = '!taf KJFK';
        await wx('taf', msg);
        expect(sent().length).toBeLessThanOrEqual(2000);
        expect(sent().slice(3, -3)).not.toContain('`');
    });

    it('should hand a refused send to the caller, who logs it', async () => {
        answer('KJFK 251151Z');
        msg.content = '!metar KJFK';
        msg.channel.send.mockRejectedValue(new Error('Missing Permissions'));
        await expect(wx('metar', msg)).rejects.toThrow('Missing Permissions');
    });
});
