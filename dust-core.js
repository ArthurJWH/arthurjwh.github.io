// <dust-core> : interactive holographic dust, fills its positioned parent.
// Attributes (optional): center-x (0-1, default 0.5), size (share of hero height, default 1), spin (default 1)
(() => {
	// Settings to play with
	const RADIUS = 80; // size of the area the cursor disturbs (px)
	const PUSH = 0.5; // how hard dust is blown outwards
	const DRAG = 0.07; // how much dust follows the cursor
	const SWIRL = 0.06; // strength of the wavy air currents
	const GLIDE = 0.95; // closer to 1 = drifts further
	const LINGER = 0.99; // closer to 1 = stays scattered longer
	const RETURN = 0.025; // how quickly it flows back

	// Idle rotation speed per layer (radians/sec), negative = reverse direction
	const SPEEDS = [
		0.25, // 0: inner shell
		-0.11, // 1: outer arcs
		0.6, // 2: nucleus
		-0.4, // 3: haze
		0.15, // 4: filaments
	];
	// Plasma wobble of the inner blob
	const MORPH_SPEED = 1.5; // how fast the surface changes shape (0 = frozen)
	const MORPH_SIZE = 1; // how deep the waves are (1 = original bumpiness)

	// Idle rotation speed of each HUD ring
	const RING_SPEEDS = {
		longArc: 0.12, // long and short arcs (they turn as a pair)
		ticks: -0.05, // dotted tick ring
		marker: -0.2, // thick outer segment
	};

	const TAU = Math.PI * 2;
	const COLORS = ["#12608f", "#2bb4ee", "#d5f6ff"];
	const points = [];

	// layer: 0 = inner shell, 1 = outer shell, 2 = nucleus, 3 = haze, 4 = filaments
	function add(x, y, z, layer, color) {
		points.push({ x, y, z, layer, color });
	}
	function onSphere(lat, lon, r, layer, color) {
		add(
			r * Math.cos(lat) * Math.cos(lon),
			r * Math.sin(lat),
			r * Math.cos(lat) * Math.sin(lon),
			layer,
			color,
		);
	}
	const crumple = (a, o) =>
		1 +
		0.13 * Math.sin(3 * a + 2 * o) +
		0.09 * Math.sin(5 * o - 4 * a) +
		0.05 * Math.sin(11 * a + 7 * o);

	// Same bumps as crumple(), but each wave drifts at its own pace, so the shape morphs instead of just turning
	const wave = (a, o, m) =>
		1 +
		0.13 * Math.sin(3 * a + 2 * o + 0.7 * m) +
		0.09 * Math.sin(5 * o - 4 * a - 0.5 * m) +
		0.05 * Math.sin(11 * a + 7 * o + 1.1 * m);

	// Remember where the last added dot sits on the blob; amount = how strongly it follows the wobble
	function wobble(lat, lon, amount, creases) {
		Object.assign(points[points.length - 1], {
			lat,
			lon,
			amount,
			creases,
			base: crumple(lat, lon),
		});
	}

	// Inner shell: a faint dot grid with bright creases
	for (let i = 1; i < 48; i++) {
		const lat = -Math.PI / 2 + (i * Math.PI) / 48;
		const n = Math.ceil(130 * Math.cos(lat));
		for (let j = 0; j < n; j++) {
			const lon = (j / n) * TAU,
				c = crumple(lat, lon);
			onSphere(lat, lon, 0.68 * c, 0, c > 1.16 ? 2 : c > 1.04 ? 1 : 0);
			wobble(lat, lon, 1, true);
		}
	}
	// Outer shell: broken arcs, like data bands
	for (let i = 0; i < 70; i++) {
		const lat = Math.asin(Math.random() * 1.8 - 0.9);
		const from = Math.random() * TAU,
			span = 0.3 + Math.random() * 1.3;
		const r = 0.76 + Math.random() * 0.12,
			color = Math.random() < 0.7 ? 0 : 1;
		for (let a = 0; a < span; a += 0.028) onSphere(lat, from + a, r, 1, color);
	}
	// Filaments from the centre out to the inner shell
	for (let i = 0; i < 80; i++) {
		const lat = Math.asin(Math.random() * 2 - 1),
			lon = Math.random() * TAU;
		for (let s = 0.08; s < 1; s += 0.035) {
			const bend = Math.sin(s * 6 + i) * 0.12;
			onSphere(lat + bend, lon + bend, 0.68 * s * crumple(lat, lon), 4, s < 0.3 ? 2 : 0);
			wobble(lat, lon, s, false); // tips follow the shell, roots stay near the centre
		}
	}
	// Haze that fills the inside of the blob
	for (let i = 0; i < 1800; i++) {
		onSphere(
			Math.asin(Math.random() * 2 - 1),
			Math.random() * TAU,
			0.66 * Math.cbrt(Math.random()),
			3,
			Math.random() < 0.2 ? 1 : 0,
		);
	}
	// Nucleus
	for (let i = 0; i < 600; i++) {
		onSphere(
			Math.asin(Math.random() * 2 - 1),
			Math.random() * TAU,
			0.2 * Math.random() ** 2,
			2,
			2,
		);
	}

	function ring(ctx, cx, cy, r, start, length, alpha, width, dash) {
		ctx.globalAlpha = alpha;
		ctx.lineWidth = width;
		ctx.setLineDash(dash || []);
		ctx.beginPath();
		ctx.arc(cx, cy, r, start, start + length);
		ctx.stroke();
	}

	class DustCore extends HTMLElement {
		connectedCallback() {
			if (!this.shadowRoot) {
				this.attachShadow({ mode: "open" }).innerHTML =
					"<style>:host{position:absolute;inset:0;z-index:-1;display:block;overflow:hidden;pointer-events:none}canvas{width:100%;height:100%}</style><canvas></canvas>";
				this.setAttribute("aria-hidden", "true");
			}
			const canvas = this.shadowRoot.querySelector("canvas");
			this.ctx = canvas.getContext("2d");
			this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
			this.mouse = { x: -9999, y: -9999, vx: 0, vy: 0 };
			// each element gets its own dust, so several can share a page
			this.dots = points.map((p) => ({
				...p,
				ox: 0,
				oy: 0,
				vx: 0,
				vy: 0,
				loose: 0,
				seed: Math.random(),
			}));
			this.intro = null;
			this.introSpinAngle = 0;
			this.lastDrawTime = null;
			this.darkQuery = matchMedia("(prefers-color-scheme: dark)");

			const clamp = (v) => Math.max(-30, Math.min(30, v));
			const leave = () => {
				this.mouse.x = this.mouse.y = -9999;
			};
			this.events = new AbortController();
			const options = { signal: this.events.signal, passive: true };
			addEventListener(
				"pointermove",
				(e) => {
					const box = this.getBoundingClientRect(),
						m = this.mouse;
					const x = e.clientX - box.left,
						y = e.clientY - box.top;
					if (m.x > -9999) {
						m.vx = clamp(x - m.x);
						m.vy = clamp(y - m.y);
					}
					m.x = x;
					m.y = y;
				},
				options,
			);
			addEventListener(
				"pointerup",
				(e) => {
					if (e.pointerType === "touch") leave();
				},
				options,
			);
			addEventListener("pointercancel", leave, options);
			document.documentElement.addEventListener("pointerleave", leave, options);

			this.sizer = new ResizeObserver(() => {
				const ratio = window.devicePixelRatio || 1;
				this.w = canvas.clientWidth;
				this.h = canvas.clientHeight;
				canvas.width = this.w * ratio;
				canvas.height = this.h * ratio;
				this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
				this.draw(performance.now());
			});
			this.sizer.observe(this);

			// only animate while the hero is on screen
			const loop = (time) => {
				this.draw(time);
				this.raf = requestAnimationFrame(loop);
			};
			this.watcher = new IntersectionObserver((entries) => {
				cancelAnimationFrame(this.raf);
				if (entries.at(-1).isIntersecting) this.raf = requestAnimationFrame(loop);
			});
			this.watcher.observe(this);
		}

		disconnectedCallback() {
			cancelAnimationFrame(this.raf);
			this.events.abort();
			this.sizer.disconnect();
			this.watcher.disconnect();
		}

		number(name, fallback) {
			const value = parseFloat(this.getAttribute(name));
			return Number.isFinite(value) ? value : fallback;
		}

		/**
		 * Drives the opening animation state for <dust-core>.
		 * Pass null to clear and return to normal resting behavior.
		 * state: {
		 *   opacity: 0..1,      // overall canvas fade
		 *   progress: 0..1.15,  // radial expansion from center (allows slight overshoot)
		 *   bloom: 0..1,        // core shine flare intensity
		 *   ringProgress: 0..1, // HUD orbital rings draw-on progress
		 *   spinBoost: 0..N,    // extra angular velocity multiplier (radians/sec added)
		 *   pulse: 0..1         // expanding thin cyan shockwave ring (0 = off, 0..1 = radius progress)
		 * }
		 */
		setIntroState(state) {
			this.intro = state ? { ...state } : null;
			if (this.w > 0 && this.h > 0) {
				this.draw(performance.now());
			}
		}

		draw(time) {
			const { ctx, mouse, w, h } = this;
			const calm = this.calm;
			const t = time / 1000;
			const dt =
				this.lastDrawTime == null ? 0 : Math.min(0.05, (time - this.lastDrawTime) / 1000);
			this.lastDrawTime = time;

			// If the page intro is queued on <html> before intro.js boots, stay cleanly invisible.
			const rootClasses = document.documentElement.classList;
			const pendingIntro =
				!this.intro &&
				rootClasses.contains("intro-pending") &&
				!rootClasses.contains("intro-done");
			const intro = this.intro;

			if (pendingIntro || (intro && intro.opacity <= 0.002)) {
				ctx.globalCompositeOperation = "source-over";
				ctx.clearRect(0, 0, w, h);
				return;
			}

			const introOpacity = intro ? Math.max(0, Math.min(1, intro.opacity ?? 1)) : 1;
			const introProgress = intro ? Math.max(0, intro.progress ?? 1) : 1;
			const introBloom = intro ? Math.max(0, intro.bloom ?? 0) : 0;
			const introRingProgress = intro ? Math.max(0, Math.min(1, intro.ringProgress ?? 1)) : 1;
			const introPulse = intro ? Math.max(0, Math.min(1, intro.pulse ?? 0)) : 0;
			const spinBoost = intro && !calm ? Math.max(0, intro.spinBoost ?? 0) : 0;
			if (!calm && dt > 0) {
				this.introSpinAngle += spinBoost * dt;
			}

			const isDark = this.darkQuery ? this.darkQuery.matches : true;
			const spin = calm ? 0 : t * this.number("spin", 1) + this.introSpinAngle;
			const narrow = w < 780;
			const cx = w * (narrow ? 0.5 : this.number("center-x", 0.5));
			const cy = h * (narrow ? 0.32 : 0.5);
			const fullR = (h / 2.1) * this.number("size", 1);
			const room = Math.min(cx, w - cx);
			const R = Math.min(fullR, room / 1.05);
			const scale = R / fullR;
			const speed = Math.hypot(mouse.vx, mouse.vy);

			ctx.globalCompositeOperation = "source-over";
			ctx.clearRect(0, 0, w, h);

			// Subtle light-mode cyan aura backing during peak shine so the pulse reads softly on light bg.
			if (!isDark && introBloom > 0.01) {
				const veilR = R * (0.9 + introBloom * 0.3);
				const veil = ctx.createRadialGradient(cx, cy, 0, cx, cy, veilR);
				veil.addColorStop(
					0,
					`rgba(14, 165, 233, ${(0.12 * introBloom * introOpacity).toFixed(3)})`,
				);
				veil.addColorStop(
					0.5,
					`rgba(2, 132, 199, ${(0.05 * introBloom * introOpacity).toFixed(3)})`,
				);
				veil.addColorStop(1, "rgba(2, 132, 199, 0)");
				ctx.fillStyle = veil;
				ctx.fillRect(cx - veilR, cy - veilR, veilR * 2, veilR * 2);
			}

			// Use normal blending slightly darker tones in light mode when needed, lighter in dark mode.
			ctx.globalCompositeOperation = isDark ? "lighter" : "source-over";

			// Expanding hairline holographic pulse ring during peak ignition
			if (introPulse > 0.001 && introPulse < 0.999) {
				const easeOut = 1 - Math.pow(1 - introPulse, 3);
				const pulseR = R * (0.14 + easeOut * 1.26);
				const pulseAlpha =
					(1 - introPulse) * (1 - introPulse) * (isDark ? 0.42 : 0.34) * introOpacity;
				ctx.strokeStyle = isDark ? "#7de3ff" : "#0284c7";
				ring(ctx, cx, cy, pulseR, 0, TAU, pulseAlpha, 1.2 - introPulse * 0.65);
			}

			// Heads-up rings around the core (sweep closed as introRingProgress goes 0 -> 1)
			if (introRingProgress > 0.001) {
				const rp = introRingProgress;
				const ringEase = 1 - Math.pow(1 - rp, 3);
				const ringAlphaMul = Math.min(1, rp * 1.4) * introOpacity;
				const ringRScale = intro ? 0.88 + 0.12 * ringEase : 1;
				ctx.strokeStyle = isDark ? "#2bb4ee" : "#0ea5e9";
				ring(
					ctx,
					cx,
					cy,
					R * 0.95 * ringRScale,
					spin * RING_SPEEDS.longArc,
					1.9 * ringEase,
					(0.5 + introBloom * 0.35) * ringAlphaMul,
					1.5,
				);
				ring(
					ctx,
					cx,
					cy,
					R * 0.95 * ringRScale,
					spin * RING_SPEEDS.longArc + Math.PI,
					1.1 * ringEase,
					(0.5 + introBloom * 0.35) * ringAlphaMul,
					1.5,
				);
				ring(
					ctx,
					cx,
					cy,
					R * 0.99 * ringRScale,
					spin * RING_SPEEDS.ticks,
					TAU * ringEase,
					(0.3 + introBloom * 0.2) * ringAlphaMul,
					6,
					[1, 9],
				);
				ring(
					ctx,
					cx,
					cy,
					R * 1.03 * ringRScale,
					spin * RING_SPEEDS.marker,
					0.7 * ringEase,
					(0.8 + introBloom * 0.2) * ringAlphaMul,
					3,
				);
			}
			ctx.globalAlpha = 1;

			const angles = SPEEDS.map((v) => spin * v);
			const turn = angles.map((a) => [Math.cos(a), Math.sin(a)]);
			const tiltC = Math.cos(0.35),
				tiltS = Math.sin(0.35);
			const layerColors = isDark ? COLORS : ["#0369a1", "#0284c7", "#38bdf8"];
			let color = -1;
			const morph = calm ? 0 : t * MORPH_SPEED;

			// Staggered radial growth per layer: nucleus (2) -> inner shell (0) -> outer arcs (1)
			const layerFactor = (layer) => {
				if (!intro) return 1;
				if (layer === 2) return Math.min(1.12, introProgress * 1.38);
				if (layer !== 1) return introProgress; // inner shell, haze, filaments
				return Math.max(0, (introProgress - 0.14) / 0.86);
			};
			const lf = SPEEDS.map((_, layer) => layerFactor(layer));
			const sizeBoost = intro ? 1 + introBloom * 0.25 : 1;

			for (const d of this.dots) {
				const grow = lf[d.layer];
				if (grow <= 0.002) continue;
				// Rotate the dot, then scale uniformly in 3D so it expands spherically from the center
				const [c, s] = turn[d.layer];
				let k = grow,
					tone = d.color;
				if (d.amount) {
					const r = 1 + MORPH_SIZE * (wave(d.lat, d.lon, morph) - 1);
					k *= 1 + d.amount * (r / d.base - 1);
					if (d.creases) tone = r > 1.16 ? 2 : r > 1.04 ? 1 : 0; // bright creases travel with the waves
				}
				const gx = d.x * k;
				const gy = d.y * k;
				const gz = d.z * k;
				const x = gx * c - gz * s;
				const z0 = gx * s + gz * c;
				const y = gy * tiltC - z0 * tiltS;
				const z = gy * tiltS + z0 * tiltC;
				const depth = 3 / (3 - z);
				const homeX = cx + x * R * depth,
					homeY = cy + y * R * depth;
				const px = homeX + d.ox,
					py = homeY + d.oy;

				// Same dust physics as before, applied as an offset from home
				const dx = px - mouse.x,
					dy = py - mouse.y;
				const dist = Math.hypot(dx, dy);
				if (!calm && !intro && speed > 0.5 && dist < RADIUS) {
					const near = (1 - dist / RADIUS) * (0.4 + d.seed);
					const out = (PUSH * Math.min(speed / 10, 1.5)) / (dist || 1);
					d.vx += near * (dx * out + mouse.vx * DRAG);
					d.vy += near * (dy * out + mouse.vy * DRAG);
					d.loose = 1;
				}
				if (d.loose > 0.001) {
					d.vx += Math.sin(py * 0.025 + t + d.seed) * SWIRL * d.loose;
					d.vy += Math.cos(px * 0.025 - t + d.seed) * SWIRL * d.loose;
					d.loose *= LINGER - d.seed * 0.01;
				}
				d.vx *= GLIDE;
				d.vy *= GLIDE;
				const pull = RETURN * (1 - d.loose) ** 2;
				d.ox += d.vx - d.ox * pull;
				d.oy += d.vy - d.oy * pull;

				if (tone !== color) ctx.fillStyle = layerColors[(color = tone)];
				const baseAlpha = 0.55 + 0.45 * Math.max(-1, Math.min(1, z * 1.6));
				const layerVis = intro ? Math.min(1, grow * 1.6) : 1;
				const brightBoost = introBloom * (d.layer === 2 ? 0.28 : 0.1);
				ctx.globalAlpha = Math.min(1, (baseAlpha + brightBoost) * layerVis * introOpacity);
				const size = Math.max(
					0.8,
					1.7 *
						depth *
						scale *
						sizeBoost *
						(d.layer === 2 && introBloom > 0 ? 1 + introBloom * 0.2 : 1),
				);
				ctx.fillRect(px - size / 2, py - size / 2, size, size);
			}

			// Soft light at the heart (gently luminous during peak shine before settling)
			const glowR = R * (0.58 + introBloom * 0.28);
			const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
			if (isDark) {
				glow.addColorStop(
					0,
					`rgba(210, 246, 255, ${Math.min(0.78, 0.52 + introBloom * 0.24).toFixed(3)})`,
				);
				glow.addColorStop(
					0.32,
					`rgba(92, 206, 248, ${Math.min(0.45, 0.18 + introBloom * 0.22).toFixed(3)})`,
				);
				glow.addColorStop(1, "rgba(43, 180, 238, 0)");
			} else {
				glow.addColorStop(
					0,
					`rgba(255, 255, 255, ${Math.min(0.65, 0.35 + introBloom * 0.24).toFixed(3)})`,
				);
				glow.addColorStop(
					0.35,
					`rgba(56, 189, 248, ${Math.min(0.32, 0.12 + introBloom * 0.16).toFixed(3)})`,
				);
				glow.addColorStop(1, "rgba(2, 132, 199, 0)");
			}
			ctx.globalAlpha = (calm ? 1 : 0.85 + 0.15 * Math.sin(t * 2)) * introOpacity;
			ctx.fillStyle = glow;
			ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);

			// Subtle soft pinpoint at center during peak shine
			if (introBloom > 0.04) {
				const flareR = R * (0.06 + introBloom * 0.11);
				const flare = ctx.createRadialGradient(cx, cy, 0, cx, cy, flareR);
				flare.addColorStop(0, `rgba(235, 252, 255, ${(introBloom * 0.45).toFixed(3)})`);
				flare.addColorStop(0.55, `rgba(110, 224, 255, ${(introBloom * 0.18).toFixed(3)})`);
				flare.addColorStop(1, "rgba(43, 180, 238, 0)");
				ctx.globalCompositeOperation = isDark ? "lighter" : "source-over";
				ctx.globalAlpha = introOpacity;
				ctx.fillStyle = flare;
				ctx.fillRect(cx - flareR, cy - flareR, flareR * 2, flareR * 2);
			}

			ctx.globalAlpha = 1;
			ctx.globalCompositeOperation = "source-over";

			mouse.vx *= 0.8;
			mouse.vy *= 0.8;
		}
	}
	customElements.define("dust-core", DustCore);
})();
