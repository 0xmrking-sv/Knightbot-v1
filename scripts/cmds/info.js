const { createCanvas, loadImage } = require("canvas");
const fs = require("fs");
const path = require("path");

const W = 900;
const H = 1280;
const OWNER_PHOTO = path.join(__dirname, "..", "..", "dashboard", "images", "owner.jpg");
const OWNER_PHOTO_ALT = path.join(__dirname, "..", "..", "dashboard", "images", "Snapchat-1655741964.jpg");

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.lineTo(x + w - r, y);
	ctx.arcTo(x + w, y, x + w, y + r, r);
	ctx.lineTo(x + w, y + h - r);
	ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
	ctx.lineTo(x + r, y + h);
	ctx.arcTo(x, y + h, x, y + h - r, r);
	ctx.lineTo(x, y + r);
	ctx.arcTo(x, y, x + r, y, r);
	ctx.closePath();
}

function coverDraw(ctx, img, x, y, w, h) {
	const scale = Math.max(w / img.width, h / img.height);
	const dw = img.width * scale;
	const dh = img.height * scale;
	ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function fitFont(ctx, text, maxWidth, startSize, weight) {
	let size = startSize;
	ctx.font = `${weight} ${size}px Arial`;
	while (ctx.measureText(text).width > maxWidth && size > 12) {
		size -= 2;
		ctx.font = `${weight} ${size}px Arial`;
	}
	return size;
}

async function loadOwnerPhoto() {
	for (const p of [OWNER_PHOTO, OWNER_PHOTO_ALT]) {
		try {
			if (fs.existsSync(p)) return await loadImage(p);
		} catch (_e) {}
	}
	return null;
}

function drawRow(ctx, label, value, x, y, maxValueWidth) {
	ctx.textAlign = "left";
	ctx.shadowBlur = 0;
	ctx.font = "bold 19px Arial";
	ctx.fillStyle = "#ffd166";
	ctx.fillText(label.toUpperCase(), x, y);
	ctx.font = "bold 27px Arial";
	ctx.fillStyle = "#ffffff";
	fitFont(ctx, value, maxValueWidth, 27, "bold");
	ctx.fillText(value, x, y + 34);
}

module.exports = {
	config: {
		name: "info",
		aliases: ["in4", "ownerinfo"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		shortDescription: "Owner info card",
		category: "information",
		guide: { en: "{p}info — Show owner info card" }
	},

	onStart: async function ({ message, api, event }) {
		try {
			if (api && typeof api.setMessageReaction === "function" && event && event.messageID)
				api.setMessageReaction("⚡", event.messageID, () => {}, true);
		} catch (_e) {}

		const canvas = createCanvas(W, H);
		const ctx = canvas.getContext("2d");

		const bgGradient = ctx.createLinearGradient(0, 0, 0, H);
		bgGradient.addColorStop(0, "#2b0057");
		bgGradient.addColorStop(0.55, "#4b006e");
		bgGradient.addColorStop(1, "#12001f");
		ctx.fillStyle = bgGradient;
		ctx.fillRect(0, 0, W, H);

		const photo = await loadOwnerPhoto();
		if (photo) coverDraw(ctx, photo, 0, 0, W, H);

		const topShade = ctx.createLinearGradient(0, 0, 0, H * 0.42);
		topShade.addColorStop(0, "rgba(8,0,18,0.72)");
		topShade.addColorStop(1, "rgba(8,0,18,0)");
		ctx.fillStyle = topShade;
		ctx.fillRect(0, 0, W, H * 0.42);

		const bottomShade = ctx.createLinearGradient(0, H * 0.34, 0, H);
		bottomShade.addColorStop(0, "rgba(8,0,18,0)");
		bottomShade.addColorStop(1, "rgba(8,0,18,0.94)");
		ctx.fillStyle = bottomShade;
		ctx.fillRect(0, H * 0.34, W, H * 0.66);

		const frame = ctx.createLinearGradient(0, 0, W, H);
		frame.addColorStop(0, "#ff5b8d");
		frame.addColorStop(0.5, "#ffd166");
		frame.addColorStop(1, "#7b2ff7");
		ctx.strokeStyle = frame;
		ctx.lineWidth = 3;
		roundRect(ctx, 22, 22, W - 44, H - 44, 34);
		ctx.stroke();

		const sparks = [[70, 90], [150, 210], [760, 120], [820, 300], [110, 520], [800, 640], [60, 900], [840, 980]];
		for (const [sx, sy] of sparks) {
			ctx.save();
			ctx.shadowColor = "#ffd166";
			ctx.shadowBlur = 12;
			ctx.fillStyle = "rgba(255,209,102,0.9)";
			ctx.beginPath();
			ctx.arc(sx, sy, 3, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}

		const chipText = "OWNER";
		ctx.font = "bold 22px Arial";
		const chipW = ctx.measureText(chipText).width + 52;
		const chipX = W / 2 - chipW / 2;
		ctx.fillStyle = "rgba(255,45,120,0.92)";
		roundRect(ctx, chipX, 58, chipW, 44, 22);
		ctx.fill();
		ctx.fillStyle = "#ffffff";
		ctx.textAlign = "center";
		ctx.fillText(chipText, W / 2, 88);

		ctx.shadowColor = "#ff2d78";
		ctx.shadowBlur = 26;
		ctx.fillStyle = "#ffffff";
		fitFont(ctx, "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ", W - 130, 56, "bold");
		ctx.fillText("0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ", W / 2, 172);
		ctx.shadowBlur = 0;
		ctx.font = "bold 26px Arial";
		ctx.fillStyle = "#ffd166";
		ctx.fillText("Admin / Owner · KNIGHTBOT V1", W / 2, 214);

		const panelX = 56;
		const panelY = 252;
		const panelW = W - 112;
		const panelH = 880;
		ctx.fillStyle = "rgba(10,4,24,0.62)";
		roundRect(ctx, panelX, panelY, panelW, panelH, 30);
		ctx.fill();
		ctx.strokeStyle = "rgba(255,255,255,0.22)";
		ctx.lineWidth = 2;
		ctx.stroke();

		const rowX = panelX + 44;
		const rowW = panelW - 88;
		let y = panelY + 58;
		const rows = [
			["Name", "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ"],
			["Role", "Admin / Owner"],
			["Bio", "Single — focused on building"],
			["Location", "Dinajpur, Bangladesh"],
			["Email", "masterjiraya890@gmail.com"],
			["Messenger", "m.me/0xmrking"],
			["Status", "Single"]
		];
		for (const [label, value] of rows) {
			drawRow(ctx, label, value, rowX, y, rowW);
			y += 72;
		}

		ctx.strokeStyle = "rgba(255,209,102,0.45)";
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(rowX, y - 18);
		ctx.lineTo(rowX + rowW, y - 18);
		ctx.stroke();
		y += 22;

		ctx.textAlign = "left";
		ctx.font = "bold 24px Arial";
		ctx.fillStyle = "#ff8fab";
		ctx.fillText("MLBB INFO", rowX, y);
		y += 52;

		const mlbbRows = [
			["IGN", "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ"],
			["ID", "2251640751 (19633)"],
			["Matches", "Played for fun"],
			["Likes", "Day by day up and uping"],
			["Heroes", "No need for others — a legend"]
		];
		for (const [label, value] of mlbbRows) {
			drawRow(ctx, label, value, rowX, y, rowW);
			y += 66;
		}

		ctx.textAlign = "center";
		ctx.font = "20px Arial";
		ctx.fillStyle = "rgba(255,255,255,0.82)";
		ctx.fillText("Messenger group: m.me GC link in owner command", W / 2, panelY + panelH - 30);
		ctx.font = "bold 21px Arial";
		ctx.fillStyle = "#ffd166";
		ctx.fillText(`© ${new Date().getFullYear()} KNIGHTBOT V1 · 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ`, W / 2, H - 46);

		const buffer = canvas.toBuffer("image/png");
		const dir = path.join(__dirname, "cache");
		fs.mkdirSync(dir, { recursive: true });
		const filePath = path.join(dir, "info-owner.png");
		fs.writeFileSync(filePath, buffer);
		return message.reply({ attachment: fs.createReadStream(filePath) });
	}
};
