"use strict";
// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================
//
// ᴋɴꫝɢʜᴛʙᴏᴛ MQTT listener - fresh socket core (2026-12-26).
//
// Design rules, learned the hard way from months of refused/idle sockets:
//   1. ONE socket per login session, ever. A replacement is only created
//      after the previous socket has fully closed (serialized lifecycle),
//      so Facebook never sees two competing sync sockets for one account.
//   2. Fresh sid/GUID and a rotated edge host per recreation (2nd-bot /
//      previous long-running behaviour, proven over weeks): a socket Facebook just kicked
//      must not be re-presented with the same sid - that sid stays refused
//      ("Server unavailable") while a fresh sid on the next edge host is
//      accepted as a new session slot.
//   3. mqtt.js AUTO-RESUME for clean closes (reconnectPeriod 1000): same
//      client/device/sid + kept sync token -> get_diffs resume, no GraphQL
//      knock. A 30s grace (scheduleCloseGrace) reports to the bot only if
//      the socket never comes back. CONNACK refusals end the client via
//      the error handler at once, so resume can never hammer a refusal;
//      manual recreations clear the sync token -> create_queue. No
//      getSeqID knock on recreations (lastSeqId reused).
//   4. The FCA never recreates a socket by itself after a refusal. A
//      CONNACK refusal is reported once (stop_listen) and the bot's own
//      backoff owns when to try again; a 5-minute floor in this module
//      also blocks any too-eager recreation.
//   5. Delta batches are queued and drained 50 per event-loop turn, so a
//      500-delta catch-up batch (7-8 busy groups) cannot starve keepalive
//      pings or freeze the process.
//
// Public contract (unchanged): module.exports(defaultFuncs, api, ctx)
// returns the listen function; ctx.mqttClient / ctx.stopListenMqtt / ctx.lastSeqId
// / ctx.syncToken / ctx.tmsWait are shared with the rest of the FCA and bot.
const utils = require("../utils");
const mqtt = require("mqtt");
const websocket = require("websocket-stream");
const HttpsProxyAgent = require("https-proxy-agent");
const dns = require("dns");
const EventEmitter = require("events");

// Edge hosts: ONE pinned host per account (persisted), escaping to the
// next edge only after 3 consecutive CONNACK refusals (see
// knightMqttRefused below) - a refused slot is escaped without minting
// a new device identity on every drop.
const MQTT_HOSTS = ["edge-chat.facebook.com", "edge-mqtt.facebook.com", "edge-mqtt-fallback.facebook.com"];

// One stable DEVICE identity per account, persisted across recreations
// and restarts (like a real browser tab reusing its device): same GUID
// and same edge host every connect. Only the per-connection sid stays
// fresh, which is protocol-normal. Stored in database/data/
// mqtt-session.json next to the other runtime session files.
const fs = require("fs");
const path = require("path");
const MQTT_SESSION_FILE = path.join(__dirname, "..", "..", "database", "data", "mqtt-session.json");
let __knightMqttSession = null;
function knightMqttPersist(session) {
  try {
    fs.mkdirSync(path.dirname(MQTT_SESSION_FILE), { recursive: true });
    fs.writeFileSync(MQTT_SESSION_FILE, JSON.stringify(session, null, 2));
  } catch (_e) { /* persistence is best effort */ }
}
function knightMqttSession() {
  if (__knightMqttSession) return __knightMqttSession;
  const picked = { guid: utils.getGUID(), host: MQTT_HOSTS[0] };
  try {
    const raw = JSON.parse(fs.readFileSync(MQTT_SESSION_FILE, "utf8"));
    if (raw && typeof raw.guid === "string" && raw.guid) picked.guid = raw.guid;
    if (raw && MQTT_HOSTS.includes(raw.host)) picked.host = raw.host;
  } catch (_e) { /* first run: fall through with fresh picks */ }
  // Ephemeral hosts (Render/Railway redeploys wipe the data dir): pin the
  // device identity from the environment so a redeploy still presents
  // the SAME device (documented since v1.1.0, implemented here).
  if (process.env.KNIGHTBOT_MQTT_GUID) picked.guid = String(process.env.KNIGHTBOT_MQTT_GUID);
  __knightMqttSession = picked;
  knightMqttPersist(picked);
  return __knightMqttSession;
}
// Pinned-edge escape hatch: after 3 consecutive CONNACK refusals on the
// pinned edge, advance to the next edge host and persist it. A successful
// connect resets the streak. Device GUID never changes here.
let __knightMqttRefusalStreak = 0;
let __knightMqttEdgeOverride = null; // set only after refusal-streak escape
function knightMqttRefused() {
  __knightMqttRefusalStreak++;
  if (__knightMqttRefusalStreak < 3) return;
  __knightMqttRefusalStreak = 0;
  const session = knightMqttSession();
  const next = MQTT_HOSTS[(MQTT_HOSTS.indexOf(session.host) + 1) % MQTT_HOSTS.length];
  if (next !== session.host) { session.host = next; __knightMqttEdgeOverride = next; knightMqttPersist(session); }
}
function knightMqttConnected() { __knightMqttRefusalStreak = 0; }

// Some hosts (Render included) have no usable IPv6 route. Facebook's DNS
// returns AAAA first there, so the socket dies with ENETUNREACH before it
// ever tries IPv4. Force IPv4 in the lookup.
function ipv4OnlyLookup(hostname, opts, callback) {
  if (typeof opts === "function") {
    callback = opts;
    opts = {};
  }
  dns.lookup(hostname, Object.assign({}, opts, { family: 4, all: false }), callback);
}

var identity = () => {};
var form = {};
var getSeqID = () => {};
var topics = [
  "/legacy_web",
  "/webrtc",
  "/rtc_multi",
  "/onevc",
  "/br_sr",
  "/sr_res",
  "/t_ms",
  "/thread_typing",
  "/orca_typing_notifications",
  "/notify_disconnect",
  "/orca_presence",
  "/inbox",
  "/mercury",
  "/messaging_events",
  "/orca_message_notifications",
  "/pp",
  "/webrtc_response",
];

// Serialized creation: concurrent listenMqtt() calls queue up instead of
// racing, and a recent CONNACK refusal imposes a 5-minute floor before the
// next socket is even attempted.
function listenMqtt(defaultFuncs, api, ctx, globalCallback) {
  const previous = ctx.__knightbotMqttChain || Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    const refusedUntil = Number(ctx.__knightbotRefusedUntil || 0);
    const waitMs = refusedUntil - Date.now();
    if (waitMs > 0)
      await new Promise(resolve => setTimeout(resolve, Math.min(waitMs, 5 * 60 * 1000)));
    return startMqttClient(defaultFuncs, api, ctx, globalCallback);
  });
  ctx.__knightbotMqttChain = next;
  return next;
}

async function startMqttClient(defaultFuncs, api, ctx, globalCallback) {
  const chatOn = ctx.globalOptions.online;
  const foreground = false;

  // The previous socket must be FULLY closed before its replacement
  // connects: overlapping sync sockets are what Facebook refuses.
  if (ctx.mqttClient) {
    const previous = ctx.mqttClient;
    ctx.mqttClient = null;
    try { previous.__knightbotAbandoned = true; } catch (_e) { /* frozen object */ }
    await new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 3000);
      if (typeof timer.unref === "function") timer.unref();
      try {
        if (typeof previous.once === "function") previous.once("close", finish);
        if (typeof previous.end === "function") previous.end(true, finish);
        else finish();
      } catch (_e) { finish(); }
    });
  }

  // Fresh sid per connection (protocol-normal), but ONE persisted
  // device GUID + pinned edge host across all recreations/restarts:
  // a new device GUID + new edge per drop reads as a new device every
  // time, which is a classic checkpoint trigger on a young account.
  const envSid = Number(process.env.KNIGHTBOT_MQTT_SID);
  const sessionID = Number.isFinite(envSid) && envSid > 0 ? Math.floor(envSid) : Math.floor(Math.random() * Number.MAX_SAFE_INTEGER) + 1;
  const persistedSession = knightMqttSession();
  const GUID = persistedSession.guid;
  const edgeHost = persistedSession.host;
  const username = {
    u: ctx.userID,
    s: sessionID,
    chat_on: chatOn,
    fg: foreground,
    d: GUID,
    ct: "websocket",
    aid: "219994525426954",
    aids: null,
    mqtt_sid: "",
    cp: 3,
    ecp: 10,
    st: [],
    pm: [],
    dc: "",
    no_auto_fg: true,
    gas: null,
    pack: [],
    a: ctx.globalOptions.userAgent,
    p: null,
    php_override: ""
  };

  // Preserve the FB-issued endpoint host+region exactly; only the sid is
  // set. The pinned/escaped edge host applies only when login issued no
  // endpoint, or after a refusal-streak escape set the override.
  const endpoint = new URL(ctx.mqttEndpoint || `wss://${edgeHost}/chat`);
  if (__knightMqttEdgeOverride) endpoint.hostname = __knightMqttEdgeOverride;
  endpoint.searchParams.set("sid", String(sessionID));
  const host = endpoint.toString();

  const options = {
    clientId: "mqttwsclient",
    protocolId: "MQIsdp",
    protocolVersion: 3,
    username: JSON.stringify(username),
    clean: true,
    wsOptions: {
      headers: {
        Cookie: ctx.jar.getCookies("https://www.facebook.com").join("; "),
        Origin: "https://www.facebook.com",
        Referer: "https://www.facebook.com/",
        "User-Agent": username.a,
        Host: new URL(host).hostname,
      },
      origin: "https://www.facebook.com",
      protocolVersion: 13,
      binaryType: "arraybuffer",
      family: 4,
      lookup: ipv4OnlyLookup,
    },
    keepalive: 10,
    reschedulePings: true,
    connectTimeout: 10 * 1000,
    // Auto-resume the SAME client after clean closes (idle closes happen
    // every few minutes and need no GraphQL knock). Refusals end this
    // client via the error handler -> stopListening/end, which mqtt.js
    // treats as terminal, so the 1s period never hammers a refusal.
    reconnectPeriod: 1000,
  };
  if (typeof ctx.globalOptions.proxy != "undefined") {
    var agent = new HttpsProxyAgent(ctx.globalOptions.proxy);
    options.wsOptions.agent = agent;
  }

  ctx.mqttClient = new mqtt.Client(_ => websocket(host, options.wsOptions), options);
  const mqttClient = ctx.mqttClient;

  // ---- per-socket state -------------------------------------------------
  let readyEmitted = false;
  let rTimeout = null;
  let reconnecting = false;     // controlled stop in progress (our own end())
  let failureReported = false;  // stop_listen already sent to the bot
  let connectCount = 0;
  let transportTimer = null; // close-grace timer (auto-resume watch)
  let tmsTimer = null;       // first-connect zombie watch
  let tmsSeen = false;       // /t_ms queue answer seen on this socket

  // ---- delta queue: sliced draining keeps the event loop alive ----------
  const DELTA_SLICE = 50;
  const deltaQueue = [];
  let deltaDrainScheduled = false;
  let lastQueueWarnAt = 0;

  function drainDeltaQueue() {
    deltaDrainScheduled = false;
    const slice = deltaQueue.splice(0, DELTA_SLICE);
    for (const delta of slice) {
      try {
        parseDelta(defaultFuncs, api, ctx, globalCallback, { "delta": delta });
      } catch (e) {
        utils.error("listenMqtt parseDelta", e);
      }
      ctx.__knightbotDeltaProcessed = Number(ctx.__knightbotDeltaProcessed || 0) + 1;
    }
    if (deltaQueue.length) {
      if (deltaQueue.length > 1000 && Date.now() - lastQueueWarnAt > 60000) {
        lastQueueWarnAt = Date.now();
        utils.warn("listenMqtt delta queue backlog: " + deltaQueue.length + " deltas waiting to be processed.");
      }
      deltaDrainScheduled = true;
      setImmediate(drainDeltaQueue);
    }
  }

  function enqueueDeltas(deltas) {
    if (!deltas) return;
    for (const key in deltas) deltaQueue.push(deltas[key]);
    if (deltaQueue.length && !deltaDrainScheduled) {
      deltaDrainScheduled = true;
      setImmediate(drainDeltaQueue);
    }
  }

  function emitReady() {
    if (readyEmitted) return;
    readyEmitted = true;
    if (!ctx.globalOptions.emitReady) return;
    try {
      globalCallback(null, { type: "ready", error: null });
    } catch (err) {
      utils.error("listenMqtt ready", err);
    }
  }

  // Report a terminal failure to the bot exactly once. The bot's backoff
  // decides when (and whether) a replacement listener is created - this
  // module never recreates a refused socket on its own.
  function reportFailure(message) {
    if (failureReported || reconnecting) return;
    failureReported = true;
    ctx.__knightbotMqttFailures = Number(ctx.__knightbotMqttFailures || 0) + 1;
    try {
      if (typeof globalCallback === "function")
        globalCallback({ type: "stop_listen", error: message }, null);
    } catch (e) { utils.error("listenMqtt callback", e); }
  }

  // Clean close/disconnect grace: give mqtt.js auto-resume 30s (about
  // three connect attempts at the 10s connectTimeout) to bring the SAME
  // client back. Only a socket that never resumes is reported to the bot
  // for a fresh listener. Refusals never enter here (error path ends the
  // client immediately), so this cannot become a hammer loop.
  function scheduleCloseGrace(message) {
    if (mqttClient && mqttClient.__knightbotAbandoned) return;
    if (transportTimer) clearTimeout(transportTimer);
    transportTimer = setTimeout(() => {
      transportTimer = null;
      if (reconnecting || failureReported) return;
      if (mqttClient && mqttClient.__knightbotAbandoned) return;
      utils.warn("MQTT socket did not resume within 30s; requesting a fresh listener.");
      reportFailure(message);
      try { stopListening(true); } catch (e) { utils.error("listenMqtt stopListening", e); }
    }, 30000);
    if (typeof transportTimer.unref === "function") transportTimer.unref();
  }

  function isRefusal(err) {
    return /server unavailable|connection refused/i.test(String((err && (err.message || err.code)) || err || ""));
  }

  // Controlled close. The callback fires when the socket is really closed
  // (5s guard), so a caller awaiting it never overlaps the replacement.
  function stopListening(force = false, done) {
    if (transportTimer) { clearTimeout(transportTimer); transportTimer = null; }
    if (tmsTimer) { clearTimeout(tmsTimer); tmsTimer = null; }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (typeof done === "function") {
        try { done(); }
        catch (e) { utils.error("listenMqtt stopListening callback", e); }
      }
    };
    if (rTimeout) {
      clearTimeout(rTimeout);
      rTimeout = null;
    }
    if (reconnecting) return finish();
    reconnecting = true;
    const client = mqttClient;
    if (!client) return finish();
    const guard = setTimeout(finish, 5000);
    if (typeof guard.unref === "function") guard.unref();
    try {
      client.unsubscribe("/webrtc");
      client.unsubscribe("/rtc_multi");
      client.unsubscribe("/onevc");
      client.publish("/browser_close", "{}");
      client.end(force, function () {
        if (ctx.mqttClient === client) ctx.mqttClient = null;
        clearTimeout(guard);
        finish();
      });
    }
    catch (e) {
      clearTimeout(guard);
      finish();
    }
  }
  ctx.stopListenMqtt = stopListening;

  mqttClient.on("error", function (err) {
    if (mqttClient && mqttClient.__knightbotAbandoned) return;
    if (reconnecting) return;

    // One path for every socket error (2nd-bot behaviour): close really,
    // report once, let the bot's backoff recreate. No same-client resume
    // attempts in between - they only added refused knocks while Facebook
    // was already refusing this session.
    utils.warn("MQTT socket error: " + (err && (err.message || err.code) || err));
    if (isRefusal(err)) {
      ctx.__knightbotRefusedUntil = Date.now() + 5 * 60 * 1000;
      knightMqttRefused();
    }
    failureReported = true;
    ctx.__knightbotMqttFailures = Number(ctx.__knightbotMqttFailures || 0) + 1;
    const errorText = String((err && (err.message || err.code)) || "Connection refused: Server unavailable");
    try {
      stopListening(true, () => {
        try { globalCallback({ type: "stop_listen", error: errorText }, null); }
        catch (e) { utils.error("listenMqtt callback", e); }
      });
    } catch (e) {
      utils.error("listenMqtt stopListening", e);
      try { globalCallback({ type: "stop_listen", error: errorText }, null); } catch (_) {}
    }
  });

  mqttClient.on("connect", () => {
    knightMqttConnected();
    if (transportTimer) { clearTimeout(transportTimer); transportTimer = null; }
    connectCount++;
    mqttClient.subscribe(topics);

    let topic;
    const queue = {
      sync_api_version: 10,
      max_deltas_able_to_process: 1000,
      delta_batch_size: 500,
      encoding: "JSON",
      entity_fbid: ctx.userID,
    };
    if (ctx.syncToken) {
      topic = "/messenger_sync_get_diffs";
      queue.last_seq_id = ctx.lastSeqId;
      queue.sync_token = ctx.syncToken;
    } else {
      topic = "/messenger_sync_create_queue";
      queue.initial_titan_sequence_id = ctx.lastSeqId;
      queue.device_params = null;
    }
    mqttClient.publish(topic, JSON.stringify(queue), { qos: 1, retain: false });
    // Only announce foreground/availability when actually online: with
    // online:false (invisible listener) these publishes contradict the
    // handshake (chat_on:false, fg:false) on every single connect.
    if (chatOn) {
      mqttClient.publish("/foreground_state", JSON.stringify({ foreground: chatOn }), { qos: 1 });
      mqttClient.publish("/set_client_settings", JSON.stringify({ make_user_available_when_in_foreground: true }), { qos: 1 });
    }

    // READY still fires on TCP connect (a slow queue answer on a busy
    // account must not kill a healthy first connect), BUT a first-connect
    // zombie watch now runs underneath: if Facebook accepts the socket
    // yet never answers the queue publish with /t_ms within 12s, report
    // failure so the bot recreates the listener instead of staying deaf.
    // Resumed sockets (connectCount > 1) get no timer - FB may not answer
    // a fresh /t_ms when nothing changed.
    tmsSeen = false;
    if (tmsTimer) clearTimeout(tmsTimer);
    if (connectCount === 1) {
      tmsTimer = setTimeout(() => {
        tmsTimer = null;
        if (tmsSeen || reconnecting || failureReported) return;
        utils.warn("MQTT sync timeout: no /t_ms queue answer within 12s; requesting a fresh listener.");
        reportFailure("MQTT sync timeout");
        try { stopListening(true); } catch (e) { utils.error("listenMqtt stopListening", e); }
      }, 12000);
      if (typeof tmsTimer.unref === "function") tmsTimer.unref();
    }
    emitReady();

    rTimeout = null;
    ctx.tmsWait = () => {
      tmsSeen = true;
      if (tmsTimer) { clearTimeout(tmsTimer); tmsTimer = null; }
      if (rTimeout) {
        clearTimeout(rTimeout);
        rTimeout = null;
      }
      emitReady();
      delete ctx.tmsWait;
    };
  });

  mqttClient.on("message", (topic, message, _packet) => {
    let jsonMessage;
    try {
      jsonMessage = JSON.parse(message);
    } catch (ex) {
      return utils.error("listenMqtt", ex);
    }

    if (topic === "/t_ms") {
      ctx.__knightbotMqttFailures = 0;
      if (ctx.tmsWait && typeof ctx.tmsWait == "function") ctx.tmsWait();
      if (jsonMessage.firstDeltaSeqId && jsonMessage.syncToken) {
        ctx.lastSeqId = jsonMessage.firstDeltaSeqId;
        ctx.syncToken = jsonMessage.syncToken;
      }
      if (jsonMessage.lastIssuedSeqId) ctx.lastSeqId = parseInt(jsonMessage.lastIssuedSeqId);
      enqueueDeltas(jsonMessage.deltas);
    } else if (topic === "/thread_typing" || topic === "/orca_typing_notifications") {
      globalCallback(null, {
        type: "typ",
        isTyping: !!jsonMessage.state,
        from: jsonMessage.sender_fbid != null ? jsonMessage.sender_fbid.toString() : "",
        threadID: utils.formatID(String(jsonMessage.thread != null ? jsonMessage.thread : (jsonMessage.sender_fbid != null ? jsonMessage.sender_fbid : "")))
      });
    } else if (topic === "/orca_presence") {
      if (!ctx.globalOptions.updatePresence) {
        for (const key in jsonMessage.list) {
          const data = jsonMessage.list[key];
          globalCallback(null, {
            type: "presence",
            userID: data["u"] != null ? data["u"].toString() : "",
            timestamp: data["l"] * 1000,
            statuses: data["p"]
          });
        }
      }
    }
  });

  // Clean server-side close (Facebook closes idle sync sockets every few
  // minutes): mqtt.js auto-resumes THIS client (same device/sid, kept
  // sync token -> get_diffs, no GraphQL knock). Only if it never comes
  // back within the grace window do we report to the bot.
  mqttClient.on("close", () => {
    if (reconnecting || failureReported) return;
    if (mqttClient && mqttClient.__knightbotAbandoned) return;
    utils.warn("MQTT socket closed without an error; resuming the same session.");
    scheduleCloseGrace("Connection closed unexpectedly");
  });

  mqttClient.on("disconnect", () => {
    if (reconnecting || failureReported) return;
    if (mqttClient && mqttClient.__knightbotAbandoned) return;
    utils.warn("MQTT broker sent DISCONNECT; resuming the same session.");
    scheduleCloseGrace("Connection closed unexpectedly");
  });

  return mqttClient;
}

function parseDelta(defaultFuncs, api, ctx, globalCallback, v) {
  if (v.delta.class == "NewMessage") {
    //Not tested for pages
    if (ctx.globalOptions.pageID && ctx.globalOptions.pageID != v.queue) return;
    (function resolveAttachmentUrl() {
      // by ᴋɴꫝɢʜᴛʙᴏᴛ: a message with NO attachments must terminate here too —
      // the old base case required v.delta.attachments to be truthy, so a
      // plain text delta recursed forever (RangeError: Maximum call stack
      // size exceeded) and the message was dropped.
      const finish = () => {
        var fmtMsg;
        try {
          fmtMsg = utils.formatDeltaMessage(v);
        } catch (err) {
          return globalCallback({
            error: "Problem parsing message object. Please open an issue at https://github.com/Schmavery/facebook-chat-api/issues.",
            detail: err,
            res: v,
            type: "parse_error"
          });
        }
        if (!fmtMsg) return;
        if (ctx.globalOptions.autoMarkDelivery) markDelivery(ctx, api, fmtMsg.threadID, fmtMsg.messageID);

        return !ctx.globalOptions.selfListen && fmtMsg.senderID === ctx.userID ? undefined : (function() { globalCallback(null, fmtMsg); })();
      };

      const attachments = v.delta.attachments;
      if (!attachments || attachments.length === 0) return finish();

      // All photo URLs of one message resolve in PARALLEL, each capped by a
      // timeout. The old code resolved them one by one with no cap, so one
      // slow/hung photo request delayed (or lost) the whole message - and on
      // a busy socket with 7-8 GCs those requests stack up. A photo that
      // fails or times out keeps the message: it is just left without url.
      let pending = 0;
      let settled = false;
      const once = () => {
        if (settled) return;
        pending--;
        if (pending <= 0) {
          settled = true;
          finish();
        }
      };
      attachments.forEach((att) => {
        if (!att || !att.mercury || att.mercury.attach_type !== "photo") return;
        pending++;
        let done = false;
        const settle = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          once();
        };
        const timer = setTimeout(settle, 15000);
        if (typeof timer.unref === "function") timer.unref();
        try {
          api.resolvePhotoUrl(att.fbid, (err, url) => {
            if (!err && url && att.mercury.metadata) att.mercury.metadata.url = url;
            settle();
          });
        } catch (_e) {
          settle();
        }
      });
      if (pending === 0) finish();
    })();
  }

  if (v.delta.class == "ClientPayload") {
    var clientPayload;
    try {
      clientPayload = utils.decodeClientPayload(v.delta.payload);
    } catch (e) {
      // A malformed payload must drop this delta only, not the listener.
      return utils.error("listenMqtt ClientPayload", e);
    }
    if (clientPayload && clientPayload.deltas) {
      for (var i in clientPayload.deltas) {
        var delta = clientPayload.deltas[i];
        if (delta.deltaMessageReaction && !!ctx.globalOptions.listenEvents) {
          (function() {
            globalCallback(null, {
              type: "message_reaction",
              threadID: (delta.deltaMessageReaction.threadKey.threadFbId ? delta.deltaMessageReaction.threadKey.threadFbId : delta.deltaMessageReaction.threadKey.otherUserFbId).toString(),
              messageID: delta.deltaMessageReaction.messageId,
              reaction: delta.deltaMessageReaction.reaction,
              senderID: delta.deltaMessageReaction.senderId.toString(),
              userID: delta.deltaMessageReaction.userId.toString()
            });
          })();
        } else if (delta.deltaRecallMessageData && !!ctx.globalOptions.listenEvents) {
          (function() {
            globalCallback(null, {
              type: "message_unsend",
              threadID: (delta.deltaRecallMessageData.threadKey.threadFbId ? delta.deltaRecallMessageData.threadKey.threadFbId : delta.deltaRecallMessageData.threadKey.otherUserFbId).toString(),
              messageID: delta.deltaRecallMessageData.messageID,
              senderID: delta.deltaRecallMessageData.senderID.toString(),
              deletionTimestamp: delta.deltaRecallMessageData.deletionTimestamp,
              timestamp: delta.deltaRecallMessageData.timestamp
            });
          })();
        } else if (delta.deltaMessageReply) {
          //Mention block - #1
          var mdata =
            delta.deltaMessageReply.message === undefined ? [] :
            delta.deltaMessageReply.message.data === undefined ? [] :
            delta.deltaMessageReply.message.data.prng === undefined ? [] :
            JSON.parse(delta.deltaMessageReply.message.data.prng);
          var m_id = mdata.map(u => u.i);
          var m_offset = mdata.map(u => u.o);
          var m_length = mdata.map(u => u.l);
          var mentions = {};
          for (var i = 0; i < m_id.length; i++) mentions[m_id[i]] = (delta.deltaMessageReply.message.body || "").substring(m_offset[i], m_offset[i] + m_length[i]);
          //Mention block - 1#
          var callbackToReturn = {
            type: "message_reply",
            threadID: (delta.deltaMessageReply.message.messageMetadata.threadKey.threadFbId ? delta.deltaMessageReply.message.messageMetadata.threadKey.threadFbId : delta.deltaMessageReply.message.messageMetadata.threadKey.otherUserFbId).toString(),
            messageID: delta.deltaMessageReply.message.messageMetadata.messageId,
            senderID: delta.deltaMessageReply.message.messageMetadata.actorFbId.toString(),
            attachments: (delta.deltaMessageReply.message.attachments || []).map(function(att) {
              var mercury = {};
              try { mercury = att.mercuryJSON ? JSON.parse(att.mercuryJSON) : {}; } catch (e) { mercury = {}; }
              Object.assign(att, mercury);
              return att;
            }).map(att => {
              var x;
              try {
                x = utils._formatAttachment(att);
              } catch (ex) {
                x = att;
                x.error = ex;
                x.type = "unknown";
              }
              return x;
            }),
            args: (delta.deltaMessageReply.message.body || "").trim().split(/\s+/),
            body: (delta.deltaMessageReply.message.body || ""),
            isGroup: !!delta.deltaMessageReply.message.messageMetadata.threadKey.threadFbId,
            mentions,
            timestamp: delta.deltaMessageReply.message.messageMetadata.timestamp,
            participantIDs: (delta.deltaMessageReply.message.participants || []).map(e => e.toString())
          };

          if (delta.deltaMessageReply.repliedToMessage) {
            //Mention block - #2
            mdata =
              delta.deltaMessageReply.repliedToMessage === undefined ? [] :
              delta.deltaMessageReply.repliedToMessage.data === undefined ? [] :
              delta.deltaMessageReply.repliedToMessage.data.prng === undefined ? [] :
              JSON.parse(delta.deltaMessageReply.repliedToMessage.data.prng);
            m_id = mdata.map(u => u.i);
            m_offset = mdata.map(u => u.o);
            m_length = mdata.map(u => u.l);

            var rmentions = {};

            for (var i = 0; i < m_id.length; i++) rmentions[m_id[i]] = (delta.deltaMessageReply.repliedToMessage.body || "").substring(m_offset[i], m_offset[i] + m_length[i]);
            //Mention block - 2#
            callbackToReturn.messageReply = {
              threadID: (delta.deltaMessageReply.repliedToMessage.messageMetadata.threadKey.threadFbId ? delta.deltaMessageReply.repliedToMessage.messageMetadata.threadKey.threadFbId : delta.deltaMessageReply.repliedToMessage.messageMetadata.threadKey.otherUserFbId).toString(),
              messageID: delta.deltaMessageReply.repliedToMessage.messageMetadata.messageId,
              senderID: delta.deltaMessageReply.repliedToMessage.messageMetadata.actorFbId.toString(),
              attachments: (delta.deltaMessageReply.repliedToMessage.attachments || []).map(function(att) {
                var mercury = {};
                try { mercury = att.mercuryJSON ? JSON.parse(att.mercuryJSON) : {}; } catch (e) { mercury = {}; }
                Object.assign(att, mercury);
                return att;
              }).map(att => {
                var x;
                try {
                  x = utils._formatAttachment(att);
                } catch (ex) {
                  x = att;
                  x.error = ex;
                  x.type = "unknown";
                }
                return x;
              }),
              args: (delta.deltaMessageReply.repliedToMessage.body || "").trim().split(/\s+/),
              body: delta.deltaMessageReply.repliedToMessage.body || "",
              isGroup: !!delta.deltaMessageReply.repliedToMessage.messageMetadata.threadKey.threadFbId,
              mentions: rmentions,
              timestamp: delta.deltaMessageReply.repliedToMessage.messageMetadata.timestamp,
              participantIDs: (delta.deltaMessageReply.repliedToMessage.participants || []).map(e => e.toString())
            };
          } else if (delta.deltaMessageReply.replyToMessageId) {
            return defaultFuncs
              .post("https://www.facebook.com/api/graphqlbatch/", ctx.jar, {
                "av": ctx.globalOptions.pageID,
                "queries": JSON.stringify({
                  "o0": {
                    //Using the same doc_id as forcedFetch
                    "doc_id": "2848441488556444",
                    "query_params": {
                      "thread_and_message_id": {
                        "thread_id": callbackToReturn.threadID,
                        "message_id": delta.deltaMessageReply.replyToMessageId.id,
                      }
                    }
                  }
                })
              })
              .then(utils.parseAndCheckLogin(ctx, defaultFuncs))
              .then((resData) => {
                if (resData[resData.length - 1].error_results > 0) {
                  const errorL = resData[0].o0.errors;
                  throw errorL;
                }
                if (resData[resData.length - 1].successful_results === 0) throw { error: "forcedFetch: there was no successful_results", res: resData };
                var fetchData = resData[0].o0.data.message;
                var mobj = {};
                for (var n in fetchData.message.ranges) mobj[fetchData.message.ranges[n].entity.id] = (fetchData.message.text || "").substr(fetchData.message.ranges[n].offset, fetchData.message.ranges[n].length);

                callbackToReturn.messageReply = {
                  threadID: callbackToReturn.threadID,
                  messageID: fetchData.message_id,
                  senderID: fetchData.message_sender.id.toString(),
                  attachments: fetchData.message.blob_attachment.map(att => {
                    var x;
                    try {
                      x = utils._formatAttachment({ blob_attachment: att });
                    } catch (ex) {
                      x = att;
                      x.error = ex;
                      x.type = "unknown";
                    }
                    return x;
                  }),
                  args: (fetchData.message.text || "").trim().split(/\s+/) || [],
                  body: fetchData.message.text || "",
                  isGroup: callbackToReturn.isGroup,
                  mentions: mobj,
                  timestamp: parseInt(fetchData.timestamp_precise),
                };
              })
              .catch(err => utils.error("forcedFetch", err))
              .finally(() => {
                if (ctx.globalOptions.autoMarkDelivery) markDelivery(ctx, api, callbackToReturn.threadID, callbackToReturn.messageID);
                !ctx.globalOptions.selfListen && callbackToReturn.senderID === ctx.userID ? undefined : (function() { globalCallback(null, callbackToReturn); })();
              });
          } else callbackToReturn.delta = delta;
          if (ctx.globalOptions.autoMarkDelivery) markDelivery(ctx, api, callbackToReturn.threadID, callbackToReturn.messageID);
          return !ctx.globalOptions.selfListen && callbackToReturn.senderID === ctx.userID ? undefined : (function() { globalCallback(null, callbackToReturn); })();
        }
      }
      return;
    }
  }

  if (v.delta.class !== "NewMessage" && !ctx.globalOptions.listenEvents) return;
  switch (v.delta.class) {
    case "ReadReceipt":
      var fmtMsg;
      try {
        fmtMsg = utils.formatDeltaReadReceipt(v.delta);
      } catch (err) {
        return globalCallback({
          error: "Problem parsing message object. Please open an issue at https://github.com/Schmavery/facebook-chat-api/issues.",
          detail: err,
          res: v.delta,
          type: "parse_error"
        });
      }
      return (function() { globalCallback(null, fmtMsg); })();
    case "AdminTextMessage":
      switch (v.delta.type) {
        case "change_thread_theme":
        case "change_thread_nickname":
        case "change_thread_admins":
        case "change_thread_approval_mode":
        case "joinable_group_link_mode_change":
        case "rtc_call_log":
        case "group_poll":
        case "update_vote":
        case "magic_words":
        case "messenger_call_log":
        case "participant_joined_group_call":
          var fmtMsg;
          try {
            fmtMsg = utils.formatDeltaEvent(v.delta);
          } catch (err) {
            return globalCallback({
              error: "Problem parsing message object. Please open an issue at https://github.com/Schmavery/facebook-chat-api/issues.",
              detail: err,
              res: v.delta,
              type: "parse_error"
            });
          }
          return (function() { globalCallback(null, fmtMsg); })();
        default:
          return;
      }
      break;
      //For group images
    case "ForcedFetch":
      if (!v.delta.threadKey) return;
      var mid = v.delta.messageId;
      var tid = v.delta.threadKey.threadFbId;
      if (mid && tid) {
        const form = {
          "av": ctx.globalOptions.pageID,
          "queries": JSON.stringify({
            "o0": {
              //This doc_id is valid as of March 25, 2020
              "doc_id": "2848441488556444",
              "query_params": {
                "thread_and_message_id": {
                  "thread_id": tid.toString(),
                  "message_id": mid,
                }
              }
            }
          })
        };

        defaultFuncs
          .post("https://www.facebook.com/api/graphqlbatch/", ctx.jar, form)
          .then(utils.parseAndCheckLogin(ctx, defaultFuncs))
          .then((resData) => {
            if (resData[resData.length - 1].error_results > 0) {
              const errorL = resData[0].o0.errors;
              throw errorL;
            }

            if (resData[resData.length - 1].successful_results === 0) throw { error: "forcedFetch: there was no successful_results", res: resData };

            var fetchData = resData[0].o0.data.message;

            if (utils.getType(fetchData) == "Object") {
              utils.log("forcedFetch", fetchData);
              switch (fetchData.__typename) {
                case "ThreadImageMessage":
                  (!ctx.globalOptions.selfListen &&
                    (fetchData.message_sender && fetchData.message_sender.id || "").toString() === ctx.userID) ||
                  !ctx.loggedIn ?
                    undefined :
                    (function() {
                      globalCallback(null, {
                        type: "change_thread_image",
                        threadID: utils.formatID(tid.toString()),
                        snippet: fetchData.snippet,
                        timestamp: fetchData.timestamp_precise,
                        author: fetchData.message_sender && fetchData.message_sender.id,
                        image: {
                          attachmentID: fetchData.image_with_metadata && fetchData.image_with_metadata.legacy_attachment_id,
                          width: fetchData.image_with_metadata && fetchData.image_with_metadata.original_dimensions.x,
                          height: fetchData.image_with_metadata && fetchData.image_with_metadata.original_dimensions.y,
                          url: fetchData.image_with_metadata && fetchData.image_with_metadata.preview.uri
                        }
                      });
                    })();
                  break;
                case "UserMessage": {
                  // extensible_attachment is null for plain messages fetched
                  // this way; dereferencing it used to throw "Cannot read
                  // properties of null (reading 'legacy_attachment_id')"
                  // and drop the whole message.
                  const extAtt = fetchData.extensible_attachment || null;
                  const storyAtt = (extAtt && extAtt.story_attachment) || {};
                  const storyMedia = storyAtt.media || {};
                  const mediaImage = storyMedia.image || {};
                  const senderID = fetchData.message_sender && fetchData.message_sender.id;
                  const fmtMsg = {
                    type: "message",
                    senderID: utils.formatID(senderID),
                    body: (fetchData.message && fetchData.message.text) || "",
                    threadID: utils.formatID(tid.toString()),
                    messageID: fetchData.message_id,
                    attachments: extAtt ? [{
                      type: "share",
                      ID: extAtt.legacy_attachment_id,
                      url: storyAtt.url,
                      title: storyAtt.title_with_entities && storyAtt.title_with_entities.text,
                      description: storyAtt.description && storyAtt.description.text,
                      source: storyAtt.source,
                      image: mediaImage.uri,
                      width: mediaImage.width,
                      height: mediaImage.height,
                      playable: storyMedia.is_playable || false,
                      duration: storyMedia.playable_duration_in_ms || 0,
                      subattachments: extAtt.subattachments,
                      properties: storyAtt.properties
                    }] : [],
                    mentions: {},
                    timestamp: parseInt(fetchData.timestamp_precise),
                    isGroup: (senderID != tid.toString())
                  };
                  utils.log("ff-Return", fmtMsg);
                  globalCallback(null, fmtMsg);
                  break;
                }
              }
            } else utils.error("forcedFetch", fetchData);
          })
          .catch((err) => utils.error("forcedFetch", err));
      }
      break;
    case "ThreadName":
    case "ParticipantsAddedToGroupThread":
    case "ParticipantLeftGroupThread":
      var formattedEvent;
      try {
        formattedEvent = utils.formatDeltaEvent(v.delta);
      } catch (err) {
        return globalCallback({
          error: "Problem parsing message object. Please open an issue at https://github.com/Schmavery/facebook-chat-api/issues.",
          detail: err,
          res: v.delta,
          type: "parse_error"
        });
      }
      return (!ctx.globalOptions.selfListen && formattedEvent.author.toString() === ctx.userID) || !ctx.loggedIn ? undefined : (function() { globalCallback(null, formattedEvent); })();
  }
}

function markDelivery(ctx, api, threadID, messageID) {
  if (threadID && messageID) {
    api.markAsDelivered(threadID, messageID, (err) => {
      if (err) utils.error("markAsDelivered", err);
      else {
        if (ctx.globalOptions.autoMarkRead) {
          api.markAsRead(threadID, (err) => {
            if (err) utils.error("markAsDelivered", err);
          });
        }
      }
    });
  }
}
module.exports = function(defaultFuncs, api, ctx) {
  var globalCallback = identity;
  getSeqID = function getSeqID() {
    ctx.t_mqttCalled = false;
    defaultFuncs
      .post("https://www.facebook.com/api/graphqlbatch/", ctx.jar, form)
      .then(utils.parseAndCheckLogin(ctx, defaultFuncs))
      .then((resData) => {
        if (utils.getType(resData) != "Array")
          throw { error: "Not logged in", res: resData };
        if (resData[resData.length - 1].error_results > 0) {
          const errorL = resData[0].o0.errors;
          throw errorL;
        }
        if (resData[resData.length - 1].successful_results === 0) throw { error: "getSeqId: there was no successful_results", res: resData };
        if (resData[0].o0.data.viewer.message_threads.sync_sequence_id) {
          ctx.lastSeqId = resData[0].o0.data.viewer.message_threads.sync_sequence_id;
          listenMqtt(defaultFuncs, api, ctx, globalCallback);
        } else throw { error: "getSeqId: no sync_sequence_id found.", res: resData };
      })
      .catch((err) => {
        // 1357001 is "blocked from SENDING", not a dead session. The sync
        // sequence lookup posts to /api/graphqlbatch/, so a send-restricted
        // account fails it - keep the listener alive on the last known
        // sequence id (below) instead of parking it.
        const sendBlocked = err && (err.code === 1357001 || err.isSendBlock);
        if (sendBlocked) {
          // 1357001 blocks SENDING, not the sync socket. Connecting with the
          // last known sequence id keeps the listener receiving while the
          // bot's send gate waits out the block (2nd-bot behaviour, proven
          // over weeks). Parking the whole listener here turned a send
          // restriction into hours of perceived logout. Only without any
          // known sequence id do we park and let the bot wait.
          if (ctx.lastSeqId) {
            utils.warn("getSeqID: Facebook blocked the sync lookup (1357001); connecting MQTT with the last known sequence id.");
            try { listenMqtt(defaultFuncs, api, ctx, globalCallback); } catch (e) { utils.error("getSeqID fallback", e); }
            return;
          }
          utils.warn("getSeqID: Facebook blocked the sync lookup (1357001) and no sequence id is known; parking the listener until the block lifts.");
          return globalCallback({ type: "facebook-blocked", error: "Facebook temporarily blocked" });
        }
        if (utils.getType(err) == "Object" && err.error === "Not logged in") {
          ctx.loggedIn = false;
        }
        // A 1357001 "blocked login" only affects the GraphQL lookup. Same
        // reasoning as the sendBlocked branch above: reuse the last known
        // sequence id and keep the listener alive.
        const text = String(err && (err.message || err.error) || err);
        if (ctx.lastSeqId && /1357001|blocked login|temporarily blocked/i.test(text)) {
          utils.warn("getSeqID: GraphQL blocked; reusing the last known sequence id.");
          try { listenMqtt(defaultFuncs, api, ctx, globalCallback); } catch (e) { utils.error("getSeqID fallback", e); }
          return;
        }
        if (utils.getType(err) == "Object" && err.error === "Not logged in") {
          ctx.loggedIn = false;
          return globalCallback(err);
        }
        return globalCallback({ type: "stop_listen", error: text || "getSeqID failed" });
      });
  };

  return async (callback) => {
    var msgEmitter = new EventEmitter();
    globalCallback = (callback || function(error, message) {
      if (error) return msgEmitter.emit("error", error);
      msgEmitter.emit("message", message);
    });
    //Reset some stuff
    // Keep the last sequence id across reconnects. Clearing it forced a
    // GraphQL getSeqID call on every listener refresh, and Facebook answers
    // that call with 1357001 while a send block is active. The result was an
    // endless reconnect loop even though the session was still valid. A
    // reconnect now resumes from the last known sequence.
    // Manual recreation = new socket presentation: clear the sync token
    // so it creates a fresh queue from lastSeqId. Auto-resume of the SAME
    // client never reaches this entry function, so its kept token still
    // resumes via get_diffs - exactly the Aliya distinction.
    ctx.syncToken = undefined;
    ctx.t_mqttCalled = false;
    //Same request as getThreadList
    form = {
      "av": ctx.globalOptions.pageID,
      "queries": JSON.stringify({
        "o0": {
          "doc_id": "3336396659757871",
          "query_params": {
            "limit": 1,
            "before": null,
            "tags": ["INBOX"],
            "includeDeliveryReceipts": false,
            "includeSeqID": true
          }
        }
      })
    };
    // Recreations reuse the last known sequence id (creating a fresh queue
    // from it needs no GraphQL lookup). Fetching a fresh id via getSeqID on
    // every recreation turned each idle socket close (~25 min) into a
    // GraphQL knock that re-triggered the 1357001 send block and parked the
    // listener for 15-30 minutes at a time (observed 2026-12-08: close ->
    // refused resume -> getSeqID blocked -> park -> repeat). getSeqID is
    // only needed when no sequence id was ever received (first connect
    // without an irisSeqId from the login page).
    if (!ctx.lastSeqId) getSeqID();
    else listenMqtt(defaultFuncs, api, ctx, globalCallback);
    ctx.firstListen = false;
    return msgEmitter;
  };
};
