const axios = require("axios");
module.exports = {
config: {
name: "fork",
version: "1.0.0",
author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
countDown: 5,
role: 0,
shortDescription: "Get ᴋɴꫝɢʜᴛʙᴏᴛ V1 Repository Link",
longDescription: "Sends the official GitHub repository and git clone instructions for ᴋɴꫝɢʜᴛʙᴏᴛ V1 with an image",
category: "system",
guide: {
en: "{p}fork"
}
},
onStart: async function ({ message, event }) {
const imageUrl = "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS4Bajq7KeozS19EhsrKZXtn9MxZoTSyE0TxcaByeRNew&s=10";
const textMessage =
`ᴋɴꫝɢʜᴛʙᴏᴛ V1
ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
Source: https://github.com/0xmrking-sv/Knightbot-v1`;
try {
const imageStream = (await axios.get(imageUrl, { responseType: "stream" })).data;
return message.reply({
body: textMessage,
attachment: imageStream
});
} catch (error) {
return message.reply(textMessage);
}
}
};
