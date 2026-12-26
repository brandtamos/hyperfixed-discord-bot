const HOME_MOD_ROLE = '500';

let mockLogin = async () => {};
jest.mock('discord.js', () => {
    const handlers = {};
    const client = {
        user: { id: 'bot' },
        channels: { cache: new Map(), fetch: jest.fn() },
        on: jest.fn((event, handler) => { handlers[event] = handler; }),
        once: jest.fn(),
        login: jest.fn(() => mockLogin()),
        destroy: jest.fn().mockResolvedValue(undefined),
    };
    return {
        Client: jest.fn(options => Object.assign(client, { options, handlers })),
        GatewayIntentBits: {},
        Partials: { Message: 'Message', Channel: 'Channel', Reaction: 'Reaction', User: 'User' },
        Options: { cacheWithLimits: jest.fn() },
        ThreadAutoArchiveDuration: {},
    };
});
jest.mock('node-persist', () => ({
    init: jest.fn().mockResolvedValue(undefined),
    getItem: jest.fn().mockResolvedValue(undefined),
    setItem: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./emojiToRoles.js', () => ({ EMOJI_TO_ROLES: new Map([['post', new Map([['pronoun_they', 'role-they']])]]) }), { virtual: true });
jest.mock('./sentience', () => ({ botSay: jest.fn(), botReact: jest.fn() }));

const { Client } = require('discord.js');
require('./index');
const client = Client.mock.results[0].value;
const sentience = require('./sentience');

const roles = (...list) => {
    const cache = new Map(list.map(([id, name]) => [id, { id, name }]));
    cache.find = test => [...cache.values()].find(test);
    return { cache };
};

function message(content, { memberRoles = [] } = {}) {
    return {
        content,
        author: { bot: false, id: 'someone' },
        member: { roles: roles(...memberRoles) },
        guild: { id: 'guild' },
        channel: { send: jest.fn().mockResolvedValue({}) },
        reply: jest.fn().mockResolvedValue({}),
    };
}
const receive = msg => client.handlers.messageCreate(msg);
const settle = () => new Promise(resolve => setImmediate(resolve));

describe('index.js security', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
        sentience.botSay.mockClear();
    });
    afterEach(() => jest.restoreAllMocks());

    it('should not let any message ping people unless it asks for it', () => {
        expect(client.options.allowedMentions).toEqual({ parse: [], repliedUser: true });
    });

    it('should hear about removed reactions of members it has not seen since the start', () => {
        expect(client.options.partials).toContain('User');
    });

    describe('MOD commands', () => {
        it('should work for the MOD role', async () => {
            await receive(message('!botsay general hi', { memberRoles: [[HOME_MOD_ROLE, 'MOD']] }));
            expect(sentience.botSay).toHaveBeenCalledTimes(1);
        });

        it('should still work when the small member cache drops the author on the way', async () => {
            const msg = message('!botsay general 5 km', { memberRoles: [[HOME_MOD_ROLE, 'MOD']] });
            const done = receive(msg);
            msg.member = null;
            await done;
            expect(sentience.botSay).toHaveBeenCalledTimes(1);
        });

        it('should not work without the role', async () => {
            await receive(message('!botsay general hi'));
            expect(sentience.botSay).not.toHaveBeenCalled();
        });

        it('should tell a MOD that a command failed, and survive when even that is refused', async () => {
            const msg = message('!botsay general hi', { memberRoles: [[HOME_MOD_ROLE, 'MOD']] });
            msg.reply.mockRejectedValue(new Error('Missing Permissions'));
            sentience.botSay.mockRejectedValueOnce(new Error('Missing Permissions'));
            await expect(receive(msg)).resolves.toBeUndefined();
            expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('did not work'));
        });
    });

    it.each(['5 km', '!time', '!help', '!secretmenu', '!bully', '!bullyleaderboard', '!bigdog', 'weezer'])('should survive a refused answer to "%s"', async content => {
        const msg = message(content);
        msg.channel.send.mockRejectedValue(new Error('Missing Permissions'));
        await expect(receive(msg)).resolves.toBeUndefined();
        expect(msg.channel.send).toHaveBeenCalled();
    });

    it.each(['1m '.repeat(666), 'blimp '.repeat(333)])('should not answer a wall of units or corrections', async content => {
        const msg = message(content);
        await receive(msg);
        expect(msg.channel.send).not.toHaveBeenCalled();
    });

    it('should count all variants of !bully under one name', async () => {
        const stats = require('./stats').getStats();
        const before = stats['!*ully'] ?? 0;
        await receive(message('!wully'));
        await receive(message('!żully'));
        expect(stats['!*ully']).toBe(before + 2);
        expect(Object.keys(stats)).not.toContain('!wully');
    });

    describe('staying alive', () => {
        const exit = () => jest.spyOn(process, 'exit').mockImplementation(() => {});

        it('should log an error of the connection and a forgotten promise, not stop on them', () => {
            client.handlers.error(new Error('ECONNRESET'));
            expect(process.listenerCount('unhandledRejection')).toBe(1);
            process.emit('unhandledRejection', new Error('Missing Permissions'));
            expect(console.error).toHaveBeenCalledTimes(2);
        });

        it.each(['SIGTERM', 'SIGINT'])('should have every change on disk before it stops on %s', async signal => {
            const stop = exit();
            let finishWrite;
            require('node-persist').setItem.mockImplementationOnce(() => new Promise(resolve => { finishWrite = resolve; }));
            const change = require('./storage').set('v', 1);
            process.emit(signal);
            await settle();
            expect(client.destroy).toHaveBeenCalled();
            expect(stop).not.toHaveBeenCalled();
            finishWrite();
            await change;
            await settle();
            expect(stop).toHaveBeenCalledWith(0);
        });

        it('should end with an error when it can not log in, so that it gets restarted', async () => {
            const stop = exit();
            mockLogin = async () => { throw new Error('An invalid token was provided.'); };
            jest.isolateModules(() => require('./index'));
            await settle();
            expect(stop).toHaveBeenCalledWith(1);
            process.removeAllListeners('unhandledRejection');
        });
    });

    describe('reaction roles', () => {
        function reaction(messageId, emoji, member) {
            return {
                partial: true,
                fetch: jest.fn().mockResolvedValue({}),
                emoji: { name: emoji },
                message: { id: messageId, guild: { members: { fetch: jest.fn(async () => { if (!member) throw new Error('Unknown Member'); return member; }) } } },
            };
        }
        const member = () => ({ user: { tag: 'alex' }, roles: { add: jest.fn().mockResolvedValue({}), remove: jest.fn().mockResolvedValue({}) } });

        it('should give and take the role', async () => {
            const alex = member();
            await client.handlers.messageReactionAdd(reaction('post', 'pronoun_they', alex), { id: 'alex' });
            expect(alex.roles.add).toHaveBeenCalledWith('role-they');
            await client.handlers.messageReactionRemove(reaction('post', 'pronoun_they', alex), { id: 'alex' });
            expect(alex.roles.remove).toHaveBeenCalledWith('role-they');
        });

        it.each(['messageReactionAdd', 'messageReactionRemove'])('should survive a %s from someone who left the server', async event => {
            await expect(client.handlers[event](reaction('post', 'pronoun_they', null), { id: 'gone' })).resolves.toBeUndefined();
        });

        it('should ask Discord nothing about reactions on other messages', async () => {
            const other = reaction('other', 'pronoun_they', member());
            await client.handlers.messageReactionAdd(other, { id: 'alex' });
            expect(other.fetch).not.toHaveBeenCalled();
            expect(other.message.guild.members.fetch).not.toHaveBeenCalled();
        });
    });
});
