const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const compact = n => (global.utils && typeof global.utils.formatCompact === "function")
  ? global.utils.formatCompact(n)
  : String(Math.round(Number(n) || 0));
const parseBet = v => (global.utils && typeof global.utils.parseMoney === "function")
  ? global.utils.parseMoney(v)
  : parseInt(v, 10);

const WIN_CAP = 5000000;

module.exports = {
  config: {
    name: "crash",
    version: "1.1.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    countDown: 10,
    role: 0,
    shortDescription: "Crash Game",
    longDescription: "Bet coins and test your luck.",
    category: "game",
    guide: {
      en: "{pn} <bet> [cashout 1.1-10] — e.g. {pn} 1000 2.5"
    }
  },

  onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "crash", title: "CRASH", owner: OWNER_LINE })) return;
    const bet = parseBet(args[0]);
    const target = args[1] === undefined ? 2 : Number(args[1]);

    if (isNaN(bet) || bet < 100 || bet > 1000000)
      return message.reply({ body: "❌ Bet must be 100 to 1,000,000 coins." });
    if (!Number.isFinite(target) || target < 1.1 || target > 10)
      return message.reply({ body: "❌ Cashout multiplier must be 1.1x to 10x." });

    const userData = await usersData.get(event.senderID);

    if (!userData || (userData.money || 0) < bet)
      return message.reply({ body: "❌ You don't have enough coins." });

    const roll = Math.random();
    const crashPoint = roll < 0.01 ? 1 : Math.min(100, Math.floor((0.99 / (1 - roll)) * 100) / 100);
    const cashOut = Math.round(target * 100) / 100;

    let money = userData.money || 0;

    if (cashOut <= crashPoint) {
      const reward = Math.min(WIN_CAP, Math.floor(bet * cashOut));
      const profit = reward - bet;
      money += profit;
      await require("../../knight/gameStats").record(usersData, event.senderID, "crash", { bet, payout: reward });

      await usersData.set(event.senderID, {
        ...userData,
        money
      });

      return message.reply(
{ body: `🚀 CRASH GAME

💸 Bet: ${compact(bet)} coins
📈 Cash Out: ${cashOut}x
💥 Crash: ${crashPoint}x

🎉 You won ${compact(reward)} coins!
💰 Profit: ${compact(profit)} coins` }
      );
    } else {
      money -= bet;
      await require("../../knight/gameStats").record(usersData, event.senderID, "crash", { bet, payout: 0 });

      await usersData.set(event.senderID, {
        ...userData,
        money
      });

      return message.reply(
{ body: `🚀 CRASH GAME

💸 Bet: ${compact(bet)} coins
📈 Cash Out: ${cashOut}x
💥 Crash: ${crashPoint}x

💀 You lost ${compact(bet)} coins!` }
      );
    }
  }
};
