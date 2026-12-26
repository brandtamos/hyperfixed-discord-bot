'use strict';

const storage = require('./storage.js');
const { splitMessage } = require('./send.js');

const REMINDER_HOUR_UTC = 11; // 06:00 or 07:00 in Charleston

/**
 * Posts the reminders of the day, once, at or after REMINDER_HOUR_UTC.
 * Meant to be called every minute: a restart or an outage at 11:00 then delays the reminders
 * instead of losing or repeating them.
 */
async function loop(reminderChannel, responseChannel) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  if (now.getUTCHours() < REMINDER_HOUR_UTC || await storage.get('lastReminderDate') === today) {
    return;
  }

  const messages = await fetchAllMessages(reminderChannel);

  // Noted before sending: a failed download is tried again in a minute, a failed post is not,
  // because the parts that did arrive would be posted again every minute.
  await storage.set('lastReminderDate', today);

  const reminders = messages.map(m => formatReminder(m, now)).filter(reminder => reminder !== null);
  if (reminders.length) {
    const text = `Grand timezone perverts! Today is ${now.getUTCMonth()+1}/${now.getUTCDate()} (US). You have asked me to remind you of the following:\n`
      + reminders.join('\n');
    for (const content of splitMessage(text)) {
      // unlike our other messages, a reminder may ping the person or role it is meant for
      await responseChannel.send({ content, allowedMentions: { parse: ['users', 'roles'] } });
    }
  }
}

/**
 * Turns "MM-DD text" or "YYYY-MM-DD text" into a reminder line.
 * @returns {string|null} null when the message is not for today
 */
function formatReminder(message, now) {
  const [date, ...text] = message.content.split(" ");
  const parts = date.split("-").map(part => parseInt(part, 10));

  // if year is not specified, we want a reminder every year
  const [year, month, day] = parts.length === 3 ? parts : [now.getUTCFullYear(), ...parts];
  if (month !== now.getUTCMonth() + 1 || day !== now.getUTCDate()) { // getUTCMonth is zero indexed
    return null;
  }

  const yearsSince = now.getUTCFullYear() - year;
  if (yearsSince < 0) return null; // meant for a later year
  const age = yearsSince > 0 ? ` [${yearsSince} years ago]` : '';
  return `- ${text.join(" ")}${age} [#](${message.url})`;
}

const fetchAllMessages = async (channel) => {
  let allMessages = [];
  let lastId;

  while (true) {
    const options = { limit: 100 };
    if (lastId) options.before = lastId;

    const messages = await channel.messages.fetch(options);
    
    if (messages.size === 0) break;
    
    allMessages.push(...messages.values());
    lastId = messages.last().id;
  }

  return allMessages.reverse();
};

exports.loop = loop
