// Subtle aerospace holographic opening animation engine.
// Synchronizes with the hero logo SVG animation, then traces
// ONLY the exact outlines of buttons, text glyphs (no text boxes), inline icons,
// and real section/navbar borders with restrained cyan-blue lighting.
// Materializes the real UI cleanly, then gently grows and settles <dust-core>.

const ROOT = document.documentElement;
const TAU = Math.PI * 2;
const SVG_NS = "http://www.w3.org/2000/svg";

// Timeline (seconds from t = 0)
// Existing SVG SMIL logo runs 0.25s -> 0.75s (vertical bar) -> 2.95s (horizontal reveal).
const T = {
	laserStart: 2.55, // Trace begins as the logo eases into its final settle
	dustSeed: 3.5, // Subtle pinpoint dust-core wakes at center
	dustGrowStart: 3.62, // Spherical expansion from center
	dustGrowEnd: 4.3, // Gentle overshoot peak
	dustBloomPeak: 4.18, // Subtle peak shine + hairline pulse ring
	dustSettleEnd: 5.1, // Calm resting state
	wireFadeStart: 3.95, // Traced outlines gently dissolve into real UI
	wireFadeEnd: 4.85, // Outlines cleared
	end: 5.4, // Overlay removed, scroll unlocked
};

// Restrained, precision lighting palettes
const PALETTES = {
	dark: {
		mode: "lighter",
		core: "rgba(175, 238, 255, 0.88)",
		mid: "rgba(43, 180, 238, 0.36)",
		outer: "rgba(24, 130, 192, 0.14)",
		textStroke: "rgba(140, 224, 255, 0.78)",
		iconStroke: "rgba(140, 224, 255, 0.72)",
		tipCore: "rgba(235, 252, 255, 0.92)",
		tipGlow: "rgba(43, 180, 238, 0.42)",
	},
	light: {
		mode: "source-over",
		core: "rgba(2, 132, 199, 0.72)",
		mid: "rgba(14, 165, 233, 0.24)",
		outer: "rgba(56, 189, 248, 0.10)",
		textStroke: "rgba(2, 132, 199, 0.68)",
		iconStroke: "rgba(2, 132, 199, 0.62)",
		tipCore: "rgba(186, 230, 253, 0.9)",
		tipGlow: "rgba(2, 132, 199, 0.35)",
	},
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Gentle radial overshoot curve (0 -> ~1.035 -> 1.0)
function coreExpandCurve(t) {
	const p = clamp01(t);
	const c1 = 0.95;
	const c3 = c1 + 1;
	return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

// Arc-length sampled rounded rectangle for smooth constant-speed laser tracing
function buildRoundedRectPolyline(x, y, w, h, r, arcSteps = 8, cornerShape = "round") {
	const cr = Math.max(0, Math.min(r, w / 2, h / 2));
	const curveCoordinate =
		cornerShape === "squircle"
			? (value) => Math.sign(value) * Math.sqrt(Math.abs(value))
			: (value) => value;
	const pts = [];
	const addCorner = (cx, cy, startAngle, endAngle) => {
		for (let i = 0; i <= arcSteps; i++) {
			const a = lerp(startAngle, endAngle, i / arcSteps);
			pts.push([
				cx + curveCoordinate(Math.cos(a)) * cr,
				cy + curveCoordinate(Math.sin(a)) * cr,
			]);
		}
	};

	if (cr < 0.5) {
		pts.push([x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]);
	} else {
		addCorner(x + w - cr, y + cr, -Math.PI / 2, 0);
		addCorner(x + w - cr, y + h - cr, 0, Math.PI / 2);
		addCorner(x + cr, y + h - cr, Math.PI / 2, Math.PI);
		addCorner(x + cr, y + cr, Math.PI, (Math.PI * 3) / 2);
		pts.push(pts[0]);
	}

	const cumLen = [0];
	let total = 0;
	for (let i = 1; i < pts.length; i++) {
		total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
		cumLen.push(total);
	}
	return { pts, cumLen, total };
}

function buildCirclePolyline(cx, cy, r, steps = 64) {
	const pts = [];
	const cumLen = [0];
	let total = 0;
	for (let i = 0; i <= steps; i++) {
		const a = -Math.PI / 2 + (i / steps) * TAU;
		const p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
		if (i > 0) total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
		pts.push(p);
		if (i > 0) cumLen.push(total);
	}
	return { pts, cumLen, total };
}

function tracePolyline(ctx, poly, startFrac, endFrac) {
	const { pts, cumLen, total } = poly;
	if (total <= 0) return null;
	const sLen = clamp01(startFrac) * total;
	const eLen = clamp01(endFrac) * total;
	if (eLen <= sLen) return null;

	let started = false;
	let tip = null;

	ctx.beginPath();
	for (let i = 1; i < pts.length; i++) {
		const d0 = cumLen[i - 1];
		const d1 = cumLen[i];
		const segLen = d1 - d0;
		if (segLen <= 0.0001 || d1 < sLen || d0 > eLen) continue;

		const t0 = Math.max(0, (sLen - d0) / segLen);
		const t1 = Math.min(1, (eLen - d0) / segLen);
		const x0 = lerp(pts[i - 1][0], pts[i][0], t0);
		const y0 = lerp(pts[i - 1][1], pts[i][1], t0);
		const x1 = lerp(pts[i - 1][0], pts[i][0], t1);
		const y1 = lerp(pts[i - 1][1], pts[i][1], t1);

		if (!started) {
			ctx.moveTo(x0, y0);
			started = true;
		}
		ctx.lineTo(x1, y1);
		tip = { x: x1, y: y1 };
	}
	ctx.stroke();
	return tip;
}

function parseRadius(el, w, h) {
	const cs = getComputedStyle(el);
	const value = cs.borderTopLeftRadius;
	let raw = parseFloat(value) || 0;
	if (value.trim().split(" ")[0].endsWith("%")) raw = (raw / 100) * Math.min(w, h);
	return Math.min(raw, w / 2, h / 2);
}

// Split visible text inside an element into exact single-line spans using DOM Range rects.
// Preserves exact placement even for wrapped multi-line text, uppercase transforms, italics, and inline icons.
function extractTextLines(el) {
	const words = [];
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	let node;
	let line = -1;
	let lineTop = null;
	while ((node = walker.nextNode())) {
		const raw = node.nodeValue;
		if (!raw || !raw.trim()) continue;
		// Style comes from the direct parent, so nested <strong>/<em>/<span> match
		const cs = getComputedStyle(node.parentElement);
		const wordRe = /\S+/g;
		let match;
		while ((match = wordRe.exec(raw))) {
			const range = document.createRange();
			range.setStart(node, match.index);
			range.setEnd(node, match.index + match[0].length);
			const r = Array.from(range.getClientRects()).find(
				(q) => q.width > 0.5 && q.height > 0.5,
			);
			if (!r) continue;
			if (lineTop === null || Math.abs(r.top - lineTop) >= r.height * 0.55) {
				line++;
				lineTop = r.top;
			}
			let text = match[0];
			if (cs.textTransform === "uppercase") text = text.toUpperCase();
			else if (cs.textTransform === "lowercase") text = text.toLowerCase();
			else if (cs.textTransform === "capitalize")
				text = text[0].toUpperCase() + text.slice(1);
			words.push({ text, x: r.left, top: r.top, width: r.width, line, cs });
		}
	}
	return words;
}

// Create an SVG <text> outline node positioned dead-on top of the real DOM text.
function createSvgTextOutline(line) {
	const t = document.createElementNS(SVG_NS, "text");
	t.textContent = line.text;
	t.setAttribute("x", line.x.toFixed(2));
	t.setAttribute("y", line.top.toFixed(3));
	t.setAttribute("fill", "none");
	t.setAttribute("stroke-width", "0.85");
	t.setAttribute("stroke-linecap", "round");
	t.setAttribute("stroke-linejoin", "round");
	t.style.fontFamily = line.cs.fontFamily;
	t.style.fontSize = line.cs.fontSize;
	t.style.fontWeight = line.cs.fontWeight;
	t.style.fontStyle = line.cs.fontStyle;
	t.style.fontStretch = line.cs.fontStretch;
	t.style.fontKerning = line.cs.fontKerning;
	t.style.letterSpacing = line.cs.letterSpacing;
	t.style.wordSpacing = line.cs.wordSpacing;
	t.style.fontFeatureSettings = line.cs.fontFeatureSettings;
	t.style.fontVariationSettings = line.cs.fontVariationSettings;
	t.style.fontOpticalSizing = line.cs.fontOpticalSizing;
	t.style.fontVariantNumeric = line.cs.fontVariantNumeric;
	// Dash array sized generously to trace each glyph contour smoothly from 0 -> 1
	const dashLen = Math.max(140, parseFloat(line.cs.fontSize) * 12);
	t.style.strokeDasharray = `${dashLen}`;
	t.style.strokeDashoffset = `${dashLen}`;
	t.style.opacity = "0";
	return { node: t, dashLen };
}

// Clone vector paths from inline FontAwesome / UI <svg> icons at their exact screen position.
function extractSvgIconOutline(svgEl) {
	const r = svgEl.getBoundingClientRect();
	if (r.width <= 1 || r.height <= 1) return null;
	const vb = svgEl.getAttribute("viewBox");
	if (!vb) return null;
	const paths = svgEl.querySelectorAll("path, circle, rect, polyline, polygon, line");
	if (!paths.length) return null;

	const nested = document.createElementNS(SVG_NS, "svg");
	nested.setAttribute("x", r.left.toFixed(2));
	nested.setAttribute("y", r.top.toFixed(2));
	nested.setAttribute("width", r.width.toFixed(2));
	nested.setAttribute("height", r.height.toFixed(2));
	nested.setAttribute("viewBox", vb);
	nested.setAttribute("overflow", "visible");

	const dashItems = [];
	const vbParts = vb.split(/[\s,]+/).map(Number);
	const vbScale = vbParts[2] > 0 ? vbParts[2] / Math.max(r.width, 1) : 1;
	const strokeW = Math.max(0.5, 0.85 * vbScale);

	paths.forEach((p) => {
		const clone = p.cloneNode(false);
		clone.setAttribute("fill", "none");
		clone.setAttribute("stroke-width", strokeW.toFixed(2));
		clone.setAttribute("stroke-linecap", "round");
		clone.setAttribute("stroke-linejoin", "round");
		clone.removeAttribute("style");
		clone.removeAttribute("class");
		nested.appendChild(clone);
		dashItems.push(clone);
	});

	return { svg: nested, shapes: dashItems, strokeW };
}

function shouldRunIntro() {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
	const hash = location.hash;
	if (hash && hash !== "#" && hash !== "#hero") return false;
	return true;
}

function resetHeroLogoSMIL(logo) {
	if (!logo) return;
	const svg = logo.localName === "object" ? logo.contentDocument?.documentElement : logo;
	try {
		if (typeof svg?.setCurrentTime === "function") {
			svg.setCurrentTime(0);
			if (typeof svg.unpauseAnimations === "function") svg.unpauseAnimations();
			return;
		}
	} catch {
		// Fall through to the reload fallback
	}
	if (logo.localName === "object" && !logo.contentDocument) {
		logo.addEventListener("load", () => resetHeroLogoSMIL(logo), { once: true });
		return;
	}
	const clone = logo.cloneNode(true);
	logo.replaceWith(clone);
}

// Restrained laser stroke: ultra-thin core + very soft cyan halo
function strokeLaser(ctx, pal, drawFn, alpha, widthScale = 1) {
	if (alpha <= 0.005) return null;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";

	// Very faint outer halo
	ctx.globalAlpha = alpha * 0.25;
	ctx.strokeStyle = pal.outer;
	ctx.lineWidth = 3.2 * widthScale;
	drawFn();

	// Subtle mid sheen
	ctx.globalAlpha = alpha * 0.45;
	ctx.strokeStyle = pal.mid;
	ctx.lineWidth = 1.6 * widthScale;
	drawFn();

	// Razor-crisp core outline
	ctx.globalAlpha = alpha * 0.9;
	ctx.strokeStyle = pal.core;
	ctx.lineWidth = 0.95 * widthScale;
	return drawFn();
}

// Minimal pinpoint laser head (subtle, no heavy crossflare)
function drawLaserTip(ctx, pal, x, y, alpha, radius = 7) {
	if (alpha <= 0.01) return;
	const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
	grad.addColorStop(0, pal.tipCore);
	grad.addColorStop(0.32, pal.tipGlow);
	grad.addColorStop(1, "rgba(0, 0, 0, 0)");

	ctx.globalAlpha = alpha;
	ctx.fillStyle = grad;
	ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

	ctx.fillStyle = pal.tipCore;
	ctx.beginPath();
	ctx.arc(x, y, 1.25, 0, TAU);
	ctx.fill();
}

let activeController = null;

function runIntro() {
	if (activeController) {
		activeController.abort();
		activeController = null;
	}

	const heroLogo = document.querySelector(".hero-logo");
	const dustCore = document.querySelector("dust-core");
	if (!heroLogo) {
		ROOT.classList.remove("intro-pending", "intro-active", "intro-instant");
		ROOT.classList.add("intro-done");
		return;
	}

	window.scrollTo({ top: 0, left: 0, behavior: "instant" });

	// Clean any lingering state and hide immediately (zero ghosting during logo-only phase)
	document.querySelectorAll("[data-intro-revealed], [data-intro-target]").forEach((el) => {
		delete el.dataset.introRevealed;
		delete el.dataset.introTarget;
	});

	ROOT.classList.remove("intro-done", "intro-pending");
	ROOT.classList.add("intro-active", "intro-instant");
	void ROOT.offsetHeight;
	requestAnimationFrame(() => ROOT.classList.remove("intro-instant"));

	resetHeroLogoSMIL(heroLogo);

	if (dustCore && typeof dustCore.setIntroState === "function") {
		dustCore.setIntroState({
			opacity: 0,
			progress: 0,
			bloom: 0,
			ringProgress: 0,
			spinBoost: 0,
			pulse: 0,
		});
	}

	// Layer 1: DPR-scaled canvas for button outlines, circles, hamburger bars & section border lines
	const canvas = document.createElement("canvas");
	canvas.className = "intro-canvas";
	canvas.setAttribute("aria-hidden", "true");
	document.body.appendChild(canvas);
	const ctx = canvas.getContext("2d");

	// Layer 2: Fixed SVG overlay for pixel-exact text glyph & icon path outlines (no boxes!)
	const svgLayer = document.createElementNS(SVG_NS, "svg");
	svgLayer.classList.add("intro-svg");
	svgLayer.setAttribute("aria-hidden", "true");
	document.body.appendChild(svgLayer);

	// Whisper-quiet skip button
	const skipBtn = document.createElement("button");
	skipBtn.type = "button";
	skipBtn.className = "intro-skip";
	skipBtn.setAttribute("aria-label", "Skip opening animation");
	skipBtn.innerHTML = "<span>SKIP</span><kbd>ESC</kbd>";
	document.body.appendChild(skipBtn);

	const darkQuery = matchMedia("(prefers-color-scheme: dark)");
	const getPalette = () => (darkQuery.matches ? PALETTES.dark : PALETTES.light);

	let vw = 0;
	let vh = 0;
	let borderItems = []; // Canvas-drawn borders (buttons, circles, nav/section border lines, hamburger bars)
	let glyphItems = []; // SVG-drawn text glyph outlines & inline icon strokes
	let allTargetEls = [];
	let revealedEls = new Set();
	let navEl = document.querySelector(".nav");

	function registerEl(el) {
		if (!el) return;
		el.dataset.introTarget = "1";
		allTargetEls.push(el);
	}

	function addTextTarget(el, start, traceDur, fillAt, strokeWidth = 0.85) {
		if (!el) return;
		const lines = extractTextLines(el);
		lines.forEach((line) => {
			const { node, dashLen } = createSvgTextOutline(line);
			node.setAttribute("stroke-width", strokeWidth.toFixed(2));
			svgLayer.appendChild(node);
			node.setAttribute("textLength", line.width.toFixed(2));
			node.setAttribute("lengthAdjust", "spacingAndGlyphs");
			for (let attempt = 0; attempt < 2; attempt++) {
				const renderedTop = node.getBoundingClientRect().top;
				const baseline = parseFloat(node.getAttribute("y")) + line.top - renderedTop;
				node.setAttribute("y", baseline.toFixed(3));
			}
			glyphItems.push({
				kind: "text",
				node,
				dashLen,
				start: start + line.line * 0.06,
				traceDur,
				fillAt,
				el,
			});
		});
	}

	function addIconTarget(iconSvg, start, traceDur, fillAt) {
		if (!iconSvg) return;
		const extracted = extractSvgIconOutline(iconSvg);
		if (!extracted) return;
		svgLayer.appendChild(extracted.svg);
		// Measure real SVG path lengths once attached in DOM
		const measured = extracted.shapes.map((shape) => {
			let len = 80;
			try {
				if (typeof shape.getTotalLength === "function") {
					len = Math.max(10, shape.getTotalLength());
				}
			} catch {
				len = 80;
			}
			shape.style.strokeDasharray = `${len}`;
			shape.style.strokeDashoffset = `${len}`;
			shape.style.opacity = "0";
			return { node: shape, len };
		});
		glyphItems.push({
			kind: "icon",
			container: extracted.svg,
			shapes: measured,
			start,
			traceDur,
			fillAt,
		});
	}

	function collectTargets() {
		allTargetEls.forEach((el) => {
			if (!revealedEls.has(el)) delete el.dataset.introTarget;
		});
		allTargetEls = [];
		borderItems = [];
		glyphItems = [];
		svgLayer.replaceChildren();

		const cw = document.documentElement.clientWidth || vw;
		svgLayer.style.width = `${vw}px`;
		svgLayer.style.height = `${vh}px`;

		// Calibrate: map viewport coordinates onto wherever each overlay really lands
		// (covers CSS zoom, offsets, and stylesheet size overrides)
		const sr0 = svgLayer.getBoundingClientRect();
		if (sr0.width > 0 && sr0.height > 0) {
			svgLayer.setAttribute("viewBox", `${sr0.left} ${sr0.top} ${sr0.width} ${sr0.height}`);
			svgLayer.setAttribute("preserveAspectRatio", "none");
		}
		const cr0 = canvas.getBoundingClientRect();
		if (cr0.width > 0 && cr0.height > 0) {
			const kx = canvas.width / cr0.width;
			const ky = canvas.height / cr0.height;
			ctx.setTransform(kx, 0, 0, ky, -cr0.left * kx, -cr0.top * ky);
		}

		// 1. Navigation bar real bottom border + logo circle + link glyph outlines (NO boxes around link text!)
		const nav = document.querySelector(".nav");
		if (nav) {
			navEl = nav;
			const nr = nav.getBoundingClientRect();
			const borderY = nr.bottom - 0.5;
			borderItems.push({
				kind: "hline",
				x1: nr.left,
				x2: nr.right,
				y: borderY,
				centerOut: true,
				start: T.laserStart,
				traceDur: 0.58,
				fillAt: 3.12,
				el: nav,
			});

			// Nav logo circular border (exact 1px CSS border ring)
			const navLogo = nav.querySelector(".nav-logo");
			if (navLogo) {
				const r = navLogo.getBoundingClientRect();
				if (r.width > 4) {
					registerEl(navLogo);
					const cx = r.left + r.width / 2;
					const cy = r.top + r.height / 2;
					const rad = Math.min(r.width, r.height) / 2 - 0.5;
					borderItems.push({
						kind: "poly",
						poly: buildCirclePolyline(cx, cy, rad, 56),
						start: T.laserStart + 0.14,
						traceDur: 0.54,
						fillAt: 3.22,
						el: navLogo,
					});
				}
			}

			// Desktop nav link TEXT outlines ONLY (exact letter contours, zero bounding boxes!)
			const navLinks = Array.from(nav.querySelectorAll(".nav-links > li > a"));
			navLinks.forEach((a, idx) => {
				const r = a.getBoundingClientRect();
				const cs = getComputedStyle(a);
				if (
					r.width > 4 &&
					r.height > 4 &&
					cs.visibility !== "hidden" &&
					r.top >= 0 &&
					r.bottom <= nr.bottom + 8
				) {
					registerEl(a);
					const s = T.laserStart + 0.22 + idx * 0.045;
					const f = 3.28 + idx * 0.04;
					addTextTarget(a, s, 0.56, f, 0.72);
					a.querySelectorAll("svg").forEach((icon) => addIconTarget(icon, s, 0.45, f));
				}
			});

			// Mobile hamburger: trace ONLY its 3 actual bar lines (no outer box!)
			const hamburger = nav.querySelector(".hamburger");
			if (hamburger) {
				const hr = hamburger.getBoundingClientRect();
				if (hr.width > 4 && hr.height > 4) {
					registerEl(hamburger);
					hamburger.querySelectorAll("span").forEach((bar, bi) => {
						const br = bar.getBoundingClientRect();
						if (br.width < 2) return;
						borderItems.push({
							kind: "hline",
							x1: br.left,
							x2: br.right,
							y: br.top + br.height / 2,
							centerOut: false,
							widthScale: Math.max(1, br.height * 0.85),
							start: T.laserStart + 0.24 + bi * 0.06,
							traceDur: 0.3,
							fillAt: 3.24 + bi * 0.04,
							el: hamburger,
						});
					});
				}
			}
		}

		// 2. Hero subtitle: ONLY exact italic text glyph outlines (zero text box!)
		const heroSub = document.querySelector(".hero-sub");
		if (heroSub) {
			registerEl(heroSub);
			addTextTarget(heroSub, T.laserStart + 0.26, 0.72, 3.38, 0.72);
		}

		// 3. Hero CTA buttons: exact button border outline + exact inner text/icon outline
		const btns = Array.from(document.querySelectorAll(".hero-links .btn"));
		const midIdx = (btns.length - 1) / 2;
		btns.forEach((btn, idx) => {
			const r = btn.getBoundingClientRect();
			if (r.width <= 4 || r.height <= 4) return;
			registerEl(btn);
			const dist = Math.abs(idx - midIdx);
			const start = T.laserStart + 0.34 + dist * 0.065;
			const fillAt = 3.42 + dist * 0.055;
			const rad = parseRadius(btn, r.width, r.height);
			const cs = getComputedStyle(btn);
			const borderTop = parseFloat(cs.borderTopWidth) || 0;
			const borderRight = parseFloat(cs.borderRightWidth) || 0;
			const borderBottom = parseFloat(cs.borderBottomWidth) || 0;
			const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
			const coreWidth = Math.max(borderTop, borderRight, borderBottom, borderLeft) || 0.95;
			const insetTop = borderTop ? borderTop / 2 : coreWidth / 2;
			const insetRight = borderRight ? borderRight / 2 : coreWidth / 2;
			const insetBottom = borderBottom ? borderBottom / 2 : coreWidth / 2;
			const insetLeft = borderLeft ? borderLeft / 2 : coreWidth / 2;
			const outlineRadius = Math.max(
				0,
				rad - Math.max(insetTop, insetRight, insetBottom, insetLeft),
			);

			borderItems.push({
				kind: "poly",
				poly: buildRoundedRectPolyline(
					r.left + insetLeft,
					r.top + insetTop,
					r.width - insetLeft - insetRight,
					r.height - insetTop - insetBottom,
					outlineRadius,
					12,
					/squircle|superellipse\(2\)/.test(cs.cornerTopLeftShape || cs.cornerShape)
						? "squircle"
						: "round",
				),
				widthScale: coreWidth / 0.95,
				start,
				traceDur: 0.48,
				fillAt,
				el: btn,
			});

			addTextTarget(btn, start + 0.12, 0.48, fillAt, 0.65);
			btn.querySelectorAll("svg").forEach((icon) =>
				addIconTarget(icon, start + 0.1, 0.42, fillAt),
			);
		});

		// 4. Scroll hint: ONLY its text glyph outlines & arrow icons (zero pill capsule box!)
		const scrollHint = document.querySelector(".hero-scroll-hint");
		if (scrollHint) {
			const r = scrollHint.getBoundingClientRect();
			if (r.width > 4 && r.top < vh) {
				registerEl(scrollHint);
				addTextTarget(scrollHint, T.laserStart + 0.58, 0.5, 3.6, 0.68);
				scrollHint
					.querySelectorAll("svg")
					.forEach((icon) => addIconTarget(icon, T.laserStart + 0.56, 0.42, 3.6));
			}
		}

		// 5. Visible section borders & content outlines (for tall monitors / zoomed-out viewports)
		document.querySelectorAll("section.section").forEach((sec, si) => {
			const sr = sec.getBoundingClientRect();
			if (sr.top < vh && sr.top > 0) {
				borderItems.push({
					kind: "hline",
					x1: 0,
					x2: cw,
					y: sr.top + 0.5,
					centerOut: true,
					start: T.laserStart + 0.48 + si * 0.08,
					traceDur: 0.62,
					fillAt: null,
				});
			}
		});

		const aboutPhoto = document.querySelector("#about .about-photo");
		if (aboutPhoto) {
			const r = aboutPhoto.getBoundingClientRect();
			if (r.width > 12 && r.top < vh - 4 && r.bottom > 0) {
				registerEl(aboutPhoto);
				const cx = r.left + r.width / 2;
				const cy = r.top + r.height / 2;
				const rad = Math.min(r.width, r.height) / 2 - 0.5;
				borderItems.push({
					kind: "poly",
					poly: buildCirclePolyline(cx, cy, rad, 60),
					start: T.laserStart + 0.58,
					traceDur: 0.56,
					fillAt: 3.65,
					el: aboutPhoto,
				});
			}
		}

		// Any visible below-the-fold text headings/eyebrows/tags (outline text or pill button only)
		document
			.querySelectorAll(
				"#about .section-eyebrow, #about .section-title, #about .about-text p, #about .interest-tag",
			)
			.forEach((el, idx) => {
				const r = el.getBoundingClientRect();
				if (r.width > 4 && r.top < vh - 4 && r.bottom > 0) {
					registerEl(el);
					const isTag = el.classList.contains("interest-tag");
					const s = T.laserStart + 0.6 + idx * 0.05;
					const f = 3.66 + idx * 0.04;
					if (isTag) {
						const rad = parseRadius(el, r.width, r.height) || 99;
						borderItems.push({
							kind: "poly",
							poly: buildRoundedRectPolyline(
								r.left + 0.5,
								r.top + 0.5,
								r.width - 1,
								r.height - 1,
								rad,
								5,
							),
							start: s,
							traceDur: 0.4,
							fillAt: f,
							el,
						});
					}
					addTextTarget(el, s + (isTag ? 0.08 : 0), 0.52, f, 0.7);
				}
			});
	}

	// Icons and fonts can load after the first measurement and move things around
	let layoutKey = "";
	function getLayoutKey() {
		return allTargetEls
			.map((el) => {
				const r = el.getBoundingClientRect();
				return [r.left, r.top, r.width, r.height].map(Math.round).join();
			})
			.join("|");
	}

	function resize() {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		vw = window.innerWidth;
		vh = window.innerHeight;
		canvas.width = Math.round(vw * dpr);
		canvas.height = Math.round(vh * dpr);
		canvas.style.width = `${vw}px`;
		canvas.style.height = `${vh}px`;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		collectTargets();
		layoutKey = getLayoutKey();
	}

	function revealElement(el) {
		if (!el || revealedEls.has(el)) return;
		revealedEls.add(el);
		el.dataset.introRevealed = "1";
	}

	function updateDustCore(t) {
		if (!dustCore || typeof dustCore.setIntroState !== "function") return;

		if (t < T.dustSeed) {
			dustCore.setIntroState({
				opacity: 0,
				progress: 0,
				bloom: 0,
				ringProgress: 0,
				spinBoost: 0,
				pulse: 0,
			});
			return;
		}
		if (t >= T.dustSettleEnd) {
			dustCore.setIntroState(null);
			return;
		}

		if (t < T.dustGrowStart) {
			const wake = easeOutCubic(clamp01((t - T.dustSeed) / (T.dustGrowStart - T.dustSeed)));
			dustCore.setIntroState({
				opacity: wake * 0.75,
				progress: wake * 0.07,
				bloom: wake * 0.25,
				ringProgress: 0,
				spinBoost: wake * 1.4,
				pulse: 0,
			});
			return;
		}

		let progress = 1;
		if (t < T.dustGrowEnd) {
			const growT = (t - T.dustGrowStart) / (T.dustGrowEnd - T.dustGrowStart);
			progress = 0.07 + 0.93 * coreExpandCurve(growT);
		} else {
			const settleT = (t - T.dustGrowEnd) / (T.dustSettleEnd - T.dustGrowEnd);
			progress = lerp(1.02, 1.0, easeOutCubic(settleT));
		}

		// Restrained, soft peak shine before settling (never harsh white-out)
		let bloom = 0;
		if (t < T.dustBloomPeak) {
			const bUp = clamp01((t - T.dustGrowStart) / (T.dustBloomPeak - T.dustGrowStart));
			bloom = lerp(0.25, 0.58, easeOutCubic(bUp));
		} else {
			const bDown = clamp01((t - T.dustBloomPeak) / (T.dustSettleEnd - T.dustBloomPeak));
			bloom = 0.58 * Math.pow(1 - bDown, 2.0);
		}

		const ringProgress = easeOutCubic(clamp01((t - (T.dustGrowStart + 0.14)) / 0.76));
		const spinT = clamp01((t - T.dustGrowStart) / (T.dustSettleEnd - T.dustGrowStart));
		const spinBoost = (1 - easeOutCubic(spinT)) * 1.65;
		const pulse = clamp01((t - (T.dustBloomPeak - 0.1)) / 0.85);

		dustCore.setIntroState({ opacity: 1, progress, bloom, ringProgress, spinBoost, pulse });
	}

	let rafId = 0;
	let startTime = performance.now();
	let finished = false;
	let fontsRealigned = false;

	function finish({ instant = false } = {}) {
		if (finished) return;
		finished = true;
		cancelAnimationFrame(rafId);

		allTargetEls.forEach(revealElement);
		if (navEl) revealElement(navEl);
		if (dustCore && typeof dustCore.setIntroState === "function") {
			dustCore.setIntroState(null);
		}

		ROOT.classList.remove("intro-active", "intro-pending", "intro-instant");
		ROOT.classList.add("intro-done");

		window.removeEventListener("resize", resize);
		document.removeEventListener("keydown", onKeyDown);

		if (instant) {
			canvas.remove();
			svgLayer.remove();
			skipBtn.remove();
		} else {
			canvas.style.transition = "opacity 300ms ease";
			svgLayer.style.transition = "opacity 300ms ease";
			canvas.style.opacity = "0";
			svgLayer.style.opacity = "0";
			skipBtn.remove();
			setTimeout(() => {
				canvas.remove();
				svgLayer.remove();
			}, 330);
		}

		setTimeout(() => {
			document.querySelectorAll("[data-intro-target]").forEach((el) => {
				delete el.dataset.introTarget;
				delete el.dataset.introRevealed;
			});
		}, 900);

		if (activeController === controller) activeController = null;
	}

	const controller = {
		abort() {
			finish({ instant: true });
		},
	};
	activeController = controller;

	function onKeyDown(e) {
		if (e.key === "Escape") finish({ instant: false });
	}
	skipBtn.addEventListener("click", () => finish({ instant: false }));
	document.addEventListener("keydown", onKeyDown);
	window.addEventListener("resize", resize, { passive: true });

	resize();

	// Re-measure text glyph coordinates once webfonts finish loading so placement is pixel-exact
	if (document.fonts?.ready) {
		document.fonts.ready.then(() => {
			if (!finished && !fontsRealigned) {
				fontsRealigned = true;
				const elapsed = (performance.now() - startTime) / 1000;
				if (elapsed < T.wireFadeEnd) collectTargets();
			}
		});
	}

	function frame(now) {
		if (finished) return;
		// Debug: set window.INTRO_FREEZE = 3.9 to hold the outlines over the real UI
		const t = window.INTRO_FREEZE ?? (now - startTime) / 1000;
		const pal = getPalette();

		// Subtle skip button fade
		const skipVis = clamp01((t - 0.65) / 0.45) * (1 - clamp01((t - (T.end - 0.65)) / 0.45));
		skipBtn.style.opacity = (skipVis * 0.45).toFixed(3);
		skipBtn.style.pointerEvents = skipVis > 0.2 ? "auto" : "none";

		updateDustCore(t);

		// Re-measure whenever any traced element has moved or changed size
		const key = getLayoutKey();
		if (key !== layoutKey && t < T.wireFadeEnd) {
			collectTargets();
			layoutKey = getLayoutKey();
		}

		// Draw Canvas borders (buttons, circular borders, nav/section hairline borders, hamburger bars)
		ctx.globalCompositeOperation = "source-over";
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.restore();
		ctx.globalCompositeOperation = pal.mode;

		const wireFade =
			1 - easeInOutCubic(clamp01((t - T.wireFadeStart) / (T.wireFadeEnd - T.wireFadeStart)));

		if (wireFade > 0.004) {
			for (const item of borderItems) {
				const rawP = (t - item.start) / item.traceDur;
				if (rawP <= 0) continue;

				const p = easeInOutCubic(clamp01(rawP));
				const doneAt = item.start + item.traceDur;
				const sinceDone = t - doneAt;

				if (item.el && item.fillAt != null && t >= item.fillAt) {
					revealElement(item.el);
				}

				const flash =
					sinceDone >= 0 && sinceDone < 0.22 ? (1 - sinceDone / 0.22) * 0.25 : 0;
				const alpha = wireFade * (0.9 + flash);

				if (item.kind === "hline") {
					const ws = item.widthScale || 1;
					if (item.centerOut) {
						const mid = (item.x1 + item.x2) / 2;
						const hw = ((item.x2 - item.x1) / 2) * p;
						strokeLaser(
							ctx,
							pal,
							() => {
								ctx.beginPath();
								ctx.moveTo(mid - hw, item.y);
								ctx.lineTo(mid + hw, item.y);
								ctx.stroke();
							},
							alpha,
							ws,
						);
						if (rawP < 1) {
							drawLaserTip(ctx, pal, mid - hw, item.y, wireFade * 0.85, 7);
							drawLaserTip(ctx, pal, mid + hw, item.y, wireFade * 0.85, 7);
						}
					} else {
						const endX = lerp(item.x1, item.x2, p);
						strokeLaser(
							ctx,
							pal,
							() => {
								ctx.beginPath();
								ctx.moveTo(item.x1, item.y);
								ctx.lineTo(endX, item.y);
								ctx.stroke();
							},
							alpha,
							ws,
						);
						if (rawP < 1) {
							drawLaserTip(ctx, pal, endX, item.y, wireFade * 0.8, 5.5);
						}
					}
					continue;
				}

				// Rounded rect button outline or circular border
				const tip = strokeLaser(
					ctx,
					pal,
					() => tracePolyline(ctx, item.poly, 0, p),
					alpha,
					item.widthScale || 0.95,
				);
				if (rawP < 1 && tip) {
					drawLaserTip(ctx, pal, tip.x, tip.y, wireFade * 0.85, 6.5);
				}
			}

			// Update SVG text glyph & inline icon outlines
			for (const g of glyphItems) {
				const rawP = (t - g.start) / g.traceDur;
				if (rawP <= 0) continue;

				const p = easeInOutCubic(clamp01(rawP));
				if (g.el && g.fillAt != null && t >= g.fillAt) {
					revealElement(g.el);
				}

				if (g.kind === "text") {
					g.node.setAttribute("stroke", pal.textStroke);
					g.node.style.strokeDashoffset = `${(g.dashLen * (1 - p)).toFixed(2)}`;
					g.node.style.opacity = `${(wireFade * clamp01(rawP * 3)).toFixed(3)}`;
				} else if (g.kind === "icon") {
					g.shapes.forEach((s) => {
						s.node.setAttribute("stroke", pal.iconStroke);
						s.node.style.strokeDashoffset = `${(s.len * (1 - p)).toFixed(2)}`;
						s.node.style.opacity = `${(wireFade * clamp01(rawP * 3)).toFixed(3)}`;
					});
				}
			}
		}

		// Ensure all elements are revealed before overlay clears
		if (t >= T.wireFadeEnd - 0.15) {
			allTargetEls.forEach(revealElement);
			if (navEl) revealElement(navEl);
		}

		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "source-over";

		if (t >= T.end) {
			finish({ instant: false });
			return;
		}
		rafId = requestAnimationFrame(frame);
	}

	rafId = requestAnimationFrame(frame);
}

export function initIntro() {
	if (!document.querySelector(".hero-logo")) return;
	if (!shouldRunIntro()) {
		ROOT.classList.remove("intro-pending", "intro-active", "intro-instant");
		ROOT.classList.add("intro-done");
		return;
	}
	runIntro();
}

window.replayIntro = () => {
	if (!document.querySelector(".hero-logo")) return;
	runIntro();
};
