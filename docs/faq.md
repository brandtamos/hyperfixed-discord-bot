# Frequently Asked Questions

## General Questions

### Q: What does this bot do?
A: The Hyperfixed Discord Bot provides several main features:
- **Custom Commands**: Create text responses triggered by commands (standard and secret menu)
- **Pronoun Roles**: Automatic role assignment via emoji reactions
- **Bully Tracking**: Fun statistical tracking for "bully" events with leaderboard
- **Time Zone Display**: Show current time across multiple global locations
- **Unit Conversion**: Automatic conversion for temperature, distance, and weight measurements
- **Thread Management**: Bookmark important threads for easy access
- **Role Management**: Bulk add/remove roles to all server members (MOD only)
- **Word Corrections**: Fun joke responses to certain words (weezer, blimp, skateboard)

### Q: Is this bot free to use?
A: Yes, this is an open-source bot that you can host yourself for free.

### Q: Can I modify the bot for my server?
A: Absolutely! The bot is open-source and designed to be customizable.

## Setup & Installation

### Q: How do I get this bot on my Discord server?
A: You need to host it yourself. Follow the [Discord Setup Guide](discord-setup.md) for complete instructions.

### Q: What hosting services work with this bot?
A: Any service that supports Node.js applications:
- Heroku (free tier available)
- Railway
- Render
- DigitalOcean
- AWS EC2
- Your own server

### Q: Do I need coding experience to set this up?
A: Basic familiarity with Discord and following instructions is helpful, but detailed setup guides are provided.

## Commands & Features

### Q: Who can create custom commands?
A: Only users with the "MOD" role can create or remove custom commands using:
- `!addcommand` and `!removecommand` (standard commands)
- `!addsecretmenucommand` and `!removesecretmenucommand` (secret menu commands)

### Q: What's the difference between standard and secret menu commands?
A: Standard commands appear in `!help`, while secret menu commands appear in `!secretmenu`. Use secret commands for silly or fun responses that might clutter the main help menu.

### Q: How many custom commands can I create?
A: There's no built-in limit, but keep in mind storage and performance considerations.

### Q: What's the pipe `|` separator for in custom commands?
A: It separates the command description from the actual output. Format: `!addcommand name description | output`

### Q: Can I use custom commands to give roles?
A: No, custom commands only send text responses. For individual role assignment, use the built-in pronoun reaction system. For bulk role management, MOD users can use `!addrole` commands.

### Q: What bully commands are available?
A: Any command matching the pattern `!*ully` works (e.g., `!bully`, `!wully`, `!cully`, `!dully`). The bot replaces letters in the output based on the command used.

### Q: Does the bot automatically respond to temperature mentions?
A: Yes! The bot automatically detects temperature values in any message and provides conversions between Celsius and Fahrenheit. It recognizes formats like `75°F`, `75F`, `24°C`, `24C`, and supports negative/decimal values.

### Q: Does the bot automatically respond to distance mentions?
A: Yes! The bot automatically detects distance values in any message and provides conversions between kilometers and miles. It recognizes formats like `5 km`, `5km`, `5 kilometers`, `10 mi`, `10mi`, `10 miles`, and supports decimal values.

### Q: What time zones does the `!time` command show?
A: The `!time` command displays current time in Hyperfixed population centers: Seattle, Fargo, Charleston, Stockholm, and Sydney.

### Q: How does the bully leaderboard work?
A: The `!bullyleaderboard` command shows rankings of users by how many times they've used bully commands, sorted by frequency from highest to lowest.

### Q: How do I bookmark threads?
A: MOD users can use `!addthread <thread_id_or_name> | <description>` to bookmark threads. Anyone can view bookmarked threads with `!threads`.

### Q: Can I add roles to all server members at once?
A: Yes! MOD users can use `!addrole <role_name>` to add a role to all members, or `!dryaddrole <role_name>` to preview the operation first.

### Q: How do I find users who don't have a specific role?
A: MOD users can use `!usersworole <role_name>` which creates a thread listing all users without that role.

### Q: What units does the bot convert automatically?
A: The bot converts:
- **Temperature**: °F ↔ °C
- **Distance**: km ↔ mi, m ↔ ft, cm ↔ in
- **Weight**: kg ↔ lb, g ↔ oz
- **Speed**: km/h ↔ mph

### Q: Why does the bot give two answers for a number like 1.250 km?
A: In some countries that is 1250 km, in others 1.25 km. The bot can't tell which one you mean, so it shows both.

### Q: Why does the bot respond "*Weeer" when I mention Weezer?
A: It's a fun easter egg! The bot also responds to "blimp" with "*blump" and "skateboard" with "*skamtbord".

## Pronoun Roles

### Q: How do pronoun roles work?
A: Users react to a designated message with pronoun emojis. Adding a reaction gives the role, removing it takes the role away.

### Q: Can I customize the pronoun roles?
A: Yes, but you'll need to modify the code. Edit the `emojiToRoleMap` in `index.js` and update the role IDs.

### Q: What if I don't want pronoun roles?
A: Simply don't set up the reaction message or leave the environment variables empty.

## Troubleshooting

### Q: The bot isn't responding to commands
A: Check these common issues:
1. Bot token is correct in `.env`
2. Bot has "Send Messages" permission
3. Bot can see the channel you're typing in
4. Bot is online (check your hosting service)

### Q: Pronoun roles aren't being assigned
A: Verify:
1. `PRONOUN_REACTION_POST_ID` matches your reaction message
2. Bot has "Manage Roles" permission
3. Bot's role is higher than pronoun roles in Discord's role hierarchy
4. Role IDs in code match your Discord server's role IDs

### Q: Custom commands aren't working
A: Ensure:
1. You have the "MOD" role
2. Using correct syntax: `!addcommand name description | output`
3. Including the pipe separator `|`
4. Bot has storage permissions (check hosting service)

### Q: "Permission denied" errors
A: The bot's role must be positioned higher than any roles it needs to manage in Discord's role hierarchy.

## Development & Customization

### Q: Can I add new features?
A: Yes! The bot is designed to be extensible. Check the code in the main files to understand how features are implemented.

### Q: How do I backup my custom commands?
A: Custom commands are stored in the `storage/` directory. Back up this folder to preserve your commands.

### Q: Can I change the command prefix from `!`?
A: Yes, but you'll need to modify the code. Search for command parsing logic in `index.js`.

### Q: How do I update the bot?
A: 1. Backup your `.env` file and `storage/` directory
2. Pull latest changes from the repository
3. Install the matching dependencies: `npm ci`
4. Compare your `.env` with `.env_example` and add the settings that are new, such as `MOD_ROLE_ID`
5. Restart the bot, and look at its first lines of output: it says which settings are missing

## Performance & Limits

### Q: How many servers can this bot be in?
A: Why?

### Q: What are Discord's rate limits?
A: Discord limits API requests. The bot handles basic rate limiting, but avoid spamming commands.

### Q: How much storage does the bot use?
A: Very little. Custom commands and bully statistics are stored as small JSON files.

## Getting Help

### Q: Where can I report bugs?
A: Open an issue on the [GitHub repository](https://github.com/brandtamos/hyperfixed-discord-bot).

### Q: How do I request new features?
A: You don't. They're given to you like bread is thrown to the masses. 

### Q: Is there a Discord server for support?
A: Currently, support is provided through GitHub issues and documentation. Or you can ask a bot thot in chat. 

## Easter Eggs

### Q: What's the Weezer thing about?
A: I've never heard of Weezer, could you be more specific?

### Q: What's a blump?
A: Wouldn't you like to know.

### Q: Are there other hidden features?
A: The bully tracking system has some fun letter replacement features. Try different `!*ully` commands and see what happens!

### Q: What's up with the blimp references? 
A: Sit down, let me tell you 15 stories about piloting a blump.
