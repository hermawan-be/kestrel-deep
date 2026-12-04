// Kestrel Deep — rendering: everything the player sees is drawn on one canvas,
// in world space through the camera and then in screen space for the HUD.
// The renderer never changes game state; it only reads it.

// ---- small helpers ----

function drawText(ctx, text, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
}

// A labelled bar (fuel, hull): label, numeric value and a fill that changes colour.
function drawBar(ctx, x, y, w, label, value, max, goodColor) {
  drawText(ctx, label, x, y + 11, '600 11px Verdana, sans-serif', COLORS.hudDim, 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, x + 44, y, w - 44, 12, 3);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, value / max));
  ctx.fillStyle = frac < 0.25 ? COLORS.hudDanger : goodColor;
  if (frac > 0) {
    roundRect(ctx, x + 44, y, Math.max(6, (w - 44) * frac), 12, 3);
    ctx.fill();
  }
  drawText(ctx, String(Math.round(value)), x + w + 6, y + 11, '600 12px "Courier New", monospace', COLORS.hudText, 'left');
}

// ---- world drawing ----

function drawBackground(ctx, camera, world, elapsed) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  grad.addColorStop(0, COLORS.spaceTop);
  grad.addColorStop(1, COLORS.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // Nebulae drift with a deep parallax, so the sky feels layered.
  for (let i = 0; i < world.nebulae.length; i++) {
    const n = world.nebulae[i];
    const sx = (n.x - camera.x * 0.25) % (VIEW_WIDTH + 800) - 400;
    const sy = (n.y - camera.y * 0.25) % (VIEW_HEIGHT + 800) - 400;
    const px = sx < -400 ? sx + VIEW_WIDTH + 800 : sx;
    const py = sy < -400 ? sy + VIEW_HEIGHT + 800 : sy;
    const g = ctx.createRadialGradient(px, py, 0, px, py, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - n.r, py - n.r, n.r * 2, n.r * 2);
  }

  // Far stars, twinkling slowly.
  for (let i = 0; i < world.backdropStars.length; i++) {
    const s = world.backdropStars[i];
    const sx = (s.x - camera.x * 0.4) % (VIEW_WIDTH + 200) - 100;
    const sy = (s.y - camera.y * 0.4) % (VIEW_HEIGHT + 200) - 100;
    const px = sx < -100 ? sx + VIEW_WIDTH + 200 : sx;
    const py = sy < -100 ? sy + VIEW_HEIGHT + 200 : sy;
    const tw = 0.55 + 0.45 * Math.sin(elapsed * 1.4 + s.twinkle);
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.warm ? '#ffe6b8' : '#dfeaff';
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawOrbitRings(ctx, camera, world) {
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.07)';
  ctx.lineWidth = 1;
  for (let i = 0; i < world.planets.length; i++) {
    const p = world.planets[i];
    const c = worldToScreen(camera, 0, 0);
    ctx.beginPath();
    ctx.arc(c.x, c.y, p.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawStar(ctx, camera, elapsed) {
  const c = worldToScreen(camera, 0, 0);
  const pulse = 1 + 0.02 * Math.sin(elapsed * 2);
  const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, STAR_RADIUS * 2.1 * pulse);
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.85)');
  glow.addColorStop(0.35, 'rgba(255, 179, 71, 0.28)');
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, STAR_RADIUS * 2.1 * pulse, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(c.x - 30, c.y - 30, 10, c.x, c.y, STAR_RADIUS);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.6, COLORS.starCore);
  core.addColorStop(1, COLORS.starGlow);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(c.x, c.y, STAR_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  // The name stays off the minimap corner, where it would hide behind the chart.
  if (!(c.x > VIEW_WIDTH - 230 && c.y < 280)) {
    drawText(ctx, 'HELIOS PRIME', c.x, c.y + STAR_RADIUS + 22, '600 12px Verdana, sans-serif', 'rgba(255, 220, 150, 0.75)', 'center');
  }
}

function drawPlanet(ctx, camera, planet, elapsed) {
  const pos = sitePosition(planet, elapsed);
  const s = worldToScreen(camera, pos.x, pos.y);
  const r = planet.radius;
  // A planet far off-screen draws nothing at all — not even its name label,
  // which would otherwise peek in over the HUD from beyond the edge.
  if (s.x < -r - 90 || s.x > VIEW_WIDTH + r + 90 || s.y < -r - 90 || s.y > VIEW_HEIGHT + r + 90) return;
  // Thin atmosphere rim.
  ctx.strokeStyle = planet.color;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Body: light from the star side.
  const g = ctx.createRadialGradient(s.x - r * 0.45, s.y - r * 0.45, r * 0.1, s.x, s.y, r);
  g.addColorStop(0, planet.color);
  g.addColorStop(1, planet.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface spots and bands, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = planet.dark;
  for (let i = 0; i < planet.spots.length; i++) {
    const sp = planet.spots[i];
    ctx.globalAlpha = sp.shade ? 0.5 : 0.28;
    ctx.beginPath();
    ctx.arc(s.x + sp.x * r, s.y + sp.y * r, sp.r * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < planet.bands.length; i++) {
    const b = planet.bands[i];
    ctx.fillRect(s.x - r, s.y + b.y * r - (b.h * r) / 2, r * 2, b.h * r);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Night side: a soft shadow away from the star.
  const night = ctx.createRadialGradient(s.x + r * 0.5, s.y + r * 0.5, r * 0.2, s.x, s.y, r * 1.4);
  night.addColorStop(0, 'rgba(2, 4, 12, 0.45)');
  night.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = night;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, planet.name.toUpperCase(), s.x, s.y + r + 20, '600 12px Verdana, sans-serif', 'rgba(207, 232, 255, 0.85)', 'center');
  // A small resource glyph under the name once the planet is scanned.
  if (planet.scanned) {
    const res = RESOURCES[planet.resource];
    drawText(ctx, res.code + (planet.yieldLeft > 0 ? ' x' + planet.yieldLeft : ' — DEPLETED'), s.x, s.y + r + 36, '11px "Courier New", monospace', res.color, 'center');
  }
  // Moons.
  for (let i = 0; i < planet.moons.length; i++) {
    drawMoon(ctx, camera, planet.moons[i], elapsed);
  }
}

function drawMoon(ctx, camera, moon, elapsed) {
  const pos = moonPosition(moon, elapsed);
  const s = worldToScreen(camera, pos.x, pos.y);
  const g = ctx.createRadialGradient(s.x - moon.radius * 0.4, s.y - moon.radius * 0.4, 2, s.x, s.y, moon.radius);
  g.addColorStop(0, moon.color);
  g.addColorStop(1, moon.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, moon.radius, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, moon.name, s.x, s.y + moon.radius + 14, '10px Verdana, sans-serif', 'rgba(207, 232, 255, 0.6)', 'center');
}

function drawStations(ctx, camera, world, state, elapsed) {
  // Home station: a ring with docking arms, glowing amber.
  const home = sitePosition(world.homeStation, elapsed);
  const hs = worldToScreen(camera, home.x, home.y);
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(hs.x, hs.y, world.homeStation.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hs.x, hs.y, world.homeStation.radius + 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0a1a30';
  ctx.beginPath();
  ctx.arc(hs.x, hs.y, world.homeStation.radius - 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fe3ff';
  ctx.beginPath();
  ctx.arc(hs.x, hs.y, 7, 0, Math.PI * 2);
  ctx.fill();
  // The station's label stays off the title screen, where it would collide
  // with the title text.
  if (state.screen !== 'title') {
    drawText(ctx, 'HAVEN RING — HOME', hs.x, hs.y + world.homeStation.radius + 30, '600 12px Verdana, sans-serif', '#7fe3ff', 'center');
  }

  // The derelict ark: a broken hull, dark plates and one blinking light.
  const dPos = sitePosition(world.derelict, elapsed);
  const ds = worldToScreen(camera, dPos.x, dPos.y);
  ctx.save();
  ctx.translate(ds.x, ds.y);
  ctx.rotate(0.5 + 0.05 * Math.sin(elapsed * 0.4));
  ctx.fillStyle = '#5d6b7d';
  ctx.beginPath();
  ctx.moveTo(-34, -10);
  ctx.lineTo(10, -14);
  ctx.lineTo(38, -4);
  ctx.lineTo(38, 6);
  ctx.lineTo(6, 14);
  ctx.lineTo(-34, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#39434f';
  ctx.fillRect(-34, -10, 18, 20);
  const blink = Math.sin(elapsed * 3) > 0 ? '#ff6b5e' : '#5a2a26';
  ctx.fillStyle = blink;
  ctx.beginPath();
  ctx.arc(28, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (state.screen !== 'title') {
    drawText(ctx, 'THE HOLLOW ARK', ds.x, ds.y + 52, '600 12px Verdana, sans-serif', 'rgba(184, 196, 212, 0.85)', 'center');
    if (world.derelict.scanned) {
      drawText(ctx, 'XENO x' + world.derelict.yieldLeft, ds.x, ds.y + 68, '11px "Courier New", monospace', RESOURCES.xenocrystal.color, 'center');
    }
  }
}

function drawAsteroids(ctx, camera, world, elapsed) {
  for (let i = 0; i < world.asteroids.length; i++) {
    const rock = world.asteroids[i];
    const pos = asteroidPosition(rock, elapsed);
    const s = worldToScreen(camera, pos.x, pos.y);
    if (s.x < -60 || s.x > VIEW_WIDTH + 60 || s.y < -60 || s.y > VIEW_HEIGHT + 60) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(rock.spinAngle + rock.spin * elapsed);
    ctx.fillStyle = 'rgb(' + Math.round(120 * rock.shade) + ',' + Math.round(118 * rock.shade) + ',' + Math.round(124 * rock.shade) + ')';
    ctx.beginPath();
    for (let v = 0; v < rock.verts.length; v++) {
      const a = (v / rock.verts.length) * Math.PI * 2;
      const r = rock.size * rock.verts[v];
      if (v === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 205, 215, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawShip(ctx, camera, state, elapsed) {
  const s = worldToScreen(camera, state.ship.x, state.ship.y);
  // Thruster particles, fading behind the ship.
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    const ps = worldToScreen(camera, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.8;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(ps.x, ps.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(state.ship.angle);
  // Engine flame while thrusting.
  if (state.thrusting) {
    const flick = 14 + Math.sin(elapsed * 42) * 5 + Math.random() * 4;
    const flame = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a salvage dart, amber nose and pale spine.
  ctx.fillStyle = '#e8eef7';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-7, -4);
  ctx.lineTo(-7, 4);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffcf7a';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(6, -5);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#12324f';
  ctx.beginPath();
  ctx.arc(8, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Invulnerability blink after a hit.
  if (state.hitCooldown > 0 && Math.floor(elapsed * 10) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255, 107, 94, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHIP_RADIUS + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawWaypoint(ctx, camera, state, elapsed) {
  if (!state.input.waypoint) return;
  const s = worldToScreen(camera, state.input.waypoint.x, state.input.waypoint.y);
  const pulse = 6 + 2 * Math.sin(elapsed * 4);
  ctx.strokeStyle = COLORS.waypoint;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, pulse + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x - pulse - 12, s.y);
  ctx.lineTo(s.x - pulse - 4, s.y);
  ctx.moveTo(s.x + pulse + 4, s.y);
  ctx.lineTo(s.x + pulse + 12, s.y);
  ctx.moveTo(s.x, s.y - pulse - 12);
  ctx.lineTo(s.x, s.y - pulse - 4);
  ctx.moveTo(s.x, s.y + pulse + 4);
  ctx.lineTo(s.x, s.y + pulse + 12);
  ctx.stroke();
  ctx.globalAlpha = 1;
  drawText(ctx, 'WAYPOINT', s.x, s.y - pulse - 16, '600 10px Verdana, sans-serif', COLORS.waypoint, 'center');
}

function drawSelection(ctx, camera, state, elapsed) {
  const site = state.selectedSite;
  if (!site) return;
  const pos = sitePosition(site, elapsed);
  const s = worldToScreen(camera, pos.x, pos.y);
  const r = site.radius + 14 + 2 * Math.sin(elapsed * 3);
  ctx.strokeStyle = '#ffcf7a';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawScanPulse(ctx, camera, state) {
  const pulse = state.scanPulse;
  if (!pulse) return;
  const s = worldToScreen(camera, pulse.x, pulse.y);
  const radius = 40 + pulse.t * 520;
  const alpha = Math.max(0, 0.85 * (1 - pulse.t));
  ctx.strokeStyle = 'rgba(127, 227, 255, ' + alpha.toFixed(3) + ')';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(127, 227, 255, ' + (alpha * 0.5).toFixed(3) + ')';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(s.x, s.y, radius * 0.7, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMiningBeam(ctx, camera, state, elapsed) {
  const mining = state.mining;
  if (!mining) return;
  const ship = worldToScreen(camera, state.ship.x, state.ship.y);
  const pos = sitePosition(mining.site, elapsed);
  const site = worldToScreen(camera, pos.x, pos.y);
  ctx.strokeStyle = 'rgba(255, 207, 122, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(site.x, site.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Drill progress ring around the site.
  const frac = mining.t / MINE_TIME;
  ctx.strokeStyle = '#ffcf7a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(site.x, site.y, mining.site.radius + 24, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  drawText(ctx, 'MINING ' + Math.round(frac * 100) + '%', site.x, site.y - mining.site.radius - 30, '600 12px Verdana, sans-serif', '#ffcf7a', 'center');
}

// ---- HUD and panels (screen space) ----

function drawHud(ctx, state) {
  panel(ctx, 0, 0, VIEW_WIDTH, 56);
  drawText(ctx, 'KESTREL DEEP', 16, 24, '700 17px Verdana, sans-serif', COLORS.title, 'left');
  drawText(ctx, 'SALVAGE RUN — HELIOS PRIME SYSTEM', 16, 42, '10px Verdana, sans-serif', COLORS.hudDim, 'left');
  // Fuel and hull bars.
  drawBar(ctx, 300, 12, 150, 'FUEL', state.fuel, FUEL_MAX, '#7fe3ff');
  drawBar(ctx, 300, 32, 150, 'HULL', state.hull, HULL_MAX, '#8aff9e');
  // Cargo figures, always visible.
  const cargo = state.cargo;
  const cx = 520;
  drawText(ctx, 'HE-3', cx, 24, '600 11px Verdana, sans-serif', COLORS.hudDim, 'left');
  drawText(ctx, String(cargo.helium), cx, 44, '700 17px "Courier New", monospace', RESOURCES.helium.color, 'left');
  drawText(ctx, 'TITANIUM', cx + 90, 24, '600 11px Verdana, sans-serif', COLORS.hudDim, 'left');
  drawText(ctx, String(cargo.titanium), cx + 90, 44, '700 17px "Courier New", monospace', RESOURCES.titanium.color, 'left');
  drawText(ctx, 'XENOCRYSTAL', cx + 210, 24, '600 11px Verdana, sans-serif', COLORS.hudDim, 'left');
  drawText(ctx, cargo.xenocrystal + ' / ' + XENOCRYSTAL_TO_WIN, cx + 210, 44, '700 17px "Courier New", monospace', RESOURCES.xenocrystal.color, 'left');
  // Sol, clock and score on the right.
  const sol = Math.floor(state.elapsed / SOL_SECONDS) + 1;
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  const clock = (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  drawText(ctx, 'SOL ' + sol + '  ·  ' + clock, VIEW_WIDTH - 300, 24, '600 12px "Courier New", monospace', COLORS.hudText, 'left');
  drawText(ctx, 'SCORE ' + state.score, VIEW_WIDTH - 300, 44, '700 15px "Courier New", monospace', COLORS.hudAmber, 'left');
  // Objective line under the bar.
  let objective;
  if (state.screen === 'won') {
    objective = 'MISSION COMPLETE — 3 Xenocrystal delivered to Haven Ring';
  } else if (state.cargo.xenocrystal >= XENOCRYSTAL_TO_WIN) {
    objective = 'OBJECTIVE: Xenocrystal secured — dock at Haven Ring (press F)';
  } else {
    objective = 'OBJECTIVE: mine ' + XENOCRYSTAL_TO_WIN + ' Xenocrystal (' + state.cargo.xenocrystal + '/' + XENOCRYSTAL_TO_WIN + '), then dock at Haven Ring';
  }
  drawText(ctx, objective, 16, 74, '600 12px Verdana, sans-serif', COLORS.hudAmber, 'left');
}

function drawLogPanel(ctx, state) {
  const entries = state.log.slice(-6);
  const h = 30 + entries.length * 18;
  panel(ctx, 12, VIEW_HEIGHT - h - 12, 470, h);
  drawText(ctx, 'DISCOVERY LOG', 26, VIEW_HEIGHT - h + 4, '700 11px Verdana, sans-serif', COLORS.hudAmber, 'left');
  for (let i = 0; i < entries.length; i++) {
    const isNew = i === entries.length - 1;
    drawText(ctx, entries[i], 26, VIEW_HEIGHT - h + 24 + i * 18, '12px "Courier New", monospace', isNew ? '#eaf6ff' : COLORS.logText, 'left');
  }
}

function drawMinimap(ctx, camera, world, state, elapsed) {
  const size = 168;
  const x0 = VIEW_WIDTH - size - 12;
  const y0 = 68;
  panel(ctx, x0, y0, size, size + 18);
  drawText(ctx, 'SYSTEM CHART', x0 + 10, y0 + 15, '700 10px Verdana, sans-serif', COLORS.hudDim, 'left');
  const scale = size / (WORLD_HALF * 2);
  const toMap = function (wx, wy) {
    return { x: x0 + (wx + WORLD_HALF) * scale, y: y0 + 20 + (wy + WORLD_HALF) * scale };
  };
  const star = toMap(0, 0);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(star.x, star.y, 5, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < world.planets.length; i++) {
    const p = world.planets[i];
    const pos = sitePosition(p, elapsed);
    const m = toMap(pos.x, pos.y);
    ctx.fillStyle = p.scanned ? p.color : 'rgba(207, 232, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(m.x, m.y, p.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const home = sitePosition(world.homeStation, elapsed);
  const hm = toMap(home.x, home.y);
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(hm.x - 4, hm.y - 4, 8, 8);
  const dPos = sitePosition(world.derelict, elapsed);
  const dm = toMap(dPos.x, dPos.y);
  ctx.fillStyle = '#b8c4d4';
  ctx.fillRect(dm.x - 2.5, dm.y - 2.5, 5, 5);
  const ship = toMap(state.ship.x, state.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(state.ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (state.input.waypoint) {
    const w = toMap(state.input.waypoint.x, state.input.waypoint.y);
    ctx.strokeStyle = COLORS.waypoint;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Viewport rectangle: what the main camera currently sees.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.strokeRect(
    x0 + (camera.x - VIEW_WIDTH / 2 + WORLD_HALF) * scale,
    y0 + 20 + (camera.y - VIEW_HEIGHT / 2 + WORLD_HALF) * scale,
    VIEW_WIDTH * scale,
    VIEW_HEIGHT * scale
  );
}

function drawSitePanel(ctx, state, buttons) {
  const site = state.selectedSite;
  if (!site) return;
  const w = 330;
  const h = 132;
  const x = VIEW_WIDTH - w - 12;
  const y = VIEW_HEIGHT - h - 12;
  panel(ctx, x, y, w, h);
  drawText(ctx, site.name.toUpperCase(), x + 14, y + 22, '700 14px Verdana, sans-serif', COLORS.hudText, 'left');
  drawText(ctx, site.blurb, x + 14, y + 40, '11px Verdana, sans-serif', COLORS.hudDim, 'left');
  if (site.kind === 'station') {
    drawText(ctx, 'Dock here to refuel and repair. Press F when close.', x + 14, y + 60, '12px Verdana, sans-serif', '#7fe3ff', 'left');
  } else if (!site.scanned) {
    drawText(ctx, 'Unscanned. Fly within ' + SCAN_RANGE + ' and press E.', x + 14, y + 60, '12px Verdana, sans-serif', COLORS.hudText, 'left');
  } else if (site.yieldLeft > 0) {
    const res = RESOURCES[site.resource];
    drawText(ctx, res.name + ' deposit: ' + site.yieldLeft + ' ' + res.plural + ' left', x + 14, y + 60, '12px "Courier New", monospace', res.color, 'left');
    drawText(ctx, 'Fly within ' + MINE_RANGE + ' and press M to drill.', x + 14, y + 78, '12px Verdana, sans-serif', COLORS.hudText, 'left');
  } else {
    drawText(ctx, 'Depleted — this site gave everything it had.', x + 14, y + 60, '12px Verdana, sans-serif', COLORS.hudDim, 'left');
  }
  const inScan = state.shipDistanceToSelected !== undefined && state.shipDistanceToSelected <= SCAN_RANGE;
  const inMine = state.shipDistanceToSelected !== undefined && state.shipDistanceToSelected <= MINE_RANGE;
  const canScan = site.kind !== 'station' && !site.scanned && inScan;
  const canMine = site.kind !== 'station' && site.scanned && site.yieldLeft > 0 && inMine;
  addButton(buttons, 'scan', 'SCAN [E]', x + 14, y + 92, 96, 28, canScan, function () { state.buttonAction = 'scan'; });
  addButton(buttons, 'mine', 'MINE [M]', x + 120, y + 92, 96, 28, canMine, function () { state.buttonAction = 'mine'; });
  addButton(buttons, 'waypoint', 'WAYPOINT', x + 226, y + 92, 90, 28, true, function () { state.buttonAction = 'waypoint'; });
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    const hover = state.input.hoverButton === b.id;
    ctx.fillStyle = !b.enabled ? 'rgba(255,255,255,0.06)' : hover ? COLORS.buttonHover : COLORS.button;
    ctx.strokeStyle = b.enabled ? COLORS.hudBorder : 'rgba(255,255,255,0.08)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 4);
    ctx.fill();
    ctx.stroke();
    drawText(ctx, b.label, b.x + b.w / 2, b.y + 19, '700 11px Verdana, sans-serif', b.enabled ? COLORS.hudText : COLORS.hudDim, 'center');
  }
}

function drawControlsHint(ctx, state) {
  if (state.screen !== 'playing') return;
  const hint = 'W thrust · A/D turn · S brake · E scan · M mine · R refine He-3 → fuel · F dock · click a planet to select, click empty space for a waypoint';
  drawText(ctx, hint, VIEW_WIDTH / 2, 92, '11px Verdana, sans-serif', 'rgba(125, 147, 181, 0.9)', 'center');
}

function drawDangerVignette(ctx, state, elapsed) {
  const lowFuel = state.fuel < 20;
  const lowHull = state.hull < 30;
  if (!lowFuel && !lowHull) return;
  const pulse = 0.10 + 0.08 * Math.sin(elapsed * 5);
  const g = ctx.createRadialGradient(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.35, VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.75);
  g.addColorStop(0, 'rgba(255, 60, 40, 0)');
  g.addColorStop(1, 'rgba(255, 60, 40, ' + pulse.toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const warning = lowFuel ? 'LOW FUEL — refine He-3 (R) or dock at Haven Ring' : 'HULL CRITICAL — dock at Haven Ring to repair';
  drawText(ctx, warning, VIEW_WIDTH / 2, 116, '700 14px Verdana, sans-serif', COLORS.hudDanger, 'center');
}

// ---- overlays: title, victory, defeat ----

function drawTitleOverlay(ctx, state, elapsed) {
  ctx.fillStyle = 'rgba(2, 4, 12, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const bob = Math.sin(elapsed * 1.2) * 6;
  drawText(ctx, 'KESTREL DEEP', VIEW_WIDTH / 2, 138 + bob, '700 64px Verdana, sans-serif', COLORS.title, 'center');
  drawText(ctx, 'a salvage run across the Helios Prime system', VIEW_WIDTH / 2, 176 + bob, '17px Verdana, sans-serif', COLORS.hudText, 'center');
  drawText(ctx, 'Chart six planets. Scan them. Mine Helium-3, Titanium and Xenocrystal.', VIEW_WIDTH / 2, 250, '15px Verdana, sans-serif', COLORS.hudText, 'center');
  drawText(ctx, 'Bring home 3 Xenocrystal before your fuel — or your hull — gives out.', VIEW_WIDTH / 2, 276, '15px Verdana, sans-serif', COLORS.hudText, 'center');
  drawText(ctx, 'WASD / arrows fly · mouse clicks select and set waypoints · E scan · M mine · R refine · F dock', VIEW_WIDTH / 2, 332, '13px Verdana, sans-serif', COLORS.hudDim, 'center');
  const blink = 0.65 + 0.35 * Math.sin(elapsed * 3);
  ctx.globalAlpha = blink;
  drawText(ctx, 'CLICK OR PRESS ENTER TO LAUNCH', VIEW_WIDTH / 2, 398, '700 18px Verdana, sans-serif', '#7fe3ff', 'center');
  ctx.globalAlpha = 1;
  drawText(ctx, 'Every system is procedurally generated — no two runs chart the same sky.', VIEW_WIDTH / 2, 600, '12px Verdana, sans-serif', COLORS.hudDim, 'center');
}

function drawEndOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(2, 4, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  if (state.screen === 'won') {
    drawText(ctx, 'MISSION COMPLETE', VIEW_WIDTH / 2, 250, '700 52px Verdana, sans-serif', '#8aff9e', 'center');
    drawText(ctx, 'Three Xenocrystal delivered to Haven Ring. The Kestrel flies home rich.', VIEW_WIDTH / 2, 300, '16px Verdana, sans-serif', COLORS.hudText, 'center');
  } else if (state.loseReason === 'fuel') {
    drawText(ctx, 'STRANDED', VIEW_WIDTH / 2, 250, '700 52px Verdana, sans-serif', COLORS.hudDanger, 'center');
    drawText(ctx, 'Fuel exhausted, adrift between the stars. The Kestrel waits for a rescue that never comes.', VIEW_WIDTH / 2, 300, '16px Verdana, sans-serif', COLORS.hudText, 'center');
  } else {
    drawText(ctx, 'KESTREL LOST', VIEW_WIDTH / 2, 250, '700 52px Verdana, sans-serif', COLORS.hudDanger, 'center');
    drawText(ctx, 'Hull torn open on the rocks. The salvage run ends in silence.', VIEW_WIDTH / 2, 300, '16px Verdana, sans-serif', COLORS.hudText, 'center');
  }
  const sol = Math.floor(state.elapsed / SOL_SECONDS) + 1;
  drawText(ctx, 'SOL ' + sol + '  ·  SCORE ' + state.score + '  ·  HE-3 ' + state.cargo.helium + '  ·  TITANIUM ' + state.cargo.titanium + '  ·  XENO ' + state.cargo.xenocrystal + '/' + XENOCRYSTAL_TO_WIN, VIEW_WIDTH / 2, 352, '600 15px "Courier New", monospace', COLORS.hudAmber, 'center');
  drawText(ctx, 'Discoveries logged: ' + state.log.length, VIEW_WIDTH / 2, 382, '14px Verdana, sans-serif', COLORS.logText, 'center');
  const blink = 0.65 + 0.35 * Math.sin(state.elapsed * 3);
  ctx.globalAlpha = blink;
  drawText(ctx, 'PRESS R TO FLY AGAIN', VIEW_WIDTH / 2, 448, '700 18px Verdana, sans-serif', '#7fe3ff', 'center');
  ctx.globalAlpha = 1;
}

// ---- the frame ----

function renderFrame(ctx, state, world) {
  const camera = state.camera;
  const elapsed = state.elapsed;
  drawBackground(ctx, camera, world, elapsed);
  drawOrbitRings(ctx, camera, world);
  drawStar(ctx, camera, elapsed);
  drawAsteroids(ctx, camera, world, elapsed);
  for (let i = 0; i < world.planets.length; i++) {
    drawPlanet(ctx, camera, world.planets[i], elapsed);
  }
  drawStations(ctx, camera, world, state, elapsed);
  drawSelection(ctx, camera, state, elapsed);
  drawWaypoint(ctx, camera, state, elapsed);
  drawShip(ctx, camera, state, elapsed);
  drawScanPulse(ctx, camera, state);
  drawMiningBeam(ctx, camera, state, elapsed);
  drawHud(ctx, state);
  drawLogPanel(ctx, state);
  drawMinimap(ctx, camera, world, state, elapsed);
  state.buttons = createButtons();
  drawSitePanel(ctx, state, state.buttons);
  state.input.hoverButton = hoverButtonAt(state.input, state.buttons);
  drawControlsHint(ctx, state);
  drawDangerVignette(ctx, state, elapsed);
  if (state.screen === 'title') drawTitleOverlay(ctx, state, elapsed);
  if (state.screen === 'won' || state.screen === 'lost') drawEndOverlay(ctx, state);
}
