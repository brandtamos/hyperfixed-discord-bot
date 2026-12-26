jest.mock('node-persist', () => {
    const values = new Map();
    return {
        init: jest.fn().mockResolvedValue(undefined),
        getItem: jest.fn(async key => values.get(key)),
        setItem: jest.fn(async (key, value) => { values.set(key, value); }),
    };
});

describe('big dog of the week', () => {
    const NOW = new Date('2026-12-25T12:00:00Z').getTime();
    const DAY = 24 * 60 * 60 * 1000;
    let bigDog;
    let storage;
    let msg;

    const members = (...names) => names.map(username => ({ user: { username } }));
    // the Big Dog is tagged, so these messages may ping people (not roles or @everyone)
    const tagging = content => ({ content, allowedMentions: { parse: ['users'] } });

    beforeEach(async () => {
        jest.resetModules(); // the module remembers names between calls
        jest.useFakeTimers({ now: NOW, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
        jest.spyOn(console, 'error').mockImplementation(() => {});
        storage = require('node-persist');
        bigDog = require('./bigDogOfTheWeek');
        msg = {
            content: '',
            guild: { members: { fetch: jest.fn().mockResolvedValue(members('rex')) } },
            channel: { send: jest.fn().mockResolvedValue({}) },
            reply: jest.fn().mockResolvedValue({}),
        };
    });
    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    describe('pickRandomMember', () => {
        it('should send the name of a member', async () => {
            await bigDog.pickRandomMember(msg);
            expect(msg.channel.send).toHaveBeenCalledWith('rex');
        });

        it('should ask Discord for the members at most once every 5 minutes', async () => {
            await bigDog.pickRandomMember(msg);
            await bigDog.pickRandomMember(msg);
            expect(msg.guild.members.fetch).toHaveBeenCalledTimes(1);
            await jest.advanceTimersByTimeAsync(5 * 60 * 1000 + 1);
            await bigDog.pickRandomMember(msg);
            expect(msg.guild.members.fetch).toHaveBeenCalledTimes(2);
        });

        it('should fall back to the names from last time when Discord does not answer', async () => {
            await bigDog.pickRandomMember(msg);
            await jest.advanceTimersByTimeAsync(DAY);
            msg.guild.members.fetch.mockRejectedValue(new Error('timeout'));
            await bigDog.pickRandomMember(msg);
            expect(msg.channel.send).toHaveBeenCalledTimes(2);
            expect(msg.channel.send).toHaveBeenLastCalledWith('rex');
        });

        it('should say so when there are no names to fall back to', async () => {
            msg.guild.members.fetch.mockRejectedValue(new Error('timeout'));
            await bigDog.pickRandomMember(msg);
            expect(msg.channel.send).toHaveBeenCalledWith(expect.stringContaining('could not get the list of members'));
        });
    });

    describe('setBigDog and getCurrentBigDog', () => {
        it('should remember the big dog for 7 days', async () => {
            msg.content = '!setbigdog rex';
            await bigDog.setBigDog(msg);
            expect(msg.channel.send).toHaveBeenLastCalledWith(tagging('rex is Big Dog of the Week'));

            jest.setSystemTime(NOW + 7 * DAY);
            await bigDog.getCurrentBigDog(msg);
            expect(msg.channel.send).toHaveBeenLastCalledWith(tagging('The current Big Dog of the Week is rex'));

            msg.content = '!setbigdog <@123456789012345678>';
            await bigDog.setBigDog(msg);
            expect(msg.channel.send).toHaveBeenLastCalledWith(tagging('<@123456789012345678> is Big Dog of the Week'));

            jest.setSystemTime(NOW + 14 * DAY + 1);
            await bigDog.getCurrentBigDog(msg);
            expect(msg.channel.send).toHaveBeenLastCalledWith('There is not currently a Big Dog of the Week');
        });

        it('should announce a name that does not fit in one message', async () => {
            msg.content = `!setbigdog ${'x'.repeat(1989)}`;
            await bigDog.setBigDog(msg);
            await bigDog.getCurrentBigDog(msg);
            const sent = msg.channel.send.mock.calls.map(([message]) => message.content);
            expect(sent.every(text => text.length <= 2000)).toBe(true);
            expect(sent.join('')).toBe(`${'x'.repeat(1989)} is Big Dog of the WeekThe current Big Dog of the Week is ${'x'.repeat(1989)}`);
        });

        it('should say so when there never was a big dog', async () => {
            await bigDog.getCurrentBigDog(msg);
            expect(msg.channel.send).toHaveBeenCalledWith('There is not currently a Big Dog of the Week');
        });

        it('should ask for a name when there is none', async () => {
            msg.content = '!setbigdog';
            await bigDog.setBigDog(msg);
            expect(storage.setItem).not.toHaveBeenCalled();
            expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('!setbigdog'));
        });
    });
});
