const { ChannelType, PermissionsBitField } = require('discord.js');
const threads = require('./threads');
const threadsManager = require('./threadsManager');

jest.mock('./threadsManager', () => ({
    getThreads: jest.fn(),
    addThread: jest.fn(),
    removeThread: jest.fn(),
}));

describe('threads', () => {
    let mockMsg;

    beforeEach(() => {
        threadsManager.getThreads.mockReset();
        threadsManager.addThread.mockReset();
        threadsManager.removeThread.mockReset();

        mockMsg = {
            content: '',
            guild: {
                id: 'guild-123',
            },
            channel: {
                id: 'channel-123',
                threads: {
                    cache: {
                        find: jest.fn(),
                    },
                },
                send: jest.fn(),
            },
            client: {
                users: {
                    send: jest.fn(),
                },
                channels: {
                    cache: {
                        get: jest.fn(),
                    },
                    fetch: jest.fn().mockImplementation((threadID) => {
                        const threadNames = {
                            '123': 'Thread 1',
                            '456': 'Thread 2',
                        };
                        return Promise.resolve({
                            name: threadNames[threadID] || 'Unknown',
                            isThread: () => true,
                            guildId: 'guild-123',
                            permissionsFor: () => ({ has: () => true }),
                        });
                    }),
                }
            },
            author: {
                id: 'author-123',
            },
            reply: jest.fn(),
        };
    });

    describe('add', () => {
        it('should add a thread successfully', async () => {
            mockMsg.content = '!addthread 12345 | Test Thread';
            threadsManager.addThread.mockResolvedValue(true);
            await threads.add(mockMsg);
            expect(threadsManager.addThread).toHaveBeenCalledWith({
                channelID: 'channel-123',
                threadID: '12345',
                description: 'Test Thread',
            });
            expect(mockMsg.reply).toHaveBeenCalledWith('<#12345> has been successfully **added** to the list for this channel!');
        });

        it('should find a thread of this channel by its name', async () => {
            mockMsg.channel.isThread = () => false;
            mockMsg.channel.threads.fetchActive = async () => ({ threads: [{ id: '77', name: 'other' }, { id: '78', name: 'movie night' }] });
            mockMsg.content = '!addthread "movie night" | films | and more';
            threadsManager.addThread.mockResolvedValue(true);
            await threads.add(mockMsg);
            expect(threadsManager.addThread).toHaveBeenCalledWith({ channelID: 'channel-123', threadID: '78', description: 'films | and more' });
        });

        it.each([
            ['is in another server', { isThread: () => true, guildId: 'another-guild' }],
            ['is an ordinary channel', { isThread: () => false, guildId: 'guild-123' }],
        ])('should not add what %s', async (_, channel) => {
            mockMsg.content = '!addthread 12345 | x';
            mockMsg.client.channels.fetch.mockResolvedValue(channel);
            mockMsg.client.users.send.mockResolvedValue({});
            await threads.add(mockMsg);
            expect(threadsManager.addThread).not.toHaveBeenCalled();
            expect(mockMsg.client.users.send).toHaveBeenCalledWith('author-123', expect.stringContaining('is not a thread id'));
        });

        it('should explain itself in the channel when the author takes no DMs', async () => {
            mockMsg.content = '!addthread no separator';
            mockMsg.client.users.send.mockRejectedValue(new Error('Cannot send messages to this user'));
            await threads.add(mockMsg);
            expect(mockMsg.reply).toHaveBeenCalledWith(expect.stringContaining('Incomplete command'));
        });
    });

    describe('remove', () => {
        it('should remove a thread successfully', async () => {
            mockMsg.content = '!removethread 12345';
            threadsManager.getThreads.mockReturnValue([{ threadID: '12345' }]);
            threadsManager.removeThread.mockResolvedValue(true);
            await threads.remove(mockMsg);
            expect(threadsManager.removeThread).toHaveBeenCalledWith('12345');
            expect(mockMsg.reply).toHaveBeenCalledWith('<#12345> has been successfully **removed** from the list for this channel!');
        });
    });

    describe('list', () => {
        it('should list all threads', async () => {
            threadsManager.getThreads.mockReturnValue(
                [
                    { threadID: '123', description: 'Thread 1' },
                    { threadID: '456', description: 'Thread 2' },
                ]);
            mockMsg.client.channels.cache.get.mockReturnValue(null);
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('All bookmarked threads on the server:\n[#Thread 1](https://discord.com/channels/guild-123/123) - Thread 1\n[#Thread 2](https://discord.com/channels/guild-123/456) - Thread 2');
        });

        it('should not tell people about threads they can not open', async () => {
            mockMsg.member = { id: 'mod-1' };
            const thread = (name, type, granted, members = []) => ({
                name, type, guildId: 'guild-123', isThread: () => true,
                permissionsFor: member => (member.id === 'mod-1' ? new PermissionsBitField(granted) : null),
                members: { fetch: async id => { if (!members.includes(id)) throw new Error('Unknown Member'); return {}; } },
            });
            const found = {
                1: thread('open', ChannelType.PublicThread, ['ViewChannel']),
                2: thread('in a hidden channel', ChannelType.PublicThread, []),
                3: thread('private', ChannelType.PrivateThread, ['ViewChannel']),
                4: thread('private, but asked by a mod', ChannelType.PrivateThread, ['ViewChannel', 'ManageThreads']),
                5: thread('private in a hidden channel', ChannelType.PrivateThread, ['ManageThreads'], ['mod-1']),
                6: thread('private, with the mod in it', ChannelType.PrivateThread, ['ViewChannel'], ['mod-1']),
                7: thread('private, with others in it', ChannelType.PrivateThread, ['ViewChannel'], ['mod-2']),
            };
            threadsManager.getThreads.mockReturnValue(Object.keys(found).map(threadID => ({ threadID, description: 'x' })));
            mockMsg.client.channels.fetch.mockImplementation(async id => found[id]);
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('All bookmarked threads on the server:\n[#open](https://discord.com/channels/guild-123/1) - x\n[#private, but asked by a mod](https://discord.com/channels/guild-123/4) - x\n[#private, with the mod in it](https://discord.com/channels/guild-123/6) - x');
        });

        it('should not let the name of a thread change where its link goes', async () => {
            threadsManager.getThreads.mockReturnValue([{ threadID: '1', description: 'x' }]);
            mockMsg.client.channels.fetch.mockResolvedValue({
                name: 'a](https://evil.example) [b', isThread: () => true, guildId: 'guild-123', permissionsFor: () => ({ has: () => true }),
            });
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('All bookmarked threads on the server:\n[#a(https://evil.example) b](https://discord.com/channels/guild-123/1) - x');
        });

        it('should not give away the description of a thread that is gone', async () => {
            // it may have been in a hidden channel
            threadsManager.getThreads.mockReturnValue([{ threadID: '9', description: 'about bob' }]);
            mockMsg.client.channels.fetch.mockRejectedValue(new Error('Unknown Channel'));
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('All bookmarked threads on the server:\nCould not find thread with id:9');
        });

        it('should not tell another server about our threads', async () => {
            threadsManager.getThreads.mockReturnValue([{ threadID: '123', description: 'x' }]);
            mockMsg.guild.id = 'another-guild';
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('No threads bookmarked on the server.');
        });

        it('should show a message when no threads are bookmarked', async () => {
            threadsManager.getThreads.mockReturnValue([]);
            await threads.list(mockMsg);
            expect(mockMsg.channel.send).toHaveBeenCalledWith('No threads bookmarked on the server.');
        });
    });
});
