// KnightBot dashboard JS
(function () {
	"use strict";

	function prefersReducedMotion() {
		return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	function playVideo(video) {
		if (prefersReducedMotion()) return;
		const promise = video.play && video.play();
		if (promise && typeof promise.catch === "function") promise.catch(function () {});
	}

	var videos = document.querySelectorAll("video.knight-stage-video, #lilyVideo");
	videos.forEach(function (video) {
		video.setAttribute("playsinline", "");
		if (video.muted) video.setAttribute("muted", "");
		playVideo(video);
	});

	document.addEventListener("visibilitychange", function () {
		videos.forEach(function (video) {
			if (document.hidden) {
				if (video.pause) video.pause();
			} else {
				playVideo(video);
			}
		});
	});

	var nav = document.querySelector(".navbar-top");
	if (nav) {
		var onScroll = function () {
			nav.classList.toggle("scrolled", window.scrollY > 10);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		onScroll();
	}
})();

// 3D tilt + live monitor (client only, no server load)
document.querySelectorAll("[data-tilt], .lily-btn").forEach(function (el) {
	el.addEventListener("pointermove", function (e) {
		var r = el.getBoundingClientRect();
		var x = (e.clientX - r.left) / r.width - 0.5;
		var y = (e.clientY - r.top) / r.height - 0.5;
		el.style.transform = "perspective(900px) rotateX(" + (-y * 14) + "deg) rotateY(" + (x * 14) + "deg)";
	});
	el.addEventListener("pointerleave", function () { el.style.transform = ""; });
});
if (!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
	var autoHue = 272;
	setInterval(function () {
		if (document.hidden) return;
		autoHue = (autoHue + 2) % 360;
		document.documentElement.style.setProperty("--knight-purple", "hsl(" + autoHue + " 85% 65%)");
		document.documentElement.style.setProperty("--knight-violet", "hsl(" + autoHue + " 90% 55%)");
	}, 120);
}
var monitor = document.getElementById("knight-monitor");
if (monitor) {
	var history = [];
	var spark = document.getElementById("knight-spark");
	var drawSpark = function () {
		if (!spark || !history.length) return;
		var w = spark.width = spark.clientWidth || 300, h = spark.height = 60;
		var ctx = spark.getContext("2d"); ctx.clearRect(0, 0, w, h);
		var max = Math.max.apply(null, history) * 1.15 || 1;
		ctx.beginPath();
		history.forEach(function (v, i) {
			var x = history.length === 1 ? 0 : i * (w / (history.length - 1));
			var y = h - (v / max) * (h - 6) - 3;
			if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
		});
		ctx.strokeStyle = "#a855f7"; ctx.lineWidth = 2; ctx.stroke();
	};
	var setText = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
	var fmtUp = function (sec) {
		sec = Math.floor(Number(sec) || 0);
		if (sec < 60) return sec + "s";
		var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
		return (d ? d + "d " : "") + (h ? h + "h " : "") + (m ? m + "m " : "") + s + "s";
	};
	var tickMonitor = async function () {
		try {
			var r = await fetch("/api/healthz?light=1");
			var d = await r.json();
			setText("km-platform", d.platform || "-");
			setText("km-db", (d.db && (d.db.activeType || d.db.type)) || "-");
			setText("km-mem", d.memoryMB + " MB");
			setText("km-up", fmtUp(d.uptimeSec || 0));
			if (d.memoryMB) { history.push(d.memoryMB); if (history.length > 40) history.shift(); drawSpark(); }
		} catch (e) {}
	};
	tickMonitor(); setInterval(tickMonitor, 5000);
}

// click burst on 3D cubes (client only)
document.querySelectorAll(".knight-cube").forEach(function (cube) {
	cube.addEventListener("click", function () {
		var host = cube.closest(".knight-3d-scene") || cube.parentElement;
		if (!host || !host.animate) return;
		if (!host.style.position) host.style.position = "relative";
		for (var i = 0; i < 14; i++) {
			var s = document.createElement("span");
			s.className = "knight-burst";
			s.style.left = "50%"; s.style.top = "50%";
			host.appendChild(s);
			var ang = (Math.PI * 2 * i) / 14, dist = 70 + Math.random() * 80;
			var dx = Math.round(Math.cos(ang) * dist), dy = Math.round(Math.sin(ang) * dist);
			var anim = s.animate([
				{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
				{ transform: "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px)) scale(.2)", opacity: 0 }
			], { duration: 800 + Math.random() * 400, easing: "ease-out" });
			if (anim && anim.finished) anim.finished.then(function () { s.remove(); }).catch(function () { s.remove(); });
		}
	});
});
