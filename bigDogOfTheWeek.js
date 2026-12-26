'use strict';

const { fetchEveryone } = require('./members.js');
const storage = require('./storage.js');
const { splitMessage } = require('./send.js');

const memberCache = {
    userNames: null,
    lastFetched: 0,
    TTL: 5 * 60 * 1000 // 5 minutes in milliseconds
};

/** Unlike our other messages, these may ping the person they name. Roles and @everyone stay quiet. */
async function announce(channel, text) {
    for (const content of splitMessage(text)) {
        await channel.send({ content, allowedMentions: { parse: ['users'] } });
    }
}

async function pickRandomMember(msg) {
    const now = Date.now();

    //if cache is expired, fetch members from discord
    if (!memberCache.userNames || (now - memberCache.lastFetched) > memberCache.TTL) {
        try {
            const members = await fetchEveryone(msg.guild);

            // Update the cache
            memberCache.userNames = members.map(m => m.user.username);
            memberCache.lastFetched = now;
        } catch (error) {
            console.error("Fetch failed:", error);
            // If fetch fails, fall back to the names from last time if there are any
            if (!memberCache.userNames) {
                await msg.channel.send('I could not get the list of members. Try again later.');
                return;
            }
        }
    }
    const randomIndex = Math.floor(Math.random() * memberCache.userNames.length);
    await msg.channel.send(memberCache.userNames[randomIndex]);
}

async function setBigDog(msg){
    const bigDogName = msg.content.split(/\s+/)[1];
    if (!bigDogName) {
        await msg.reply('Tell me who it is, for example `!setbigdog brandtamos`.');
        return;
    }

    //expire big dog status in 7 days
    const bigDogExpires = (Math.floor(Date.now())) + (7 * 24 * 60 * 60 * 1000); 

    let bigDogObj = {bigDogName: bigDogName, bigDogExpires: bigDogExpires};
    await storage.set('bigDogOfTheWeek', bigDogObj);

    await announce(msg.channel, bigDogName + ' is Big Dog of the Week');
}

async function getCurrentBigDog(msg){
    const currentBigDog = await storage.get('bigDogOfTheWeek');
    if (typeof currentBigDog == 'undefined' || currentBigDog.bigDogExpires < Date.now()){
        await msg.channel.send('There is not currently a Big Dog of the Week');
    }
    else{
        await announce(msg.channel, 'The current Big Dog of the Week is ' + currentBigDog.bigDogName);
    }
}

exports.pickRandomMember = pickRandomMember;
exports.setBigDog = setBigDog;
exports.getCurrentBigDog = getCurrentBigDog;
