# ᴋɴꫝɢʜᴛʙᴏᴛ FB Chat API

Version 5.2.21 by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ.

## Structure

- index.js — login, session cookies, API build, listener start and stop
- utils.js — HTTP defaults, login check, message and attachment formatting
- src — one module per API action, 77 files

## Custom fixes over the Sakura base

- MQTT clean close and broker disconnect resume the same session for 30 seconds before asking for a fresh listener
- Transient network and DNS errors resume on the same client instead of tearing the listener down on the first error
- Facebook CONNACK refusal still goes through bot backoff, so the block is not hammered
- Sync lookup blocked by Facebook parks the listener instead of connecting with a stale sequence id
- stopListening really closes the socket and waits before a replacement starts
- c_user always wins over i_user when the logged in account is picked
- Expired or checkpointed sessions throw a clear error instead of exiting or continuing half logged in
- Upload metadata accepts both array and object shapes and never crashes attachment sends
- Photo attachment parsing tolerates missing dimensions and malformed attachments without losing the whole message
- Typing indicator never breaks a command while the MQTT socket is reconnecting
- IPv4 only DNS lookup for the edge chat socket

## Usage

The bot loads this folder directly. Root package versions are mirrored in package.json so this folder also works on its own.
