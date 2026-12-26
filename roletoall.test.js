const { Collection } = require('discord.js');
const roletoall = require('./roletoall');

// the real one lets a second caller wait for 31 seconds, see members.test.js
jest.mock('./members.js', () => ({ fetchEveryone: guild => guild.members.fetch() }));

const ROLES = { everyone: 0, verified: 2, mod: 5, admin: 8 };

describe('bulk role commands', () => {
    let guild;
    let truth; // which roles every member really has: Map of member id -> Set of role ids

    function role(id) {
        return { id, name: id === 'mod' ? 'MOD' : id, position: ROLES[id], editable: true, comparePositionTo: other => ROLES[id] - other.position };
    }

    function member(id) {
        const held = () => new Collection([...truth.get(id)].map(r => [r, role(r)]));
        return {
            id,
            user: { id, username: `name-${id}` },
            roles: {
                get cache() { return held(); },
                get highest() { return held().reduce((a, b) => (b.position > a.position ? b : a)); },
                add: jest.fn(async r => { truth.get(id).add(r); }),
                remove: jest.fn(async r => { truth.get(id).delete(r); }),
            },
        };
    }

    // members: { id: [role ids] }. Only the first `cached` of them are in the bot's member cache.
    function makeGuild(members, cached = Object.keys(members).length) {
        truth = new Map(Object.entries(members).map(([id, roles]) => [id, new Set(['everyone', ...roles])]));
        const all = new Collection([...truth.keys()].map(id => [id, member(id)]));
        guild = {
            id: 'guild',
            ownerId: 'owner',
            roles: { cache: new Collection(Object.keys(ROLES).map(id => [id, role(id)])) },
            members: {
                cache: all.filter((_, id) => [...truth.keys()].indexOf(id) < cached),
                fetch: jest.fn(async id => (id ? all.get(id) : all)),
            },
        };
        return guild;
    }

    function message(content, author = 'mod1') {
        const thread = { send: jest.fn().mockResolvedValue({}) };
        return {
            content,
            guild,
            author: { id: author, username: `name-${author}` },
            member: guild.members.cache.get(author),
            thread,
            channel: {
                send: jest.fn().mockResolvedValue({}),
                threads: { create: jest.fn().mockResolvedValue(thread) },
            },
        };
    }

    const sentText = msg => msg.channel.send.mock.calls.map(([text]) => text).join('\n');
    const having = r => [...truth].filter(([, roles]) => roles.has(r)).map(([id]) => id);

    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => jest.restoreAllMocks());

    it('should read the role name from the command, spaces included', () => {
        expect(roletoall.getRoleFromCommand({ content: '!addrole Big  Dog' })).toBe('Big Dog');
    });

    describe('addRoleToAllCommand', () => {
        it('should give the role to everyone who does not have it', async () => {
            makeGuild({ mod1: ['mod'], a: [], b: ['verified'], c: [] });
            await roletoall.addRoleToAllCommand(message('!addrole verified'), 'Verified', true);
            expect(having('verified').sort()).toEqual(['a', 'b', 'c', 'mod1']);
        });

        it('should change nothing in a dry run', async () => {
            makeGuild({ mod1: ['mod'], a: [] });
            const msg = message('!dryaddrole verified');
            await roletoall.addRoleToAllCommand(msg, 'verified', false);
            expect(having('verified')).toEqual([]);
            expect(sentText(msg)).toContain('DRY RUN');
        });

        it('should name the caller in Discord\'s audit log', async () => {
            makeGuild({ mod1: ['mod', 'verified'], a: [] });
            await roletoall.addRoleToAllCommand(message('!addrole verified'), 'verified', true);
            expect((await guild.members.fetch('a')).roles.add).toHaveBeenCalledWith('verified', 'Asked for by name-mod1 [mod1]');
        });

        it.each(['admin', 'mod'])('should refuse a role that is not below the caller\'s own: %s', async target => {
            makeGuild({ mod1: ['mod'], a: [] });
            const before = having(target);
            const msg = message(`!addrole ${target}`);
            await roletoall.addRoleToAllCommand(msg, target, true);
            expect(having(target)).toEqual(before);
            expect(sentText(msg)).toContain('below your own highest role');
        });

        it('should let the server owner give any role', async () => {
            makeGuild({ owner: [], a: [] });
            await roletoall.addRoleToAllCommand(message('!addrole admin', 'owner'), 'admin', true);
            expect(having('admin').sort()).toEqual(['a', 'owner']);
        });

        it('should report how many members could not be changed', async () => {
            makeGuild({ mod1: ['mod', 'verified'], a: [], b: [] });
            (await guild.members.fetch('b')).roles.add.mockRejectedValue(new Error('Missing Permissions'));
            const msg = message('!addrole verified');
            await roletoall.addRoleToAllCommand(msg, 'verified', true);
            expect(sentText(msg)).toContain('1 of the 2 members');
        });

        it('should say so when the role does not exist', async () => {
            makeGuild({ mod1: ['mod'] });
            const msg = message('!addrole nope');
            await roletoall.addRoleToAllCommand(msg, 'nope', true);
            expect(sentText(msg)).toContain('Make sure that `nope` is a role');
        });

        it('should not try a role that is above the bot', async () => {
            makeGuild({ owner: [], a: [] });
            guild.roles.cache.set('admin', { ...role('admin'), editable: false });
            const msg = message('!addrole admin', 'owner');
            await roletoall.addRoleToAllCommand(msg, 'admin', true);
            expect((await guild.members.fetch('a')).roles.add).not.toHaveBeenCalled();
            expect(sentText(msg)).toContain('my own role has to be above it');
        });

        it('should name its own role when two commands overlap', async () => {
            makeGuild({ owner: ['mod'], a: [] });
            const first = message('!addrole verified', 'owner');
            const second = message('!addrole admin', 'owner');
            await Promise.all([
                roletoall.addRoleToAllCommand(first, 'verified', true),
                roletoall.addRoleToAllCommand(second, 'admin', true),
            ]);
            expect(sentText(first)).toContain('`verified`');
            expect(sentText(second)).toContain('`admin`');
        });
    });

    describe('removeRoleFromAllCommand', () => {
        it('should also take the role from members outside the cache', async () => {
            makeGuild({ mod1: ['mod', 'verified'], a: ['verified'], b: ['verified'], c: ['verified'] }, 2);
            await roletoall.removeRoleFromAllCommand(message('!removerole verified'), 'verified', true);
            expect(having('verified')).toEqual([]);
        });

        it('should change nothing in a dry run', async () => {
            makeGuild({ mod1: ['mod'], a: ['verified'] });
            await roletoall.removeRoleFromAllCommand(message('!dryremoverole verified'), 'verified', false);
            expect(having('verified')).toEqual(['a']);
        });

        it('should refuse a role that is not below the caller\'s own', async () => {
            makeGuild({ mod1: ['mod'], boss: ['admin'] });
            await roletoall.removeRoleFromAllCommand(message('!removerole admin'), 'admin', true);
            expect(having('admin')).toEqual(['boss']);
        });

        it('should refuse @everyone, which nobody can lose', async () => {
            makeGuild({ mod1: ['mod'], a: [], b: [] });
            guild.id = 'everyone'; // on Discord, the @everyone role has the ID of its server
            const msg = message('!removerole everyone');
            await roletoall.removeRoleFromAllCommand(msg, 'everyone', true);
            expect(guild.members.cache.get('a').roles.remove).not.toHaveBeenCalled();
            expect(sentText(msg)).toMatch(/every member has it/);
        });
    });

    describe('listUsersWithoutRoleCommand', () => {
        it('should also list members outside the cache', async () => {
            makeGuild({ mod1: ['mod', 'verified'], a: [], b: [], c: [] }, 2);
            const msg = message('!usersworole verified');
            await roletoall.listUsersWithoutRoleCommand(msg, 'verified');
            const listed = msg.thread.send.mock.calls.map(([text]) => text).join('\n');
            expect(['a', 'b', 'c'].filter(id => listed.includes(`name-${id} [${id}]`))).toEqual(['a', 'b', 'c']);
        });

        it('should send a long list in order, one message after the other', async () => {
            makeGuild(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`member-${String(i).padStart(3, '0')}`, []])));
            const msg = message('!usersworole verified', 'member-000');
            let busy = 0;
            const arrived = [];
            msg.thread.send.mockImplementation(async text => {
                expect(busy++).toBe(0);
                await new Promise(resolve => setImmediate(resolve));
                busy--;
                arrived.push(text);
            });
            await roletoall.listUsersWithoutRoleCommand(msg, 'verified');
            expect(arrived.length).toBeGreaterThan(1);
            expect(arrived.every(text => text.length <= 2000)).toBe(true);
            expect(arrived.join('\n').match(/\[member-\d+\]/g)).toHaveLength(300);
        });

        it('should keep the thread name within the 100 characters Discord allows', async () => {
            makeGuild({ mod1: ['mod'] });
            const long = { ...role('verified'), name: 'x'.repeat(100) };
            guild.roles.cache.set('verified', long);
            const msg = message('!usersworole');
            await roletoall.listUsersWithoutRoleCommand(msg, 'verified');
            expect(msg.channel.threads.create.mock.calls[0][0].name.length).toBeLessThanOrEqual(100);
        });

        it('should post the list right there in a channel that can not hold threads', async () => {
            makeGuild({ mod1: ['mod'], a: [] });
            const msg = message('!usersworole verified');
            delete msg.channel.threads; // as in a thread, or the chat of a voice channel
            await roletoall.listUsersWithoutRoleCommand(msg, 'verified');
            expect(sentText(msg)).toContain('name-a [a]');
        });

        it('should say so when everyone has the role', async () => {
            makeGuild({ mod1: ['verified'] });
            const msg = message('!usersworole verified');
            await roletoall.listUsersWithoutRoleCommand(msg, 'verified');
            expect(sentText(msg)).toContain('All users have the role `verified`');
        });
    });

    it('should not leave variables behind on globalThis', async () => {
        const before = new Set(Object.keys(globalThis));
        makeGuild({ mod1: ['mod'], a: [] });
        await roletoall.addRoleToAllCommand(message('!addrole verified'), 'verified', false);
        await roletoall.removeRoleFromAllCommand(message('!removerole verified'), 'verified', false);
        await roletoall.listUsersWithoutRoleCommand(message('!usersworole verified'), 'verified');
        expect(Object.keys(globalThis).filter(name => !before.has(name))).toEqual([]);
    });
});
