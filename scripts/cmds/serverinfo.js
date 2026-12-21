"use strict";
// KnightBot server info: where it runs, uptime, host specs, structure

const fs = require("fs");
const path = require("path");
const { getSystemInfo, formatUptime } = require("../../knight/systemInfo");
const { buildStructure } = require("../../knight/structure");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DCIM_PATH = path.join(__dirname, "..", "..", "func", "dcim.jpeg");

function withDcim(body) {
	try {
		if (fs.existsSync(DCIM_PATH)) return { body, attachment: fs.createReadStream(DCIM_PATH) };
	} catch (_) {}
	return body;
}

module.exports = {
	config: {
		name: "serverinfo",
		aliases: ["hostinfo", "where"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "System",
		shortDescription: "Where the bot runs, uptime and host specs",
		longDescription: "Shows platform (Termux/Render/Railway/Replit/Linux), bot + process uptime, CPU/RAM, Node, database and dashboard port. serverinfo structure shows the V1 layer manifest.",
		guide: { en: "{pn}serverinfo\n{pn}serverinfo structure" }
	},

	onStart: async function ({ message, args }) {
		const sub = String((args && args[0]) || "").toLowerCase();
		if (sub === "structure" || sub === "struct") {
			const lines = buildStructure().map((l, i) => {
				const target = l.file || l.dir;
				const extra = l.files != null ? ` (${l.files} files)` : l.serverFiles != null ? ` (${l.serverFiles} server files)` : l.controllers != null ? ` (${l.controllers} controllers)` : "";
				return `${i + 1}. ${l.layer} — ${target}${extra}`;
			});
			return message.reply({ body: `🏗️ ᴋɴꫝɢʜᴛʙᴏᴛ V1 structure\n\n${lines.join("\n")}\n\n${OWNER_LINE}` });
		}

		const info = getSystemInfo();
		const lines = [
			`🌐 Running on: ${info.platformLabel} (${info.platform})`,
			`🖥️ OS: ${info.os} • ${info.osRelease}`,
			`🏠 Host: ${info.hostname} • PID ${info.pid}`,
			`⏱️ Bot uptime: ${info.botUptimeSec != null ? formatUptime(info.botUptimeSec) : "n/a"}`,
			`⏱️ Process uptime: ${formatUptime(info.uptimeSec)}`,
			`🧠 CPU: ${info.cpuCount}x ${info.cpuModel}`,
			`💾 RAM: ${info.memoryText}`,
			`🟢 Node: ${info.node}`,
			`🗄️ Database: ${info.database}`,
			`🌐 Dashboard port: ${info.dashboardPort || "n/a"}`,
			`💬 Support GC: https://m.me/j/jrTU6ndVrSI-4HL3/?send_source=gc%3Acopy_invite_link_t`,
			"",
			OWNER_LINE
		];
		return message.reply(withDcim(`🛰️ ᴋɴꫝɢʜᴛʙᴏᴛ V1 server info\n\n${lines.join("\n")}`));
	}
};
