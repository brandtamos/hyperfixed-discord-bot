'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const threadsManager = require('./threadsManager');
const { sendLong } = require('./send.js');

/* adds a new thread into the list for the channel where
 * the command is typed
 *
 * usage: !addthread [thread id/name] | [thread description]
 */
async function add(msg) {
  const commandUsage = "\n Command usage:\n`!addthread [thread id/name] | [thread description]`";
  const separator = msg.content.indexOf("|");

  if (separator === -1) {
    await tellAuthor(msg, "Incomplete command.\n" + commandUsage);
    return;
  }

  const thread = msg.content.slice("!addthread".length, separator).trim();
  const threadDescription = msg.content.slice(separator + 1).trim();

  const threadID = await findThreadId(msg, thread);
  if (threadID === null) {
    await tellAuthor(msg, "`" + thread + "` is not a thread id or thread name.\n" + commandUsage);
    return;
  }

  /* store the channel where the thread exists,
   * the thread id, and a description of the channel.
   */
  const threadObject = {
    channelID: msg.channel.id,
    threadID: threadID,
    description: threadDescription
  };

  if (await threadsManager.addThread(threadObject)) {
    await msg.reply("<#" + threadID + "> has been successfully **added** to the list for this channel!");
  } else {
    await tellAuthor(msg, "<#" + threadID + "> is already in the list for this channel.");
  }
}

/* removes a thread from the channel list for the 
 * the channel where the command is executed
 *
 * usage: !removethread [thread id/name]
 */ 
async function remove(msg) {
  const thread = msg.content.slice("!removethread".length).trim();

  if (thread === "") {
    await tellAuthor(msg, "`Remove thread`: \nNo thread id or name provided.");
    return;
  }

  // a stored thread may be gone from Discord by now, so look in our own list first
  const isStored = threadsManager.getThreads().some(t => t.threadID == thread);
  const threadID = isStored ? thread : await findThreadId(msg, thread);

  if (threadID !== null && await threadsManager.removeThread(threadID)) {
    await msg.reply("<#" + threadID + "> has been successfully **removed** from the list for this channel!");
  } else {
    await tellAuthor(msg, "`Remove thread`: \nThread `" + thread + "` is not stored.");
  }
}

/* Lists the bookmarked threads in the server that the person asking could open
 */
async function list(msg) {
  const serverId = msg.guild.id;
  const asker = msg.member;

  const lines = await Promise.all(
    threadsManager.getThreads().map(async (t) => {
      // answers from the cache when it can
      const thread = await msg.client.channels.fetch(t.threadID).catch(() => null);

      if (thread?.isThread()) {
        if (thread.guildId !== serverId || !await mayOpen(asker, thread)) return null;

        // whoever opened the thread picks its name: without brackets it can't break out of the link text
        const threadName = thread.name.replace(/[[\]]/g, "");
        return `[#${threadName}](https://discord.com/channels/${serverId}/${t.threadID}) - ${t.description}`;
      }
      // without its description: the thread may have been in a hidden channel
      return `Could not find thread with id:${t.threadID}`;
    })
  );

  const allThreads = lines.filter(line => line !== null);
  if (!allThreads.length) {
    await msg.channel.send("No threads bookmarked on the server.")
  } else {
    await sendLong(msg.channel, 'All bookmarked threads on the server:\n' + allThreads.join('\n'));
  }
}

/* a bookmark must not tell people about a thread that is hidden from them
 */
async function mayOpen(member, thread) {
  const permissions = thread.permissionsFor(member);
  if (!permissions?.has(PermissionFlagsBits.ViewChannel)) return false;
  if (thread.type !== ChannelType.PrivateThread || permissions.has(PermissionFlagsBits.ManageThreads)) return true;

  // anyone else has to be in a private thread to see it. Discord answers with an error when they are not
  return thread.members.fetch(member.id).then(() => true, () => false);
}

/* finds the id of a thread in this server by id, or by name among the open threads of this channel
 * returns null when there is none
 */ 
async function findThreadId(msg, idOrName) {
  if (/^\d+$/.test(idOrName)) {
    const channel = await msg.client.channels.fetch(idOrName).catch(() => null);
    return channel?.isThread() && channel.guildId === msg.guild.id ? idOrName : null;
  }

  // threads are not kept in the cache (see ThreadManager in index.js), so ask Discord
  const name = idOrName.replace(/^"(.*)"$/, "$1");
  const parent = msg.channel.isThread() ? msg.channel.parent : msg.channel;
  const { threads } = await parent.threads.fetchActive();
  return threads.find(t => t.name === name)?.id ?? null;
}

/* sends errors as DM:s to the user, or in the channel when the user does not take DM:s
 */
async function tellAuthor(msg, text) {
  await msg.client.users.send(msg.author.id, text).catch(() => msg.reply(text));
}

exports.add = add;
exports.remove = remove;
exports.list = list;
