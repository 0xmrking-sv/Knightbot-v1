const expres = require("express");
const router = expres.Router();

module.exports = function ({ unAuthenticated, isVerifyRecaptcha, Passport, createLimiter }) {
	const loginLimiter = createLimiter ? createLimiter(15 * 60 * 1000, 10) : ((req, res, next) => next());
	router
		.get("/", unAuthenticated, (req, res) => {
			req.session.redirectTo = req.query.redirect || "/";
			res.render("login");
		})
		.post("/", unAuthenticated, loginLimiter, async (req, res, next) => {
			if (!await isVerifyRecaptcha(req.body["g-recaptcha-response"]))
				return res.status(400).send({
					status: "error",
					errors: [{ msg: "Invalid captcha" }]
				});

			Passport.authenticate("local", function (err, user, info) {
				if (err)
					return next(err);

				if (!user) {
					return res.status(400).send({
						status: "error",
						errors: [{ msg: info.message }]
					});
				}
				const redirectLink = req.session.redirectTo || "/";

				req.login(user, function (err) {
					if (err)
						return next(err);

					res.send({
						redirectLink
					});
				});
			})(req, res, next);
		});

	return router;
};