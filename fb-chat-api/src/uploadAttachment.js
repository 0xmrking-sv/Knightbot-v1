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

      const form = {
        upload_1024: attachments[i],
        voice_clip: "true",
      };

      uploads.push(
        defaultFuncs
          .postFormData(
            "https://upload.facebook.com/ajax/mercury/upload.php",
            ctx.jar,
            form,
            {},
          )
          .then(utils.parseAndCheckLogin(ctx, defaultFuncs))
          .then(function (resData) {
            if (resData.error) {
              throw resData;
            }

            // We have to return the data unformatted unless we want to change it
            // back in sendMessage.
            return firstMetadata(resData);
          }),
      );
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

    if (!callback) {
      callback = function (err, info) {
        if (err) {
          return rejectFunc(err);
        }
        resolveFunc(info);
      };
    }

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
