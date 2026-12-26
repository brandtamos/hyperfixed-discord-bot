'use strict';

const storage = require('./storage.js');
const { sendLong } = require('./send.js');

/**
 * Calculates time since last bully event and updates timestamp
 * @async
 * @returns {Promise<number>} Time difference in milliseconds
 */
async function getTimeSinceLastBully() {
    const currentTimestamp = new Date().getTime();
    let timeSinceLastBully = 0;

    await storage.update("lastBullyTime", lastBullyTime => {
        // Handle NaN bullys (e.g., first run).
        if (!isNaN(lastBullyTime)) {
            timeSinceLastBully = currentTimestamp - lastBullyTime;
        }
        return currentTimestamp;
    });

    return timeSinceLastBully;
}

/**
 * Increments the bully counter and returns the new count
 * @async
 * @returns {Promise<number>} New bully count
 */
async function incrementAndGetBullyCount() {
    // Handle NaN bullys (e.g., first run).
    return storage.update("bullyCount", bullyCount => (isNaN(bullyCount) ? 0 : bullyCount) + 1);
}

async function updateLeaderboard(bullierName){
    await storage.update("bullyLeaderboard", (leaderBoard = []) => {
        const leaderBoardEntry = leaderBoard.find(entry => entry.userName == bullierName);
        if(leaderBoardEntry){
            //increment bully count for user
            leaderBoardEntry.bullyCount++;
        }
        else{
            //new bullier! add them to the leaderboard array
            leaderBoard.push({userName: bullierName, bullyCount: 1});
        }
        return leaderBoard;
    });
}

async function getLeaderboard(msg){
    const storedLeaderboard = await storage.get("bullyLeaderboard");

    //handle an empty leaderboard
    if (typeof storedLeaderboard == 'undefined'){
        await msg.channel.send('Nobody has bullied yet!');
        return;
    }

    const sortedLeaderboard = storedLeaderboard.sort((a, b) => b.bullyCount - a.bullyCount);

    let responseMessage = '>>> '; //this sets a block quote in markdown
    sortedLeaderboard.forEach(element => {
        responseMessage = responseMessage + '`' + element.userName + '`: `' + element.bullyCount + '`\n';
    });

    await sendLong(msg.channel, responseMessage);
}

/**
 * Updates bully record if current time exceeds previous record
 * @async
 * @param {number} diffTime - Time difference in milliseconds
 * @returns {Promise<number>} Current record time in milliseconds
 */
async function getAndSetBullyRecord(diffTime) {
    // Handle NaN bullys (e.g., first run).
    return storage.update("bullyRecord", bullyRecord => Math.max(isNaN(bullyRecord) ? 0 : bullyRecord, diffTime));
}

/**
 * Handles bully tracking commands with dynamic output based on command used
 * @async
 * @param {import('discord.js').Message} msg - Discord message object
 * @param {string} command - The bully command used (e.g., !bully, !wully)
 */
async function bullyHasHappened(msg, command){
    const diffTime = await getTimeSinceLastBully();
    const newBullyCount = await incrementAndGetBullyCount();
    const currentBullyRecord = await getAndSetBullyRecord(diffTime);

    const dayDiff = Math.floor((diffTime) / (1000 * 3600 * 24));
    const hours = Math.floor((diffTime % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const minutes = Math.floor((diffTime % (60 * 60 * 1000)) / (60 * 1000));
    const seconds = Math.floor((diffTime % (60 * 1000)) / 1000);

    const recordDays = Math.floor((currentBullyRecord) / (1000 * 3600 * 24));
    const recordHours = Math.floor((currentBullyRecord % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const recordMinutes = Math.floor((currentBullyRecord % (60 * 60 * 1000)) / (60 * 1000));
    const recordSeconds = Math.floor((currentBullyRecord % (60 * 1000)) / 1000);

    //update leaderboard count
    await updateLeaderboard(msg.author.username);

    const ch = [...command][1].toLowerCase(); //not charAt(1), which cuts letters like 𝐛 in half
    const bullyMsg = `${ch.toUpperCase()}enevolent moderator **${ch}randtamos** has ${ch}een ${ch}ullied.\n\nIt has ${ch}een **${dayDiff} days, ${hours} hours, ${minutes} minutes and ${seconds} seconds** since **${ch}randtamos** was last ${ch}ullied.\n\n**${ch}randtamos** has ${ch}een ${ch}ullied a total of **${newBullyCount} times**.\n\nThe record for the longest amount of time **${ch}randtamos** has not ${ch}een ${ch}ullied is **${recordDays} days, ${recordHours} hours, ${recordMinutes} minutes and ${recordSeconds} seconds**.`
    await msg.channel.send(bullyMsg);
}

exports.bullyHasHappened = bullyHasHappened;
exports.getLeaderboard = getLeaderboard;
