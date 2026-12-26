const { splitMessage, sendLong } = require('./send');

describe('send', () => {
    it('should leave a text that fits alone', () => {
        expect(splitMessage('one\ntwo\n')).toEqual(['one\ntwo\n']);
        expect(splitMessage('x'.repeat(2000))).toEqual(['x'.repeat(2000)]);
    });

    it('should split at line breaks and lose nothing', () => {
        const text = Array.from({ length: 500 }, (_, i) => `line ${i}\n`).join('');
        const parts = splitMessage(text);
        expect(parts.length).toBeGreaterThan(1);
        expect(parts.every(part => part.length <= 2000 && part.endsWith('\n'))).toBe(true);
        expect(parts.join('')).toBe(text);
    });

    it('should cut a line that is longer than a message', () => {
        expect(splitMessage('x'.repeat(4500)).map(part => part.length)).toEqual([2000, 2000, 500]);
    });

    it('should not make messages of only white space', () => {
        expect(splitMessage('')).toEqual([]);
        expect(splitMessage('x'.repeat(2000) + '\n')).toEqual(['x'.repeat(2000)]);
    });

    it('should stop at the first part that Discord refuses, and say so', async () => {
        const channel = { send: jest.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Missing Permissions')) };
        await expect(sendLong(channel, 'x'.repeat(6000))).rejects.toThrow('Missing Permissions');
        expect(channel.send).toHaveBeenCalledTimes(2);
    });
});
