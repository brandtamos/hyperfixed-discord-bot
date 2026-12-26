jest.mock('node-persist', () => ({
    init: jest.fn().mockResolvedValue(undefined),
    getItem: jest.fn(),
    setItem: jest.fn().mockResolvedValue(undefined),
}));

const settle = () => new Promise(resolve => setImmediate(resolve));

describe('custom commands', () => {
    let commands;
    let storage;

    // commands.js keeps its lists in memory, so every test starts with a fresh copy
    async function load(stored = {}) {
        jest.resetModules();
        storage = require('node-persist');
        storage.getItem.mockImplementation(async key => structuredClone(stored[key]));
        commands = require('./commands');
        await settle();
    }

    function message(content) {
        return {
            content,
            channel: { send: jest.fn().mockResolvedValue({}) },
            reply: jest.fn().mockResolvedValue({}),
        };
    }

    const add = async (content, type = commands.CommandType.STANDARD) => {
        const msg = message(content);
        await commands.addCommand(msg, type);
        return msg;
    };

    describe('checkForCommand', () => {
        it('should send the text of a stored command', async () => {
            await load({ storedCommands: [{ command: '!gamer', description: 'x', commandText: 'legend!' }] });
            const msg = message('!gamer');
            await commands.checkForCommand(msg, '!gamer');
            expect(msg.channel.send).toHaveBeenCalledWith('legend!');
        });

        it('should send the text of a stored secret menu command', async () => {
            await load({ storedSecretMenuCommands: [{ command: '!snack', description: 'x', commandText: 'crisps' }] });
            const msg = message('!snack');
            await commands.checkForCommand(msg, '!snack');
            expect(msg.channel.send).toHaveBeenCalledWith('crisps');
        });

        it('should send a long text in parts that Discord accepts', async () => {
            const commandText = 'a line of text\n'.repeat(200); // 3000 characters, which someone with Nitro can type
            await load({ storedCommands: [{ command: '!story', description: 'x', commandText }] });
            const msg = message('!story');
            await commands.checkForCommand(msg, '!story');
            const parts = msg.channel.send.mock.calls.map(([text]) => text);
            expect(parts.join('')).toBe(commandText);
            expect(parts.every(part => part.length <= 2000)).toBe(true);
        });

        it('should stay silent when the command is not stored', async () => {
            await load();
            const msg = message('!nothing');
            await commands.checkForCommand(msg, '!nothing');
            expect(msg.channel.send).not.toHaveBeenCalled();
        });

        it('should hand a refused send to the caller, who logs it', async () => {
            await load({ storedCommands: [{ command: '!gamer', description: 'x', commandText: 'legend!' }] });
            const msg = message('!gamer');
            msg.channel.send.mockRejectedValue(new Error('Missing Permissions'));
            await expect(commands.checkForCommand(msg, '!gamer')).rejects.toThrow('Missing Permissions');
        });
    });

    describe('addCommand', () => {
        it('should add and store a command', async () => {
            await load();
            const msg = await add("!addcommand gamer Gaming Legend | You're a gaming legend!");
            expect(commands.getStandardCommands()).toHaveLength(1);
            expect(commands.getStandardCommands()[0].command).toBe('!gamer');
            expect(storage.setItem).toHaveBeenCalledWith('storedCommands', commands.getStandardCommands());
            expect(msg.reply).toHaveBeenCalledWith('Command `!gamer` has been successfully added!');
        });

        it('should keep standard and secret menu commands apart', async () => {
            await load();
            await add('!addsecretmenucommand snack a snack | crisps', commands.CommandType.SECRETMENU);
            expect(commands.getStandardCommands()).toHaveLength(0);
            expect(commands.getSecretMenuCommands()).toHaveLength(1);
            expect(storage.setItem).toHaveBeenCalledWith('storedSecretMenuCommands', commands.getSecretMenuCommands());
        });

        it('should keep everything after the first | in the output', async () => {
            await load();
            await add('!addcommand links our links | site | podcast | shop');
            expect(commands.getStandardCommands()[0].commandText.trim()).toBe('site | podcast | shop');
        });

        it.each([
            ['no separator', '!addcommand gamer Gaming Legend'],
            ['no output', '!addcommand gamer Gaming Legend |'],
            ['blank output', '!addcommand gamer Gaming Legend |   '],
            ['a | in the name', '!addcommand gam|er Gaming Legend'],
            ['no name', '!addcommand | text'],
            ['a name that does not fit in our answers', `!addcommand ${'x'.repeat(1970)} d | o`],
        ])('should explain the format when there is %s', async (_, content) => {
            await load();
            const msg = await add(content);
            expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Make sure your request is formatted'));
            expect(commands.getStandardCommands()).toHaveLength(0);
            expect(storage.setItem).not.toHaveBeenCalled();
        });

        it('should not add a command twice', async () => {
            await load();
            await add('!addcommand gamer one | first');
            const msg = await add('!addcommand !GAMER two | second');
            expect(msg.reply).toHaveBeenCalledWith('Command `!gamer` already exists.');
            expect(commands.getStandardCommands()).toHaveLength(1);
        });

        it('should not lose the stored commands when a command is added before they are loaded', async () => {
            jest.resetModules();
            storage = require('node-persist');
            storage.getItem.mockImplementation(key => new Promise(resolve => setTimeout(resolve, 20,
                key === 'storedCommands' ? [{ command: '!old', description: 'x', commandText: 'old' }] : undefined)));
            commands = require('./commands');
            await add('!addcommand new y | new');
            await new Promise(resolve => setTimeout(resolve, 60));
            expect(commands.getStandardCommands().map(c => c.command)).toEqual(['!old', '!new']);
        });
    });

    it('should not replace a stored list that could not be read', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await load();
        jest.resetModules();
        storage = require('node-persist');
        storage.getItem.mockRejectedValue(new Error('EBUSY: resource busy or locked'));
        commands = require('./commands');
        await settle();
        await expect(commands.addCommand(message('!addcommand new b | c'), commands.CommandType.STANDARD)).rejects.toThrow('EBUSY');
        await expect(commands.removeCommand(message('!removecommand new'), commands.CommandType.STANDARD)).rejects.toThrow('EBUSY');
        expect(storage.setItem).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledWith('Failed to load the custom commands:', expect.any(Error));
        console.error.mockRestore();
    });

    it('should forget a change that could not be stored', async () => {
        await load({ storedCommands: [{ command: '!old', description: 'x', commandText: 'old' }] });
        const names = () => commands.getStandardCommands().map(c => c.command);
        storage.setItem.mockRejectedValue(new Error('ENOSPC: no space left on device, write'));
        await expect(add('!addcommand new b | c')).rejects.toThrow('ENOSPC');
        expect(names()).toEqual(['!old']);
        await expect(commands.removeCommand(message('!removecommand old'), commands.CommandType.STANDARD)).rejects.toThrow('ENOSPC');
        expect(names()).toEqual(['!old']);
        // the very first secret menu command, so there is nothing on disk to go back to
        await expect(add('!addsecretmenucommand snack b | c', commands.CommandType.SECRETMENU)).rejects.toThrow('ENOSPC');
        expect(commands.getSecretMenuCommands()).toEqual([]);

        storage.setItem.mockResolvedValue(undefined); // there is room again
        await add('!addcommand new b | c');
        expect(names()).toEqual(['!old', '!new']);
    });

    describe('removeCommand', () => {
        const stored = { storedCommands: [{ command: '!a', commandText: 'a' }, { command: '!b', commandText: 'b' }] };

        it.each(['!removecommand !a', '!removecommand a', '!removecommand  A'])('should remove a command: "%s"', async content => {
            await load(stored);
            const msg = message(content);
            await commands.removeCommand(msg, commands.CommandType.STANDARD);
            expect(commands.getStandardCommands().map(c => c.command)).toEqual(['!b']);
            expect(storage.setItem).toHaveBeenCalledWith('storedCommands', commands.getStandardCommands());
            expect(msg.reply).toHaveBeenCalledWith('Command !a has been removed!');
        });

        it('should remove a command that an older version stored with a line break in its name', async () => {
            await load({ storedCommands: [{ command: '!rules\nbe', commandText: 'x' }] });
            const msg = message('!removecommand !rules\nbe');
            await commands.removeCommand(msg, commands.CommandType.STANDARD);
            expect(commands.getStandardCommands()).toEqual([]);
        });

        it('should ask for a name when there is none', async () => {
            await load(stored);
            const msg = message('!removecommand');
            await commands.removeCommand(msg, commands.CommandType.STANDARD);
            expect(msg.reply).toHaveBeenCalledTimes(1);
            expect(commands.getStandardCommands()).toHaveLength(2);
        });

        it('should say so when the command does not exist', async () => {
            await load(stored);
            const msg = message('!removecommand nope');
            await commands.removeCommand(msg, commands.CommandType.STANDARD);
            expect(msg.reply).toHaveBeenCalledWith('There is no command `!nope`.');
            expect(storage.setItem).not.toHaveBeenCalled();
        });
    });
});
