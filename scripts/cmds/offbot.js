module.exports = {
	config: {
		name: "offbot",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		role: 2,
		countDown: 5,
		category: "system",
		shortDescription: "Shutdown the bot",
		longDescription: "Stylish bot shutdown command.",
		guide: "{pn}"
	},

	onStart: async function ({ api, event }) {
		const threadID = event.threadID;

		await api.sendMessage(
	 { body: `╭━━━〔 𝐁𝐎𝐓 𝐎𝐅𝐅 〕━━━╮
┃
┃  💤 𝐆𝐨𝐨𝐝𝐛𝐲𝐞,🏯🎀...
┃
┃  💫 𝐒𝐲𝐬𝐭𝐞𝐦 𝐒𝐡𝐮𝐭𝐭𝐢𝐧𝐠 𝐃𝐨𝐰𝐧
┃  👀 𝐀𝐮𝐭𝐡𝐨𝐫 : 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
┃
╰━━━━━━━━━━━━━━━━━━╯

⏳ 𝐁𝐨𝐭 𝐢𝐬 𝐠𝐨𝐢𝐧𝐠 𝐨𝐟𝐟𝐥𝐢𝐧𝐞... 🖤` },
			threadID
		);

		// Exit code 8 tells the supervisor to stop too, instead of restarting.
		setTimeout(() => {
			process.exit(8);
		}, 1500);
	}
};
