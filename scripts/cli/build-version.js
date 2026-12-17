"use strict";
// KnightBot V1 manifest builder: node scripts/cli/build-version.js

require("../../knight/env").applyLegacyEnvAliases();
const { syncManifests, getVersionInfo } = require("../../knight/version");

const entry = syncManifests();
const info = getVersionInfo();
console.log(`[KNIGHTBOT] version ${info.version} (${info.versionLabel}) manifest synced: ${entry.commands.count} commands, ${entry.structure.length} layers`);
