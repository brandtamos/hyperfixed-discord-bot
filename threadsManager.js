'use strict';

const storage = require('./storage.js');

let threadList = [];

async function loadThreads() {
    threadList = await storage.get("storedThreads") ?? [];
}

// stays rejected when loading fails, so that no change can replace a list we could not read
const ready = loadThreads();
ready.catch(error => console.error('Failed to load the bookmarked threads:', error));

/** Stores the changed list. When that fails the change is gone from memory too, not only after the next restart. */
async function store() {
    try {
        await storage.set("storedThreads", threadList);
    } catch (error) {
        await loadThreads();
        throw error;
    }
}

function getThreads() {
    return threadList;
}

async function addThread(threadObject) {
    await ready;
    if (threadList.some(t => t.threadID == threadObject.threadID)) {
        return false; // Thread already exists
    }
    threadList.push(threadObject);
    await store();
    return true; // Thread added successfully
}

async function removeThread(threadID) {
    await ready;
    const initialLength = threadList.length;
    threadList = threadList.filter(t => t.threadID != threadID);
    if (threadList.length < initialLength) {
        await store();
        return true; // Thread removed
    }
    return false; // Thread not found
}

module.exports = {
    getThreads,
    addThread,
    removeThread,
    loadThreads
};
