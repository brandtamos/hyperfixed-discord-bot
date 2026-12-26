'use strict';

const storage = require('./storage.js');
const stats = require('./stats.js');
const { sendLong } = require('./send.js');

let commandList = [];
let secretMenuCommandList = [];

const CommandType = Object.freeze({
    STANDARD: 'standard',
    SECRETMENU: 'secretmenu'
});

//async start functions
const start = async function(){
    //load help commands into memory on app start
    commandList = await storage.get("storedCommands") ?? [];

    //load secret menu items into memory
    secretMenuCommandList = await storage.get("storedSecretMenuCommands") ?? [];
}
// stays rejected when loading fails, so that no change can replace a list we could not read
const ready = start();
ready.catch(error => console.error('Failed to load the custom commands:', error));

/** Stores a changed list. When that fails the change is gone from memory too, not only after the next restart. */
async function store(commandType, list){
    try {
        await storage.set(commandType === CommandType.SECRETMENU ? "storedSecretMenuCommands" : "storedCommands", list);
    } catch (error) {
        await start();
        throw error;
    }
}

/**
 * Checks if a command exists in storage and executes it
 * @async
 * @param {import('discord.js').Message} msg - Discord message object
 * @param {string} command - The command to check for
 */
async function checkForCommand(msg, command){
    const commandObject = commandList.find(commandObj => commandObj.command == command)
        ?? secretMenuCommandList.find(commandObj => commandObj.command == command);

    if(commandObject){
        stats.recordCommand(command);
        await sendLong(msg.channel, commandObject.commandText);
    }
}

/**
 * Reads "!addcommand name description | output".
 * Everything after the first | is output, so the output may contain more of them.
 * A name of more than 100 characters is a mistake, and would not fit in our answers.
 * @param {string} content - The whole message
 * @returns {{command: string, description: string, commandText: string}|null} null when a part is missing
 */
function parseNewCommand(content){
    const match = content.match(/^\S+\s+([^\s|]{1,100})\s([^|]*)\|([\s\S]*)$/);
    if(!match || !match[3].trim()){
        return null;
    }
    const name = match[1].toLowerCase();
    return {
        command: name.startsWith('!') ? name : "!" + name,
        description: match[2].trim(),
        commandText: match[3].trim()
    };
}

/**
 * Adds a new custom command with description and output text
 * @async
 * @param {import('discord.js').Message} msg - Discord message invoking command
 * @returns {Promise<void>}
 */
async function addCommand(msg, commandType){
    await ready;

    const commandObject = parseNewCommand(msg.content);
    if(!commandObject){
        await msg.reply("Sorry, I didn't understand that! Make sure your request is formatted in the form of:\n`!addcommand commmandName commandDescription | commandOutput`");
        return;
    }

    const list = commandType === CommandType.SECRETMENU ? secretMenuCommandList : commandList;
    if(list.some(command => command.command == commandObject.command)){
        await msg.reply("Command `" + commandObject.command + "` already exists.");
        return;
    }

    list.push(commandObject);
    await store(commandType, list);
    await msg.reply("Command `" + commandObject.command + "` has been successfully added!");
}

/**
 * Removes an existing custom command
 * @async
 * @param {import('discord.js').Message} msg - Discord message invoking command
 * @returns {Promise<void>}
 */
async function removeCommand(msg, commandType){
    await ready;

    // only spaces separate here: older versions of the bot stored names with a line break in them
    let commandToRemove = msg.content.split(/ +/)[1]?.trim().toLowerCase();
    if(!commandToRemove){
        await msg.reply("Tell me which command to remove, for example `!removecommand !gamer`.");
        return;
    }
    if(commandToRemove.charAt(0) != '!'){
        commandToRemove = "!" + commandToRemove;
    }

    const list = commandType === CommandType.SECRETMENU ? secretMenuCommandList : commandList;
    const position = list.findIndex(commandObj => commandObj.command == commandToRemove);
    if(position === -1){
        await msg.reply("There is no command `" + commandToRemove + "`.");
        return;
    }

    list.splice(position, 1);
    await store(commandType, list);
    await msg.reply("Command " + commandToRemove +  " has been removed!");
}

function getStandardCommands(){
    return commandList;
}

function getSecretMenuCommands(){
    return secretMenuCommandList;
}

module.exports = {
    CommandType,
    checkForCommand,
    addCommand,
    removeCommand,
    getStandardCommands,
    getSecretMenuCommands
}
