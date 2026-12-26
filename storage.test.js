const fs = require('fs');
const os = require('os');
const path = require('path');

jest.setTimeout(30000); // every write waits for the disk, which can take a while on a busy computer

// the real node-persist, in an empty folder
describe('storage', () => {
    const home = process.cwd();
    let folder;
    let storage;
    let nodePersist;

    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-test-'));
        process.chdir(folder);
        jest.resetModules();
        jest.spyOn(console, 'error').mockImplementation(() => {});
        nodePersist = require('node-persist');
        storage = require('./storage');
    });
    afterEach(async () => {
        await storage.idle();
        process.chdir(home);
        fs.rmSync(folder, { recursive: true, force: true });
        jest.restoreAllMocks();
    });

    it('should give back what was stored', async () => {
        await storage.set('dog', { name: 'rex' });
        expect(await storage.get('dog')).toEqual({ name: 'rex' });
        expect(await storage.get('cat')).toBeUndefined();
    });

    it('should count every one of many changes at the same moment', async () => {
        await Promise.all(Array.from({ length: 50 }, () => storage.update('count', (n = 0) => n + 1)));
        expect(await storage.get('count')).toBe(50);
    });

    it('should never read a file that is being written', async () => {
        const jobs = [];
        for (let i = 0; i < 100; i++) {
            jobs.push(storage.set('list', Array(500).fill(i)), storage.get('list'));
        }
        await expect(Promise.all(jobs)).resolves.toHaveLength(200);
    });

    const onDisk = key => JSON.parse(fs.readFileSync(nodePersist.getDatumPath(key), 'utf8')).value;

    it('should have the newest value on disk when set() is done', async () => {
        const jobs = [];
        for (let i = 1; i <= 30; i++) {
            jobs.push(storage.set('v', i));
            await new Promise(resolve => setImmediate(resolve)); // so that one starts while another is being written
        }
        await Promise.all(jobs);
        expect(onDisk('v')).toBe(30);
    });

    it('should do reads, writes and changes in the order they were asked for', async () => {
        const read = [storage.get('v')];
        for (let i = 1; i <= 10; i++) {
            storage.set('v', i);
            read.push(storage.get('v'));
        }
        expect(await Promise.all(read)).toEqual([undefined, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    it('should say when everything is on disk', async () => {
        for (let i = 1; i <= 10; i++) storage.update('v', () => i);
        await storage.idle();
        expect(onDisk('v')).toBe(10);
    });

    it('should leave out the sweep for expired values, which stops the bot when a file is damaged', async () => {
        await storage.get('v');
        expect(nodePersist.defaultInstance.options.expiredInterval).toBe(false);
    });

    it('should keep the old value when the disk is full', async () => {
        await storage.set('list', ['a']);
        // opening a file for writing empties it, and then nothing fits
        const full = file => { fs.writeFileSync(file, ''); return new Error('ENOSPC: no space left on device, write'); };
        jest.spyOn(fs, 'writeFile').mockImplementation((file, text, encoding, done) => done(full(file)));
        jest.spyOn(fs.promises, 'writeFile').mockImplementation(async file => { throw full(file); });
        await expect(storage.set('list', ['a', 'b'])).rejects.toThrow('ENOSPC');
        expect(await storage.get('list')).toEqual(['a']);
        jest.restoreAllMocks();
        await storage.set('list', ['a', 'b']);
        expect(await storage.get('list')).toEqual(['a', 'b']);
    });

    it('should have the new value on the disk before it takes the place of the old one', async () => {
        const write = jest.spyOn(fs.promises, 'writeFile');
        const swap = jest.spyOn(fs.promises, 'rename');
        await storage.set('dog', 'rex');
        expect(write).toHaveBeenCalledWith(expect.any(String), expect.any(String), { flush: true });
        expect(write.mock.invocationCallOrder[0]).toBeLessThan(swap.mock.invocationCallOrder[0]);
    });

    it('should set every damaged file aside and start afresh', async () => {
        for (const damaged of ['{"key":"list","val', '']) {
            await storage.set('list', ['a']);
            fs.writeFileSync(nodePersist.getDatumPath('list'), damaged);
            expect(await storage.get('list')).toBeUndefined();
            await new Promise(resolve => setTimeout(resolve, 5)); // the time is part of the name
        }
        await storage.set('list', ['b']);
        expect(await storage.get('list')).toEqual(['b']);
        const aside = fs.readdirSync('storage').filter(name => name.includes('damaged'));
        expect(aside.map(name => fs.readFileSync(path.join('storage', name), 'utf8')).sort()).toEqual(['', '{"key":"list","val']);
        // node-persist reads the whole folder now and then, and an older version of the bot stops when it can't
        expect(await nodePersist.values()).toEqual([['b']]);
    });

    it('should go on after a change that failed', async () => {
        await expect(storage.update('x', () => { throw new Error('oops'); })).rejects.toThrow('oops');
        await storage.set('x', 1);
        expect(await storage.get('x')).toBe(1);
    });
});
