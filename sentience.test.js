const { Collection } = require('discord.js');
const sentience = require('./sentience');

function channel(id, name, { textBased = true } = {}) {
    const message = { react: jest.fn().mockResolvedValue({}) };
    return {
        id,
        name,
        message,
        isTextBased: () => textBased,
        send: jest.fn().mockResolvedValue({}),
        ...(textBased && { messages: { fetch: jest.fn().mockResolvedValue(message) } }),
    };
}

describe('sentience', () => {
    let general;
    let otherServersGeneral;
    let client;
    let msg;

    beforeEach(() => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        general = channel('1', 'general');
        const own = [channel('9', 'Text Channels', { textBased: false }), general, channel('2', 'voice chat')];
        otherServersGeneral = channel('3', 'general');
        // the bot's own cache holds the channels of every server, here with the other server first
        client = { channels: { cache: new Collection([otherServersGeneral, ...own].map(c => [c.id, c])) } };
        msg = {
            content: '',
            guild: { channels: { cache: new Collection(own.map(c => [c.id, c])) } },
            reply: jest.fn().mockResolvedValue({}),
        };
    });
    afterEach(() => jest.restoreAllMocks());

    describe('botSay', () => {
        it.each([
            ['!botsay general Hello there', 'Hello there'],
            ['!botsay "general" Hello there', 'Hello there'],
            ['!botsay "general" welcome to general chat', 'welcome to general chat'],
            ['!botsay general two\nlines', 'two\nlines'],
        ])('should send the text unchanged: %j', async (content, expected) => {
            msg.content = content;
            msg.guild.channels.cache.delete('9');
            client.channels.cache.delete('3');
            await sentience.botSay(msg, client);
            expect(general.send).toHaveBeenCalledWith(expected);
        });

        it('should find a channel with a space in its name', async () => {
            msg.content = '!botsay "voice chat" Hello';
            await sentience.botSay(msg, client);
            expect(msg.guild.channels.cache.get('2').send).toHaveBeenCalledWith('Hello');
        });

        it('should only write in the server of the sender', async () => {
            msg.content = '!botsay general Hello';
            await sentience.botSay(msg, client);
            expect(otherServersGeneral.send).not.toHaveBeenCalled();
            expect(general.send).toHaveBeenCalledWith('Hello');
        });

        it.each(['!botsay', '!botsay general', '!botsay nowhere Hello', '!botsay "Text Channels" Hello'])('should explain itself when it can\'t: %s', async content => {
            msg.content = content;
            await sentience.botSay(msg, client);
            expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('!botsay'));
        });

        it('should hand a refused send to the caller, who logs it', async () => {
            msg.content = '!botsay general Hello';
            general.send.mockRejectedValue(new Error('Missing Permissions'));
            client.channels.cache.delete('3');
            await expect(sentience.botSay(msg, client)).rejects.toThrow('Missing Permissions');
        });
    });

    describe('botReact', () => {
        it('should react to the message in the server of the sender', async () => {
            msg.content = '!botreact general 123 👍';
            await sentience.botReact(msg, client);
            await new Promise(resolve => setImmediate(resolve));
            expect(general.messages.fetch).toHaveBeenCalledWith('123');
            expect(general.message.react).toHaveBeenCalledWith('👍');
            expect(otherServersGeneral.messages.fetch).not.toHaveBeenCalled();
        });

        it.each(['!botreact', '!botreact nowhere 123 👍', '!botreact general 123', '!botreact "Text 123 👍'])('should explain itself instead of throwing: %s', async content => {
            msg.content = content;
            await sentience.botReact(msg, client);
            expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('!botreact'));
        });
    });
});
