// PM2 entrypoint for the VPS "index" process (supervisor index.js).
// Owner-only stop policy: max_restarts 0 = PM2 never gives up on the
// supervisor; exponential backoff keeps any crash loop slow instead of
// hammering Facebook logins. Only the owner (pm2 stop/delete) turns
// the bot off.
module.exports = {
	apps: [{
		name: "index",
		script: "index.js",
		cwd: __dirname,
		instances: 1,
		exec_mode: "fork",
		autorestart: true,
		watch: false,
		min_uptime: "60s",
		max_restarts: 0,
		restart_delay: 5000,
		exp_backoff_restart_delay: 2000,
		kill_timeout: 10000,
		env: {
			NODE_ENV: "production"
		}
	}]
};
