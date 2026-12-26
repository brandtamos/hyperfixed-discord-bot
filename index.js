'use strict';

const { Client, GatewayIntentBits, messageLink, Partials, Options } = require('discord.js');

//discord.js cache config. use this to keep virtual memory from ballooning out of control
const MESSAGE_CACHE_SIZE = 50;
const MEMBER_CACHE_SIZE = 200;
const SWEEP_INTERVAL = 3600;
const MESSAGE_LIFETIME = 1800;
const MAX_MESSAGE_LENGTH = 2000;

const client = new Client({ intents: [GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction],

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
const storage = require('node-persist');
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

const REACTION_CHANNEL_ID = process.env.REACTION_CHANNEL_ID;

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
 * Initializes the bot's persistent storage and loads existing commands
 * @async
 * @function
 * @returns {Promise<void>}
 */
const start = async function(){
    await storage.init({dir: 'storage'});

}
start();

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

    // ignore messages from bots, including self
    if (msg.author.bot) return;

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
        stats.recordCommand(command);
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
            if(isMod) await sentience.botSay(msg, client);
            break;
        case "!botreact":
            if(isMod) await sentience.botReact(msg, client);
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
            if(isMod) await msg.channel.send(stats.formatStats());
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
    if(correctionResponse){
        await msg.channel.send(correctionResponse)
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
    await msg.channel.send(response);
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
        if ((response.length + newSecretMenuLine.length) >= MAX_MESSAGE_LENGTH) {
            msg.channel.send(response);
            response = '';
        }
        response = response + newSecretMenuLine;
    });

    if (response.length > 0) {
        await msg.channel.send(response);
    }
}

/**
 * Checks if the user has MOD role permissions
 * @param {import('discord.js').Message} msg - Discord message object
 * @returns {boolean} True if user has MOD role
 */
function userIsMod(msg){
    return msg.member.roles.cache.find(r => r.name === "MOD")
}

async function convertUnits(msg){
  try {
    const messageText = msg.content;
    const responseMessage = conversion.make(messageText);

    if(responseMessage.length > 0) {
      await msg.channel.send(responseMessage);
    }
  }
  catch(error) {
    console.error('Unit conversion failed:', error);
    return;
  }
}

//read message reactions
client.on('messageReactionAdd', async (reaction, user) => {
    // Handle partials
    if (reaction.partial) {
        try {
            await reaction.fetch();
        } catch (error) {
            console.error('Failed to fetch reaction:', error);
            return;
        }
    }

  if (EMOJI_TO_ROLES.size !== 0) {
      if (EMOJI_TO_ROLES.has(reaction.message.id)) {
        const emojiToRoleMap = EMOJI_TO_ROLES.get(reaction.message.id);

        console.log(`${user.tag} added ${reaction.emoji.name}`);

        if(emojiToRoleMap.has(reaction.emoji.name)){
          let roleId = emojiToRoleMap.get(reaction.emoji.name);

          const guild = reaction.message.guild;
          const member = await guild.members.fetch(user.id);

          await member.roles.add(roleId).catch(console.error);
        }
      }
    }
});

client.on('messageReactionRemove', async (reaction, user) => {
    if (reaction.partial) {
        try {
            await reaction.fetch();
        } catch (error) {
            console.error('Failed to fetch reaction:', error);
            return;
        }
    }

   if (EMOJI_TO_ROLES.size !== 0) {
       if (EMOJI_TO_ROLES.has(reaction.message.id)) {
         const emojiToRoleMap = EMOJI_TO_ROLES.get(reaction.message.id);
         
         console.log(`${user.tag} removed ${reaction.emoji.name}`);

         if(emojiToRoleMap.has(reaction.emoji.name)){
           let roleId = emojiToRoleMap.get(reaction.emoji.name);

           const guild = reaction.message.guild;
           const member = await guild.members.fetch(user.id);

           await member.roles.remove(roleId).catch(console.error);
         }
       }
     }
});

//setting up posts to track reactions on
if (EMOJI_TO_ROLES.size !== 0) {
  client.once('ready', async () => {
    const channel = await client.channels.fetch(REACTION_CHANNEL_ID);
    const trackedMessages = [];
    for (const [messageId, emojiToRoleMap] of EMOJI_TO_ROLES) {
      try {
        const trackedMessage = await channel.messages.fetch(messageId); 
        console.log(`Tracking reactions on message: ${trackedMessage.id}`)
        trackedMessages.push(trackedMessage);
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

process.on("exit",  () => {
    console.log('destroying bot client');
    client.destroy();
});



client.once('ready', async () => {
  const reminderChannel = await client.channels.fetch(process.env.MODREMINDERS_CHANNEL_ID);
  const responseChannel = await client.channels.fetch(process.env.MODREMINDER_RESPONSE_CHANNEL_ID);
  
  async function loop() {
    let now = new Date();
    modReminders.loop(reminderChannel, responseChannel);
    now = new Date();                  // allow for time passing
    let delay = 60000 - (now % 60000);     
    setTimeout(loop, delay);
  }

  loop();
});

