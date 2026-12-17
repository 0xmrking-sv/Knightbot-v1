module.exports.config = {
    role: 0,
    countDown: 0,
    category: "Box",
    shortDescription: "Change your group Emoji",
    longDescription: "Change your group Emoji",
    guide: "{pn} groupemoji [name]",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
  
	name: "groupemoji",
	aliases: ["setemoji"],
	version: "1.0.0", 
	hasPermssion: 0,
	credits: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
	description: "Change your group Emoji",
	commandCategory: "Box", 
	usages: "groupemoji [name]", 
	cooldowns: 0,
	dependencies: [] 
};

module.exports.onStart = async function({ api, event, args }) {
	var emoji = args.join(" ")
	if (!emoji) api.sendMessage({ body: "You have not entered Emoji 🐸" }, event.threadID, event.messageID)
	else api.changeThreadEmoji(emoji, event.threadID, () => api.sendMessage({ body: `🔨 The bot successfully changed Emoji to: ${emoji}` }, event.threadID, event.messageID));
};