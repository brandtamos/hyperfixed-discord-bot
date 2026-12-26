'use strict';

/* Only channels of the sender's own server: the bot's own cache holds the channels of every server it is in */
function findChannel(msg, channelName) {
  return msg.guild.channels.cache.find(c => c.name === channelName && c.isTextBased());
}

async function botSay(msg) {
  //!botsay channel message, or !botsay "channel name" message
  const match = msg.content.match(/^\S+\s+(?:"([^"]+)"|(\S+))\s+([\s\S]+)$/);
  const channel = match && findChannel(msg, match[1] ?? match[2]);

  if (!channel) {
    await msg.reply('I need a channel name and a message: `!botsay general Hello there`');
    return;
  }
  await channel.send(match[3]);
}

async function botReact(msg) {
  const [, channelName, messageId, emoji] = msg.content.split(/\s+/);
  const channel = findChannel(msg, channelName);

  if (!channel || !messageId || !emoji) {
    await msg.reply('I need a channel name, a message ID and an emoji: `!botreact general 123456789012345678 👍`');
    return;
  }
  const message = await channel.messages.fetch(messageId);
  await message.react(emoji);
}

module.exports = {
    botSay,
    botReact
}
