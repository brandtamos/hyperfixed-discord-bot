'use strict';

/** Discord refuses longer messages */
const MAX_MESSAGE_LENGTH = 2000;

/**
 * Splits a text into parts that Discord accepts, at line breaks where it can.
 * @param {string} text
 * @returns {string[]}
 */
function splitMessage(text) {
    const parts = [];
    let part = '';

    for (const line of text.split(/(?<=\n)/)) {
        // a single line can be longer than a whole message
        for (let i = 0; i < line.length; i += MAX_MESSAGE_LENGTH) {
            const piece = line.slice(i, i + MAX_MESSAGE_LENGTH);
            if (part.length + piece.length > MAX_MESSAGE_LENGTH) {
                parts.push(part);
                part = '';
            }
            part += piece;
        }
    }
    parts.push(part);

    // Discord also refuses messages that are only white space
    return parts.filter(p => p.trim());
}

/**
 * Sends a text of any length, in order. Rejects when Discord refuses a part.
 * @param {{send: (text: string) => Promise<any>}} channel
 * @param {string} text
 * @returns {Promise<void>}
 */
async function sendLong(channel, text) {
    for (const part of splitMessage(text)) {
        await channel.send(part);
    }
}

module.exports = { MAX_MESSAGE_LENGTH, splitMessage, sendLong };
