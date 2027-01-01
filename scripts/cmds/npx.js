module.exports = {
  config: {
    name: "npx",
    aliases: ["noprefix"],
    version: "1.1.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    countDown: 2,
    role: 1,
    shortDescription: "Manage prefixless command system in V1",
    category: "system",
    guide: "{pn} all [global|gc] | {pn} <cmd_name> [global|gc] | {pn} role <0-4> [global|gc] | {pn} off [global|gc]"
  },

  onStart: async function ({ message, args, event, threadsData, prefix, globalData, role }) {
    const threadID = String(event.threadID);

    const normalize = (raw) => ({
      all: raw && raw.all === true,
      commands: raw && Array.isArray(raw.commands) ? [...new Set(raw.commands.map(String))] : [],
      roles: raw && Array.isArray(raw.roles)
        ? [...new Set(raw.roles.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 4))]
        : []
    });

    // This-GC config (old behaviour, kept for per-group policies)
    const readThreadConfig = async () => normalize(await threadsData.get(threadID, "data.npxConfig"));
    const saveThreadConfig = cfg => threadsData.set(threadID, cfg, "data.npxConfig");

    // Global config (all GCs) - stored in globalData under key "npxConfig"
    const readGlobalConfig = async () => {
      if (!globalData || typeof globalData.get !== "function") return normalize(null);
      return normalize(await globalData.get("npxConfig", "data", { all: false, commands: [], roles: [] }));
    };
    const saveGlobalConfig = async (cfg) => {
      if (!globalData || typeof globalData.set !== "function")
        throw new Error("globalData is not available");
      await globalData.set("npxConfig", cfg, "data");
    };

    const fmt = (cfg) => ({
      all: cfg.all ? "🟢 Enabled" : "🔴 Disabled",
      commands: cfg.commands.length > 0 ? cfg.commands.join(", ") : "None",
      roles: cfg.roles.length > 0 ? cfg.roles.join(", ") : "None"
    });

    const threadConfig = await readThreadConfig();
    const globalCfg = await readGlobalConfig();

    if (!args.length) {
      const g = fmt(globalCfg);
      const t = fmt(threadConfig);
      return message.reply(
        { body: `𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 NPX Sᴇᴛᴛɪɴɢs ── ✧🌸𓍢ִ໋🌷͙֒

🌍 Gʟᴏʙᴀʟ (Aʟʟ GCs):
ᥫ᭡ Aʟʟ Cᴏᴍᴍᴀɴᴅs : ${g.all}
ᥫ᭡ Pʀᴇғɪxʟᴇss Cᴍᴅs : ${g.commands}
ᥫ᭡ Aʟʟᴏᴡᴇᴅ Rᴏʟᴇs : ${g.roles}

🏠 Tʜɪs GC Oɴʟʏ:
ᥫ᭡ Aʟʟ Cᴏᴍᴍᴀɴᴅs : ${t.all}
ᥫ᭡ Pʀᴇғɪxʟᴇss Cᴍᴅs : ${t.commands}
ᥫ᭡ Aʟʟᴏᴡᴇᴅ Rᴏʟᴇs : ${t.roles}

𓍢ִ໋🌷 Sʏɴᴛᴀx U sᴀɢᴇ:
ᥫ᭡ ${prefix}npx role <0-4> ── Rᴏʟᴇ ᴀᴄᴄᴇss (Gʟᴏʙᴀʟ, ᴀʟʟ GCs)
ᥫ᭡ ${prefix}npx role <0-4> gc ── Rᴏʟᴇ ᴀᴄᴄᴇss (Tʜɪs GC ᴏɴʟʏ)
ᥫ᭡ ${prefix}npx all ── Tᴏɢɢʟᴇ ᴀʟʟ ᴄᴏᴍᴍᴀɴᴅs (Tʜɪs GC)
ᥫ᭡ ${prefix}npx all global ── Tᴏɢɢʟᴇ ᴀʟʟ ᴄᴏᴍᴍᴀɴᴅs (Aʟʟ GCs)
ᥫ᭡ ${prefix}npx <cmd> ── Tᴏɢɢʟᴇ sᴘᴇᴄɪғɪᴄ ᴄᴏᴍᴍᴀɴᴅ (Tʜɪs GC)
ᥫ᭡ ${prefix}npx <cmd> global ── Tᴏɢɢʟᴇ sᴘᴇᴄɪғɪᴄ ᴄᴏᴍᴍᴀɴᴅ (Aʟʟ GCs)
ᥫ᭡ ${prefix}npx off ── Rᴇsᴇᴛ Tʜɪs GC NPX sᴇᴛᴛɪɴɢs
ᥫ᭡ ${prefix}npx off global ── Rᴇsᴇᴛ Gʟᴏʙᴀʟ NPX sᴇᴛᴛɪɴɢs` }
      );
    }

    // Scope: explicit trailing "global" / "gc" wins. Default: role -> global
    // (set once, works in every GC), everything else -> this GC only.
    const argv = [...args];
    let scope = null;
    const lastArg = String(argv[argv.length - 1] || "").toLowerCase();
    if (argv.length >= 2 && (lastArg === "global" || lastArg === "gc")) {
      scope = lastArg;
      argv.pop();
    }
    const action = String(argv[0] || "").toLowerCase();
    if (!scope) scope = action === "role" ? "global" : "gc";

    if (scope === "global" && !(Number(role) >= 3)) {
      return message.reply({ body: "❌ Global NPX settings can only be changed by Bot Admin / Developer!" });
    }

    const isGlobal = scope === "global";
    const scopeLabel = isGlobal ? "🌍 Global (all GCs)" : "🏠 This GC";
    let npxConfig = isGlobal ? globalCfg : threadConfig;
    const saveConfig = cfg => (isGlobal ? saveGlobalConfig(cfg) : saveThreadConfig(cfg));

    if (action === "all") {
      npxConfig.all = !npxConfig.all;
      await saveConfig(npxConfig);
      return message.reply(
        { body: `𓍢ִ໋🌸✧ NPX All-Commands Mode is now ${npxConfig.all ? "🟢 ENABLED" : "🔴 DISABLED"}! (${scopeLabel})` }
      );
    }

    if (action === "off" || action === "reset") {
      await saveConfig({ all: false, commands: [], roles: [] });
      return message.reply({ body: `𓍢ִ໋🌸✧ All NPX prefixless settings have been reset! (${scopeLabel})` });
    }

    if (action === "role") {
      const targetRole = Number(argv[1]);
      if (!Number.isInteger(targetRole) || targetRole < 0 || targetRole > 4) {
        return message.reply({ body: "⚠️ Invalid role! Allowed values: 0 (All), 1 (Admin), 2 (VIP), 3 (Bot Admin), 4 (Dev)" });
      }

      if (npxConfig.roles.includes(targetRole)) {
        npxConfig.roles = npxConfig.roles.filter(r => r !== targetRole);
        await saveConfig(npxConfig);
        return message.reply({ body: `𓍢ִ໋🌸✧ Role level [ ${targetRole} ] removed from NPX mode. (${scopeLabel})` });
      }

      npxConfig.roles.push(targetRole);
      await saveConfig(npxConfig);
      return message.reply({ body: `𓍢ִ໋🌸✧ Role level [ ${targetRole} ] granted prefixless access! (${scopeLabel})` });
    }

    const targetCmd = action;
    const registry = global.KnightBot && global.KnightBot.commands;
    const aliasRegistry = global.KnightBot && global.KnightBot.aliases;

    if (!registry || typeof registry.get !== "function") {
      return message.reply({ body: "❌ Command registry is not ready yet. Try again in a moment." });
    }

    const aliasName = aliasRegistry && typeof aliasRegistry.get === "function"
      ? aliasRegistry.get(targetCmd)
      : undefined;
    const commandExists = registry.get(targetCmd) || (aliasName ? registry.get(aliasName) : undefined);

    if (!commandExists || !commandExists.config) {
      return message.reply({ body: `❌ Command or alias "${targetCmd}" does not exist in bot registry!` });
    }

    const realCmdName = String(commandExists.config.name || targetCmd);

    if (npxConfig.commands.includes(realCmdName)) {
      npxConfig.commands = npxConfig.commands.filter(c => c !== realCmdName);
      await saveConfig(npxConfig);
      return message.reply({ body: `𓍢ִ໋🌸✧ Prefixless mode disabled for command: "${realCmdName}" (${scopeLabel})` });
    }

    npxConfig.commands.push(realCmdName);
    await saveConfig(npxConfig);
    return message.reply({ body: `𓍢ִ໋🌸✧ Prefixless mode enabled for command: "${realCmdName}" (${scopeLabel})` });
  }
};
