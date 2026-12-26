'use strict';

const { Client, GatewayIntentBits, messageLink, Partials, Options } = require('discord.js');

//discord.js cache config. use this to keep virtual memory from ballooning out of control
const MESSAGE_CACHE_SIZE = 50;
const MEMBER_CACHE_SIZE = 200;
const SWEEP_INTERVAL = 3600;
const MESSAGE_LIFETIME = 1800;

const client = new Client({ intents: [GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions],
    //without Partials.User, a removed reaction is ignored when the bot has not seen that user since it started
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User],

    //stored texts, thread names and user names end up in our messages, and none of them may ping anyone.
    //the mod reminders and the Big Dog set their own rule
    allowedMentions: { parse: [], repliedUser: true },

    //makecache options set hard limits on cache sizes
    makeCache: Options.cacheWithLimits({
        MessageManager: MESSAGE_CACHE_SIZE, 
        GuildMemberManager: { 
            maxSize: MEMBER_CACHE_SIZE,
            keepOverLimit: (member) => member.id === client.user.id, 
        },
        ThreadManager: 0, //disabling thread caching saves a lot of memory
    }),
    
    //sweepers periodically clean up global caches based on age/activity
    sweepers: {
        ...Options.DefaultSweeperSettings,
        users: { 
            interval: SWEEP_INTERVAL, 
            filter: () => (user) => user.id !== client.user.id && user.bot, //it's important to not remove the bot itself from the cache
        },
        messages: {
            interval: SWEEP_INTERVAL,
            lifetime: MESSAGE_LIFETIME,
        },
        guildMembers: {
            interval: SWEEP_INTERVAL,
            filter: () => (member) => !member.user.bot && (Date.now() - member.joinedTimestamp > 3600000), 
        }
    } 
});

require('dotenv').config();
const storage = require('./storage.js');
const bully = require('./bully.js');
const threads = require('./threads.js');
const timezone = require('./timezone.js');
const conversion = require('./conversion.js');
const commands = require('./commands.js');
const roletoall = require('./roletoall.js');
const sentience = require('./sentience.js');
const bigDogOfTheWeek = require('./bigDogOfTheWeek.js');
const flightWx = require('./flightwx.js');
const stats = require('./stats.js');
const modReminders = require('./modReminders.js');
const { MAX_MESSAGE_LENGTH, sendLong } = require('./send.js');

const REACTION_CHANNEL_ID = process.env.REACTION_CHANNEL_ID;
const MOD_ROLE_ID = process.env.MOD_ROLE_ID;

if (!MOD_ROLE_ID) {
  console.error('MOD_ROLE_ID is not set, so nobody can use the MOD commands.');
}

let EMOJI_TO_ROLES;
try {
  ( { EMOJI_TO_ROLES } = require('./emojiToRoles.js'));
} catch (err) {
  if (err.code === 'MODULE_NOT_FOUND') {
    console.log(`No emojiToRoles.js exists, not using emoji to role function.`)
  } else {
    console.log(`Emoji to roles error: ${err}`);
  }
}

// Always fall back to an empty map so a missing/unloadable emojiToRoles.js
// (e.g. when required under a test runner) can't crash the whole bot at startup.
if (!EMOJI_TO_ROLES) {
  EMOJI_TO_ROLES = new Map();
}

/** @type {RegExp} Regular expression to match bully commands (e.g., !bully, !wully, !cully) */
const bullyRegex = /^!\p{L}ully$/u;

/** @type {Set<string>} All built-in commands handled by the switch below, used for usage stats */
const BUILTIN_COMMANDS = new Set([
    "!help", "!secretmenu", "!bullyleaderboard", "!time",
    "!addcommand", "!removecommand", "!addsecretmenucommand", "!removesecretmenucommand",
    "!addthread", "!removethread", "!threads",
    "!dryaddrole", "!addrole", "!dryremoverole", "!removerole", "!usersworole",
    "!botsay", "!botreact",
    "!pickbigdog", "!setbigdog", "!bigdog",
    "!metar", "!taf", "!commandstats"
]);

/** @type {Map<string,string>} Maps words to their joke corrections */
const wordToCorrectionMap = new Map([
    ['weezer', 'Weeer'],
    ['blimp', 'blump'],
    ['blimps', 'blumps'],
    ['skateboard', 'skamtbord']
  ]);

//one failed request to Discord must never take the bot down
client.on('error', error => console.error('Discord client error:', error));
process.on('unhandledRejection', error => console.error('Unhandled rejection:', error));

/**
 * Checks if a command matches the bully pattern (!*ully)
 * @param {string} command - The command to check
 * @returns {boolean} True if command matches bully pattern
 */
function isBullyCommand(command) {
    return command.match(bullyRegex);
}

//listen for messages
client.on("messageCreate", async msg => {

    // ignore messages from bots, including self, and Discord's own notices,
    // which carry text like a new thread's title in the name of the member who made it
    if (msg.author.bot || msg.system) return;

    // there is one set of commands, threads and counters, so other servers must stay out of it
    if (!isHomeServer(msg.guild)) return;

    // checked before the first await, because the small member cache may drop the author while we wait
    const isMod = userIsMod(msg);

    try {
        await handleMessage(msg, isMod);
    } catch (error) {
        console.error('Failed to handle a message:', error);
        // a MOD should know that a command failed, but this answer can fail for the same reason
        if (isMod) await msg.reply('Sorry, that did not work. The reason is in my log.').catch(() => {});
    }
});

/**
 * Runs everything a message asks for
 * @async
 * @param {import('discord.js').Message} msg - Discord message object
 * @param {boolean} isMod - Whether the author may use the MOD commands
 */
async function handleMessage(msg, isMod){
    /*
     * catches any units setup for conversion through 
     * conversion.js and converts them
     */
    await convertUnits(msg);

    const command = msg.content.split(/\s+/)[0].toLowerCase();

    await commands.checkForCommand(msg, command);

    // track usage of recognized built-in commands
    if(BUILTIN_COMMANDS.has(command)){
        stats.recordCommand(command);
    }

    if(isBullyCommand(command)){
        // switch doesn't deal well with wildcard matching so first check for a *ully command
        // counted under one name: there are far too many letters to count each variant
        stats.recordCommand("!*ully");
        await bully.bullyHasHappened(msg, command);
        return;
    }

    switch(command){
        case "!help":
            await postHelp(msg);
            break;
        case "!secretmenu":
            await postSecretMenu(msg);
            break;
        case "!bullyleaderboard":
            await bully.getLeaderboard(msg);
            break;
        case "!time":
            await timezone.now(msg);
            break;
        case "!addcommand":
            if(isMod) await commands.addCommand(msg, commands.CommandType.STANDARD);
            break;
        case "!removecommand":
            if(isMod) await commands.removeCommand(msg, commands.CommandType.STANDARD);
            break;
        case "!addsecretmenucommand":
            if(isMod) await commands.addCommand(msg, commands.CommandType.SECRETMENU);
            break;
        case "!removesecretmenucommand":
            if(isMod) await commands.removeCommand(msg, commands.CommandType.SECRETMENU);
            break;
        case "!addthread":
            if(isMod) await threads.add(msg);
            break;
        case "!removethread":
            if(isMod) await threads.remove(msg);
            break;
        case "!threads":
            await threads.list(msg);
            break;
        case "!dryaddrole":
            if(isMod) await roletoall.addRoleToAllCommand(msg, roletoall.getRoleFromCommand(msg), false);
            break;
        case "!addrole":
            if(isMod) await roletoall.addRoleToAllCommand(msg, roletoall.getRoleFromCommand(msg), true);
            break;
        case "!dryremoverole":
            if(isMod) await roletoall.removeRoleFromAllCommand(msg, roletoall.getRoleFromCommand(msg), false);
            break;
        case "!removerole":
            if(isMod) await roletoall.removeRoleFromAllCommand(msg, roletoall.getRoleFromCommand(msg), true);
            break;
        case "!usersworole":
            if(isMod) await roletoall.listUsersWithoutRoleCommand(msg, roletoall.getRoleFromCommand(msg));
            break;
        case "!botsay":
            if(isMod) await sentience.botSay(msg);
            break;
        case "!botreact":
            if(isMod) await sentience.botReact(msg);
            break;
        case "!pickbigdog":
            if(isMod) await bigDogOfTheWeek.pickRandomMember(msg);
            break;
        case "!setbigdog":
            if(isMod) await bigDogOfTheWeek.setBigDog(msg);
            break;
        case "!bigdog":
            await bigDogOfTheWeek.getCurrentBigDog(msg);
            break;
        case "!commandstats":
            if(isMod) await sendLong(msg.channel, stats.formatStats());
            break;
        case "!metar":
            await flightWx.wx("metar", msg);
            break;
        case "!taf":
            await flightWx.wx("taf", msg);
            break;
        default:
            break;
    }

    let correctionResponse = "";
    const regex = new RegExp(`\\b[^\\w\\s]*(${Array.from(wordToCorrectionMap.keys()).join("|")})[^\\w\\s]*\\b`, 'ig');
    for(const match of msg.content.matchAll(regex)){
        correctionResponse += `*${wordToCorrectionMap.get(match[1].toLowerCase())}\n`;
    }
    await autoReply(msg, correctionResponse);
}

/**
 * Answers a message that did not ask for an answer. One message in is at most one message out,
 * so a wall of units or corrections that does not fit gets no answer at all.
 * @async
 * @param {import('discord.js').Message} msg - Discord message object
 * @param {string} text - The answer, may be empty
 */
async function autoReply(msg, text){
    if(text.length > 0 && text.length <= MAX_MESSAGE_LENGTH){
        await msg.channel.send(text);
    }
}

/**
 * Displays help message with all available commands including custom ones
 * @param {import('discord.js').Message} msg - Discord message object
 */
async function postHelp(msg){
    let response = '`!help` - display this message\n' +
        '`!time` - show the current time in Hyperfixed population centers\n'+
        '`!threads` - shows all bookmarked threads on the server\n'+
        '`!secretmenu` - show the secret menu of silly commands\n';


    //populate the rest of the help list from stored commands
    let commandList = commands.getStandardCommands();
    commandList.forEach((command) => {
        let newHelpLine = "`" + command.command + "` - " + command.description + "\n";
        response = response + newHelpLine;
    });
    await sendLong(msg.channel, response);
}

/**
 * Displays the secret menu commands
 * @param {import('discord.js').Message} msg - Discord message object
 */
async function postSecretMenu(msg){

    let response = '`!bully` - use this any time brandtamos is bullied\n' +
        '`!bullyleaderboard` - show the current bullying leaderboard\n' +
        '`!bigdog` - show the current Big Dog of the Week\n';

    let secretMenuCommands = commands.getSecretMenuCommands();
    secretMenuCommands.forEach((command) => {
        let newSecretMenuLine = "`" + command.command + "` - " + command.description + "\n";
        response = response + newSecretMenuLine;
    });
    await sendLong(msg.channel, response);
}

/**
 * Checks if this is our own server: the one that has the MOD role
 * The server's own ID does not count: that is the @everyone role, and would make every member a MOD
 * @param {import('discord.js').Guild} guild - Discord server
 * @returns {boolean} True for our own server, or when no MOD role is configured
 */
function isHomeServer(guild){
    return !MOD_ROLE_ID || (MOD_ROLE_ID !== guild.id && guild.roles.cache.has(MOD_ROLE_ID));
}

/**
 * Checks if the user has MOD role permissions
 * Looks for the role by ID: anyone can make a role called "MOD" in a server of their own
 * @param {import('discord.js').Message} msg - Discord message object
 * @returns {boolean} True if user has MOD role
 */
function userIsMod(msg){
    return Boolean(MOD_ROLE_ID) && msg.member.roles.cache.has(MOD_ROLE_ID);
}

async function convertUnits(msg){
  try {
    const messageText = msg.content;
    const responseMessage = conversion.make(messageText);

    await autoReply(msg, responseMessage);
  }
  catch(error) {
    console.error('Unit conversion failed:', error);
    return;
  }
}

/**
 * Gives or takes the role that belongs to a reaction on one of our tracked messages
 * @async
 * @param {import('discord.js').MessageReaction} reaction
 * @param {import('discord.js').User} user
 * @param {'add'|'remove'} action
 */
async function changeReactionRole(reaction, user, action){
    // message ID and emoji name are always there, also when the bot does not have the message in its cache
    const roleId = EMOJI_TO_ROLES.get(reaction.message.id)?.get(reaction.emoji.name);
    if (!roleId) return;

    try {
        const member = await reaction.message.guild.members.fetch(user.id);
        await member.roles[action](roleId);
        console.log(`${member.user.tag} ${action} ${reaction.emoji.name}`);
    } catch (error) {
        console.error(`Failed to ${action} the role for ${reaction.emoji.name}:`, error);
    }
}

client.once('ready', () => {
    if (!client.guilds.cache.some(isHomeServer)) {
        console.error(`None of my servers has a role with the ID ${MOD_ROLE_ID}, so I ignore every message. Check MOD_ROLE_ID.`);
    }
});

//read message reactions
client.on('messageReactionAdd', (reaction, user) => changeReactionRole(reaction, user, 'add'));
client.on('messageReactionRemove', (reaction, user) => changeReactionRole(reaction, user, 'remove'));

//check at startup that the posts to track reactions on can be found
if (EMOJI_TO_ROLES.size !== 0) {
  client.once('ready', async () => {
    for (const messageId of EMOJI_TO_ROLES.keys()) {
      try {
        const channel = await client.channels.fetch(REACTION_CHANNEL_ID);
        const trackedMessage = await channel.messages.fetch(messageId); 
        console.log(`Tracking reactions on message: ${trackedMessage.id}`)
      } catch (err) {
        console.error(`Failed to fetch message ${messageId}:`, err.message); 
      }
    }
  });
}


client.login(process.env.BOT_TOKEN).catch(err => {
    console.error(err);
    process.exit(1);
});

//let the changes in progress reach the disk first
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
        console.log('destroying bot client');
        await client.destroy();
        await storage.idle();
        process.exit(0);
    });
}



client.once('ready', async () => {
  const { MODREMINDERS_CHANNEL_ID, MODREMINDER_RESPONSE_CHANNEL_ID } = process.env;
  if (!MODREMINDERS_CHANNEL_ID || !MODREMINDER_RESPONSE_CHANNEL_ID) {
    console.log('MODREMINDERS_CHANNEL_ID and MODREMINDER_RESPONSE_CHANNEL_ID are not both set, so there are no mod reminders.');
    return;
  }

  async function loop() {
    try {
      const reminderChannel = await client.channels.fetch(MODREMINDERS_CHANNEL_ID);
      const responseChannel = await client.channels.fetch(MODREMINDER_RESPONSE_CHANNEL_ID);
      await modReminders.loop(reminderChannel, responseChannel);
    } catch (error) {
      console.error('Mod reminders failed, trying again in a minute:', error);
    }
    setTimeout(loop, 60000 - (Date.now() % 60000));
  }

  loop();
});
