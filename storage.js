'use strict';

/*
 * The bot's only door to node-persist: one init, one job at a time, and no file that is cut short.
 *
 * node-persist drops a value without an error when it is set while the same key is still being
 * written. That can't happen when jobs wait for each other.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const nodePersist = require('node-persist');

// Nothing we store expires, so node-persist's sweep over every file (each 2 minutes) stays off.
const ready = Promise.resolve(nodePersist.init({ dir: 'storage', expiredInterval: false })).then(() => {
    // not there in tests that replace node-persist with a mock
    if (nodePersist.defaultInstance) nodePersist.defaultInstance.writeFile = replaceFile;
});

/** The path of a file next to this one. node-persist skips names that start with a dot. */
function beside(file, ending) {
    return path.join(path.dirname(file), `.${path.basename(file)}.${ending}`);
}

/**
 * Takes the place of node-persist's own function, which empties the file and then fills it.
 * A crash, a power cut or a full disk in between would leave an empty file.
 */
async function replaceFile(file, content) {
    const copy = beside(file, 'new');
    await fs.writeFile(copy, JSON.stringify(content), { flush: true }); // on the disk before the old file goes
    await fs.rename(copy, file);
}

let lastJob = Promise.resolve();

function inOrder(job) {
    const thisJob = lastJob.then(() => ready).then(job);
    lastJob = thisJob.catch(() => {}); // a failed job is reported to its caller and must not block the next one
    return thisJob;
}

async function read(key) {
    try {
        return await nodePersist.getItem(key);
    } catch (error) {
        if (!/valid storage file/.test(error.message)) throw error;
        // Damaged by an older version of the bot, or by hand. Keep the file for repair and start this value afresh.
        const file = nodePersist.getDatumPath(key);
        const aside = beside(file, `damaged-${Date.now()}`);
        await fs.rename(file, aside);
        console.error(`The stored value "${key}" was damaged. Moved it to ${aside} and started afresh.`);
        return undefined;
    }
}

/**
 * Reads a stored value.
 * @param {string} key
 * @returns {Promise<any>} The value, or undefined when nothing is stored
 */
function get(key) {
    return inOrder(() => read(key));
}

/**
 * Stores a value.
 * @param {string} key
 * @param {any} value
 * @returns {Promise<void>}
 */
function set(key, value) {
    return inOrder(async () => {
        await nodePersist.setItem(key, value);
    });
}

/**
 * Changes a stored value in one step, so two commands at the same moment both count.
 * @param {string} key
 * @param {(value: any) => any} change - Gets the stored value (or undefined), returns the new one
 * @returns {Promise<any>} The new value
 */
function update(key, change) {
    return inOrder(async () => {
        const value = change(await read(key));
        await nodePersist.setItem(key, value);
        return value;
    });
}

/** Resolves when every job asked for so far is done. Used before the bot shuts down. */
function idle() {
    return lastJob;
}

module.exports = { get, set, update, idle };
