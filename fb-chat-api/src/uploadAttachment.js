const utils = require("../utils");
// @NethWs3Dev

module.exports = function (defaultFuncs, api, ctx) {
  // FB returns metadata as an array in most responses, an object keyed by id
  // in some, and an empty list when the upload is rejected. Never hand an
  // undefined entry to the callers (Object.keys(undefined) killed every
  // attachment send).
  function firstMetadata(resData) {
    var meta = resData && resData.payload && resData.payload.metadata;
    if (Array.isArray(meta)) return meta[0];
    if (meta && typeof meta === "object") return Object.values(meta)[0];
    return undefined;
  }

  function uploadOnce(stream, voiceClip) {
    const form = { upload_1024: stream };
    if (voiceClip) form.voice_clip = "true";
    return defaultFuncs
      .postFormData(
        "https://upload.facebook.com/ajax/mercury/upload.php",
        ctx.jar,
        form,
        {},
      )
      .then(utils.parseAndCheckLogin(ctx, defaultFuncs))
      .then(function (resData) {
        if (resData && resData.error) {
          throw resData;
        }
        const meta = firstMetadata(resData);
        if (!meta || typeof meta !== "object") throw new Error("empty upload metadata");
        return meta;
      });
  }

  // Voice clips upload with voice_clip=true, but some audio (e.g. a voice
  // message delivered as .mp4) is rejected that way and comes back with an
  // empty metadata list. Retry once as a plain file upload with a freshly
  // re-opened stream instead of handing callers a null entry.
  async function uploadWithRetry(source) {
    // voice_clip=true is only right for audio. For video/image files it
    // wastes a full upload and can return empty metadata (then the
    // caller drops the attachment entirely). Pick the first attempt by
    // the stream's file extension when we have one.
    const ext = source && source.path ? String(source.path).match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() || "" : "";
    const isVideoOrImage = ["mp4", "mov", "webm", "mkv", "jpg", "jpeg", "png", "gif", "webp"].includes(ext);
    const attempts = isVideoOrImage ? [false, true] : [true, false];
    let lastErr = null;
    for (let attempt = 0; attempt < attempts.length; attempt++) {
      let stream = source;
      if (attempt > 0) {
        if (source && source.path) {
          try { source.destroy(); } catch (_e) { /* already gone */ }
          stream = require("fs").createReadStream(source.path);
        } else {
          break; // a spent non-file stream cannot be replayed
        }
      }
      try {
        return await uploadOnce(stream, attempts[attempt]);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("attachment upload failed");
  }

  function upload(attachments, callback) {
    callback = callback || function () {};
    const uploads = [];

    // create an array of promises
    for (let i = 0; i < attachments.length; i++) {
      if (!utils.isReadableStream(attachments[i])) {
        throw {
          error:
            "Attachment should be a readable stream and not " +
            utils.getType(attachments[i]) +
            ".",
        };
      }

      uploads.push(uploadWithRetry(attachments[i]));
    }

    // resolve all promises
    Promise.all(uploads)
      .then(function (resData) {
        callback(null, resData);
      })
      .catch(function (err) {
        utils.error("uploadAttachment", err);
        return callback(err);
      });
  }

  return function uploadAttachment(attachments, callback) {
    if (
      !attachments &&
      !utils.isReadableStream(attachments) &&
      !utils.getType(attachments) === "Array" &&
      utils.getType(attachments) === "Array" &&
      !attachments.length
    )
      throw { error: "Please pass an attachment or an array of attachments." };

    let resolveFunc = function () {};
    let rejectFunc = function () {};
    const returnPromise = new Promise(function (resolve, reject) {
      resolveFunc = resolve;
      rejectFunc = reject;
    });

    callback = utils.dualCallback(callback, resolveFunc, rejectFunc);

    if (utils.getType(attachments) !== "Array") attachments = [attachments];

    upload(attachments, (err, info) => {
      if (err) {
        return callback(err);
      }
      callback(null, info);
    });

    return returnPromise;
  };
};
