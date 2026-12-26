describe('fetchEveryone', () => {
    let fetchEveryone;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.isolateModules(() => { ({ fetchEveryone } = require('./members')); });
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    const guild = answer => ({ members: { fetch: jest.fn(answer) } });

    test('should ask Discord for the full list right away', async () => {
        const everyone = new Map([['a', {}]]);
        const server = guild(async () => everyone);

        await expect(fetchEveryone(server)).resolves.toBe(everyone);

        expect(server.members.fetch).toHaveBeenCalledWith();
    });

    test('should not ask twice within the 30 seconds that Discord allows', async () => {
        const server = guild(async () => new Map());
        await fetchEveryone(server);

        const second = fetchEveryone(server);
        await jest.advanceTimersByTimeAsync(30_000);
        expect(server.members.fetch).toHaveBeenCalledTimes(1);

        await jest.advanceTimersByTimeAsync(1_000);
        await second;
        expect(server.members.fetch).toHaveBeenCalledTimes(2);
    });

    test('should give a third request a turn of its own', async () => {
        const server = guild(async () => new Map());
        const all = Promise.all([fetchEveryone(server), fetchEveryone(server), fetchEveryone(server)]);

        await jest.advanceTimersByTimeAsync(31_000);
        expect(server.members.fetch).toHaveBeenCalledTimes(2);

        await jest.advanceTimersByTimeAsync(31_000);
        await all;
        expect(server.members.fetch).toHaveBeenCalledTimes(3);
    });

    test('should tell only the caller about a failure', async () => {
        const server = guild(async () => new Map());
        server.members.fetch.mockRejectedValueOnce(new Error("Members didn't arrive in time."));

        await expect(fetchEveryone(server)).rejects.toThrow("didn't arrive");

        const second = fetchEveryone(server);
        await jest.advanceTimersByTimeAsync(31_000);
        await expect(second).resolves.toEqual(new Map());
    });
});
