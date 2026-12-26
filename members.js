'use strict';

/*
 * The full member list of a server. The bot's own cache only holds some of the members.
 *
 * Discord hands this list out once every 30 seconds. A second request within that time gets no members and fails,
 * so whoever asks too soon waits for their turn here.
 * https://docs.discord.com/developers/change-log#introducing-rate-limit-when-requesting-all-guild-members
 */
const INTERVAL = 31_000; // one second to spare

let nextTurn = Promise.resolve();

/**
 * Gets every member of a server from Discord.
 * @param {import('discord.js').Guild} guild
 * @returns {Promise<import('discord.js').Collection<string, import('discord.js').GuildMember>>}
 */
function fetchEveryone(guild) {
    const everyone = nextTurn.then(() => guild.members.fetch());
    nextTurn = nextTurn.then(() => new Promise(resolve => { setTimeout(resolve, INTERVAL).unref(); }));
    return everyone;
}

module.exports = { fetchEveryone };
