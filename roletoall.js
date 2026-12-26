'use strict';

const { ThreadAutoArchiveDuration } = require('discord.js');
const { fetchEveryone } = require('./members.js');
const { sendLong } = require('./send.js');

const MAX_THREAD_NAME_LENGTH = 100;

function getRoleFromCommand(msg) {
  return msg.content.split(/\s+/).slice(1).join(" ");
}

/*
 * Try to get the role by either id or name
 */
function findRole(msg, role) {
  const cache = msg.guild.roles.cache
  return cache.get(role) ?? cache.find(r => r.name.toLowerCase() === role.toLowerCase());
}

/*
 * The bot can hand out every role below its own, whoever asks, so the rank of the caller is checked here.
 * This is Discord's own rule: only roles below your highest role are yours to give or take.
 */
async function callerOutranks(msg, role) {
  const caller = await msg.guild.members.fetch(msg.author.id);
  return msg.guild.ownerId === caller.id || caller.roles.highest.comparePositionTo(role) > 0;
}

/* 
 * msg = msg that triggers the bot 
 * roleInput = role id or name as typed
 * action = 'add' or 'remove'
 * forReal = boolean, if false do dry run
 */ 
async function changeRoleForAll(msg, roleInput, action, forReal) {
  const role = findRole(msg, roleInput);
  if (!role) {
    await msg.channel.send(`Something went wrong, failed to ${action} role. Make sure that \`${roleInput}\` is a role.`);
    return;
  }
  if (role.id === msg.guild.id) {
    // every request to change it would be refused, one for each member
    await msg.channel.send(`I can't ${action} \`${role.name}\`: every member has it, and nobody can lose it.`);
    return;
  }
  if (!await callerOutranks(msg, role)) {
    await msg.channel.send(`You can only ${action} roles that are below your own highest role, and \`${role.name}\` is not.`);
    return;
  }

  if (!role.editable) {
    await msg.channel.send(`I can't ${action} \`${role.name}\`: I need the Manage Roles permission, and my own role has to be above it.`);
    return;
  }

  const everyone = await fetchEveryone(msg.guild);
  const members = everyone.filter(member => member.roles.cache.has(role.id) === (action === 'remove'));

  // the audit log would only name the bot
  const reason = `Asked for by ${msg.author.username} [${msg.author.id}]`;

  let failed = 0;
  for (const member of members.values()) {
    console.log(`${forReal ? '' : 'DRY RUN: '}${action} [${role.name}] role: ${member.user.username} [${member.user.id}]`);
    if (forReal) {
      try {
        await member.roles[action](role.id, reason);
      } catch (err) {
        console.error(err);
        failed++;
      }
    }
  }

  const change = action === 'add' ? 'adding' : 'removing';
  const count = `${members.size - failed} of the ${members.size} members it had to change (${everyone.size} members in total)`;
  await msg.channel.send(`${forReal ? 'Finished' : 'DRY RUN: Finished'} ${change} the role \`${role.name}\`: ${count}.`);
}

async function addRoleToAllCommand(msg, role, giveRole) {
  await changeRoleForAll(msg, role, 'add', giveRole);
}

async function removeRoleFromAllCommand(msg, role, removeRole) {
  await changeRoleForAll(msg, role, 'remove', removeRole);
}

async function listUsersWithoutRoleCommand(msg, roleInput) {
  const role = findRole(msg, roleInput);
  if (!role) {
    await msg.channel.send(`Something went wrong. Is \`${roleInput}\` really a role?`);
    return;
  }

  const everyone = await fetchEveryone(msg.guild);
  const users = everyone
    .filter(member => !member.roles.cache.has(role.id))
    .map(member => `${member.user.username} [${member.user.id}]`);

  if (users.length === 0) {
    await msg.channel.send(`All users have the role \`${role.name}\``);
    return;
  }

  // threads and voice channels can't hold a thread, so a list asked for in one of those is posted right there
  const target = !msg.channel.threads ? msg.channel : await msg.channel.threads.create({
    name: `Users without the \`${role.name}\` role`.slice(0, MAX_THREAD_NAME_LENGTH),
    autoArchiveDuration: ThreadAutoArchiveDuration.OneHour,
  });
  await sendLong(target, users.join('\n'));
}

exports.getRoleFromCommand = getRoleFromCommand;
exports.addRoleToAllCommand = addRoleToAllCommand;
exports.removeRoleFromAllCommand = removeRoleFromAllCommand;
exports.listUsersWithoutRoleCommand = listUsersWithoutRoleCommand;
