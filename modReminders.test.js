const { Collection } = require('discord.js');

jest.mock('node-persist', () => {
    const values = new Map();
    return {
        init: jest.fn().mockResolvedValue(undefined),
        getItem: jest.fn(async key => values.get(key)),
        setItem: jest.fn(async (key, value) => { values.set(key, value); }),
    };
});

describe('mod reminders', () => {
    let modReminders;
    let history; // what is in the reminder channel, oldest first
    let reminderChannel;
    let responseChannel;

    const at = time => jest.setSystemTime(new Date(time));
    const posted = () => responseChannel.send.mock.calls.map(([message]) => message.content);

    beforeEach(() => {
        jest.resetModules(); // forget that today's reminders were posted
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
        modReminders = require('./modReminders');
        history = [];
        reminderChannel = {
            messages: {
                // like Discord: newest first, at most 100 at a time
                fetch: jest.fn(async ({ limit, before }) => {
                    const older = before ? history.slice(0, history.findIndex(m => m.id === before)) : history;
                    return new Collection(older.slice(-limit).reverse().map(m => [m.id, m]));
                }),
            },
        };
        responseChannel = { send: jest.fn().mockResolvedValue({}) };
    });
    afterEach(() => jest.useRealTimers());

    const remember = (...contents) => contents.forEach(content => {
        const id = String(history.length + 1);
        history.push({ id, content, url: `https://discord.test/${id}` });
    });
    const poll = () => modReminders.loop(reminderChannel, responseChannel);

    it('should not download the history before 11:00 UTC', async () => {
        remember('12-25 Christmas');
        at('2026-12-25T10:59:59Z');
        await poll();
        expect(reminderChannel.messages.fetch).not.toHaveBeenCalled();
        expect(posted()).toEqual([]);
    });

    it('should post the reminders of today at 11:00 UTC', async () => {
        remember('12-25 Christmas', '2020-12-25 First episode', '2026-12-25 Audit day', '12-26 Tomorrow', '2020-11-25 Other month', '2031-12-25 Another year', 'just chatting');
        at('2026-12-25T11:00:00Z');
        await poll();
        expect(posted()).toEqual([
            'Grand timezone perverts! Today is 12/25 (US). You have asked me to remind you of the following:\n'
            + '- Christmas [#](https://discord.test/1)\n'
            + '- First episode [6 years ago] [#](https://discord.test/2)\n'
            + '- Audit day [#](https://discord.test/3)',
        ]);
    });

    it('should be able to ping people and roles, but never everyone', async () => {
        remember('12-25 <@123> @everyone Christmas');
        at('2026-12-25T11:00:00Z');
        await poll();
        expect(responseChannel.send.mock.calls[0][0].allowedMentions).toEqual({ parse: ['users', 'roles'] });
    });

    it('should stay silent when there is nothing for today', async () => {
        remember('12-26 Tomorrow');
        at('2026-12-25T11:00:00Z');
        await poll();
        expect(posted()).toEqual([]);
    });

    it('should post once a day, however often it is called', async () => {
        remember('12-25 Christmas', '12-26 Boxing Day');
        for (const time of ['11:00:00', '11:00:30', '11:01:00', '23:59:00']) {
            at(`2026-12-25T${time}Z`);
            await poll();
        }
        expect(posted()).toHaveLength(1);
        expect(reminderChannel.messages.fetch.mock.calls.length).toBeLessThanOrEqual(2);
        at('2026-12-26T11:00:00Z');
        await poll();
        expect(posted()).toHaveLength(2);
        expect(posted()[1]).toContain('Boxing Day');
    });

    it('should catch up when the bot was down at 11:00', async () => {
        remember('12-25 Christmas');
        at('2026-12-25T14:30:00Z');
        await poll();
        expect(posted()).toHaveLength(1);
    });

    it('should try again the next minute when Discord does not answer', async () => {
        remember('12-25 Christmas');
        at('2026-12-25T11:00:00Z');
        reminderChannel.messages.fetch.mockRejectedValueOnce(new Error('500'));
        await expect(poll()).rejects.toThrow('500');
        at('2026-12-25T11:01:00Z');
        await poll();
        expect(posted()).toHaveLength(1);
    });

    it('should not repeat itself every minute when the answer channel refuses the message', async () => {
        remember('12-25 Christmas');
        at('2026-12-25T11:00:00Z');
        responseChannel.send.mockRejectedValue(new Error('Missing Permissions'));
        await expect(poll()).rejects.toThrow('Missing Permissions');
        at('2026-12-25T11:01:00Z');
        await poll();
        expect(posted()).toHaveLength(1);
    });

    it('should split a long list into messages that Discord accepts', async () => {
        remember(...Array.from({ length: 40 }, (_, i) => `12-25 Reminder ${i} ${'x'.repeat(90)}`));
        at('2026-12-25T11:00:00Z');
        await poll();
        expect(posted().length).toBeGreaterThan(1);
        expect(posted().every(text => text.length <= 2000)).toBe(true);
        expect(posted().join('\n').match(/Reminder \d+/g)).toHaveLength(40);
    });

    it('should read the whole history, 100 messages at a time', async () => {
        remember('12-25 The oldest one', ...Array.from({ length: 250 }, (_, i) => `01-01 filler ${i}`));
        at('2026-12-25T11:00:00Z');
        await poll();
        expect(posted()[0]).toContain('The oldest one');
        expect(reminderChannel.messages.fetch).toHaveBeenCalledTimes(4);
    });
});
