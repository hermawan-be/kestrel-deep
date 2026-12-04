// Kestrel Deep — main: game state, the loop, flight physics and every rule
// (scan, mine, refine, dock, win, lose). This is the only file that mutates state;
// the renderer only reads it, and input only feeds it.

// ---- state ----

function createState(world) {
  const home = sitePosition(world.homeStation, 0);
  const state = {
    screen: 'title', // title | playing | won | lost
    loseReason: null, // 'fuel' | 'hull' when lost
    frozen: false, // screenshot shots freeze the simulation
    seed: world.seed,
    ship: {
      x: home.x + 150,
      y: home.y + 90,
      vx: 0,
      vy: 0,
      angle: -0.6,
    },
    camera: { x: home.x + 150, y: home.y + 90 },
    fuel: FUEL_START,
    hull: HULL_START,
    cargo: { helium: 0, titanium: 0, xenocrystal: 0 },
    score: 0,
    elapsed: 0,
    log: ['SOL 1 — Kestrel cleared Haven Ring. The Helios Prime system lies ahead.'],
    particles: [],
    selectedSite: null,
    shipDistanceToSelected: undefined,
    scanPulse: null, // { x, y, t, site } while a scan is answering
    scanning: null,
    mining: null, // { site, t } while drilling
    scanCooldown: 0,
    hitCooldown: 0,
    thrusting: false,
    thrustSoundTimer: 0,
    alarmTimer: 0,
    buttonAction: null, // set by canvas buttons, consumed by the update
    buttons: [],
    input: null, // filled in by boot
  };
  return state;
}

// Start a fresh run on the same system: sites forget their scans, the ship
// returns to Haven Ring, and the log opens again.
function resetRun(state, world) {
  const fresh = generateStarSystem(world.seed);
  world.planets = fresh.planets;
  world.moons = fresh.moons;
  world.homeStation = fresh.homeStation;
  world.derelict = fresh.derelict;
  world.asteroids = fresh.asteroids;
  world.backdropStars = fresh.backdropStars;
  world.nebulae = fresh.nebulae;
  const home = sitePosition(world.homeStation, 0);
  state.ship.x = home.x + 150;
  state.ship.y = home.y + 90;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = -0.6;
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  state.fuel = FUEL_START;
  state.hull = HULL_START;
  state.cargo = { helium: 0, titanium: 0, xenocrystal: 0 };
  state.score = 0;
  state.elapsed = 0;
  state.log = ['SOL 1 — Kestrel cleared Haven Ring. The Helios Prime system lies ahead.'];
  state.particles = [];
  state.selectedSite = null;
  state.shipDistanceToSelected = undefined;
  state.scanPulse = null;
  state.scanning = null;
  state.mining = null;
  state.scanCooldown = 0;
  state.hitCooldown = 0;
  state.thrusting = false;
  state.loseReason = null;
  state.screen = 'playing';
}

function addLog(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function currentSol(state) {
  return Math.floor(state.elapsed / SOL_SECONDS) + 1;
}

// ---- actions ----

function nearestSiteInRange(state, world, maxRange) {
  let best = null;
  let bestDist = maxRange;
  const sites = allSites(world);
  for (let i = 0; i < sites.length; i++) {
    const pos = sitePosition(sites[i], state.elapsed);
    const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
    if (d < bestDist) {
      bestDist = d;
      best = sites[i];
    }
  }
  return best ? { site: best, dist: bestDist } : null;
}

function tryScan(state, world) {
  if (state.scanPulse || state.scanCooldown > 0) return;
  const found = nearestSiteInRange(state, world, SCAN_RANGE);
  if (!found || found.site.kind === 'station') return;
  if (found.site.scanned) return;
  const pos = sitePosition(found.site, state.elapsed);
  state.scanPulse = { x: pos.x, y: pos.y, t: 0, site: found.site };
  state.scanning = found.site;
  state.scanCooldown = SCAN_COOLDOWN;
  playScanSound();
}

function finishScan(state) {
  const site = state.scanning;
  state.scanPulse = null;
  state.scanning = null;
  if (!site) return;
  site.scanned = true;
  const res = RESOURCES[site.resource];
  addLog(state, 'SOL ' + currentSol(state) + ' — Scanned ' + site.name + ': ' + res.name + ' deposit (' + site.yieldLeft + ' ' + res.plural + ')');
  state.score += SCORE_PER_SCAN;
  playDiscoverySound();
}

function tryMine(state, world) {
  if (state.mining) return;
  const found = nearestSiteInRange(state, world, MINE_RANGE);
  if (!found || found.site.kind === 'station') return;
  if (!found.site.scanned || found.site.yieldLeft <= 0) return;
  state.mining = { site: found.site, t: 0 };
  playMineSound();
}

function finishMining(state) {
  const site = state.mining.site;
  state.mining = null;
  const amount = site.yieldLeft;
  site.yieldLeft = 0;
  site.mined = true;
  state.cargo[site.resource] += amount;
  state.score += SCORE_PER_MINE + amount * SCORE_PER_CARGO_UNIT;
  if (site.resource === 'xenocrystal') state.score += SCORE_PER_XENOCRYSTAL;
  const res = RESOURCES[site.resource];
  addLog(state, 'SOL ' + currentSol(state) + ' — Mined ' + amount + ' ' + res.name + ' on ' + site.name);
  playDiscoverySound();
}

function tryRefine(state) {
  if (state.cargo.helium < FUEL_REFINE_HE3_COST) return;
  if (state.fuel >= FUEL_MAX) return;
  state.cargo.helium -= FUEL_REFINE_HE3_COST;
  state.fuel = Math.min(FUEL_MAX, state.fuel + FUEL_REFINE_GAIN);
  addLog(state, 'SOL ' + currentSol(state) + ' — Refined 5 Helium-3 into +30 fuel');
  state.score += 40;
  playTone(520, 0.18, 'sine', 0.1, 0);
}

function tryDock(state, world) {
  const pos = sitePosition(world.homeStation, state.elapsed);
  const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
  if (d > DOCK_RANGE) return;
  state.fuel = FUEL_MAX;
  state.hull = Math.min(HULL_MAX, state.hull + DOCK_REPAIR);
  if (state.cargo.xenocrystal >= XENOCRYSTAL_TO_WIN) {
    const bonus = Math.max(0, SCORE_WIN_TIME_BONUS - Math.floor(state.elapsed) * SCORE_WIN_TIME_PENALTY_PER_SECOND);
    state.score += bonus;
    addLog(state, 'SOL ' + currentSol(state) + ' — Docked at Haven Ring: ' + XENOCRYSTAL_TO_WIN + ' Xenocrystal delivered');
    state.screen = 'won';
    playVictorySound();
    return;
  }
  addLog(state, 'SOL ' + currentSol(state) + ' — Docked at Haven Ring: refuelled and repaired');
  playDockSound();
}

function loseGame(state, reason) {
  if (state.screen !== 'playing') return;
  state.screen = 'lost';
  state.loseReason = reason;
  state.mining = null;
  state.scanPulse = null;
  playDefeatSound();
}

// ---- physics and hazards ----

function updateFlight(state, input, dt) {
  const ship = state.ship;
  if (keyHeld(input, 'turnLeft')) ship.angle -= SHIP_TURN * dt;
  if (keyHeld(input, 'turnRight')) ship.angle += SHIP_TURN * dt;

  state.thrusting = keyHeld(input, 'thrust');
  if (state.thrusting && state.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
    state.fuel = Math.max(0, state.fuel - FUEL_BURN_PER_SECOND * dt);
    state.thrustSoundTimer -= dt;
    if (state.thrustSoundTimer <= 0) {
      playThrustBlip();
      state.thrustSoundTimer = 0.28;
    }
    // Engine exhaust: two fading sparks a frame, capped.
    if (state.particles.length < 80) {
      const backX = ship.x - Math.cos(ship.angle) * 14;
      const backY = ship.y - Math.sin(ship.angle) * 14;
      for (let i = 0; i < 2; i++) {
        state.particles.push({
          x: backX + (Math.random() - 0.5) * 6,
          y: backY + (Math.random() - 0.5) * 6,
          vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 40,
          vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 40,
          life: 0.5,
          maxLife: 0.5,
        });
      }
    }
  }
  if (keyHeld(input, 'brake')) {
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed > 0) {
      const drop = Math.min(speed, SHIP_BRAKE * dt);
      ship.vx -= (ship.vx / speed) * drop;
      ship.vy -= (ship.vy / speed) * drop;
    }
  }

  // Drag keeps drift visible without letting speed run away; then the cap.
  const drag = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The system edge is a wall: bounce softly back inside.
  if (ship.x < -WORLD_HALF) { ship.x = -WORLD_HALF; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_HALF) { ship.x = WORLD_HALF; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < -WORLD_HALF) { ship.y = -WORLD_HALF; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_HALF) { ship.y = WORLD_HALF; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Camera eases after the ship.
  const camK = Math.min(1, dt * 5);
  state.camera.x += (ship.x - state.camera.x) * camK;
  state.camera.y += (ship.y - state.camera.y) * camK;

  // Particles age out.
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function updateHazards(state, world, dt) {
  const ship = state.ship;
  // The star burns: flying too close drains the hull.
  const starDist = Math.sqrt(ship.x * ship.x + ship.y * ship.y);
  if (starDist < STAR_HEAT_RADIUS) {
    state.hull = Math.max(0, state.hull - STAR_HEAT_DAMAGE_PER_SECOND * dt);
    state.alarmTimer -= dt;
    if (state.alarmTimer <= 0) {
      playAlarmSound();
      state.alarmTimer = 1.2;
    }
  }
  // Planets are solid: bounce off them, no damage, just a nudge.
  for (let i = 0; i < world.planets.length; i++) {
    const p = world.planets[i];
    const pos = sitePosition(p, state.elapsed);
    const d = distance(ship.x, ship.y, pos.x, pos.y);
    const min = p.radius + SHIP_RADIUS;
    if (d < min && d > 0.01) {
      const nx = (ship.x - pos.x) / d;
      const ny = (ship.y - pos.y) / d;
      ship.x = pos.x + nx * min;
      ship.y = pos.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.5 * into * nx;
        ship.vy -= 1.5 * into * ny;
      }
    }
  }
  // Asteroids hurt: a hit costs hull and knocks the ship clear, then a short grace.
  if (state.hitCooldown > 0) {
    state.hitCooldown -= dt;
  } else {
    for (let i = 0; i < world.asteroids.length; i++) {
      const rock = world.asteroids[i];
      const pos = asteroidPosition(rock, state.elapsed);
      const dx = ship.x - pos.x;
      const dy = ship.y - pos.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const min = rock.size + SHIP_RADIUS - 2;
      if (d < min && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        ship.x = pos.x + nx * min;
        ship.y = pos.y + ny * min;
        ship.vx = nx * 160 + ship.vx * 0.3;
        ship.vy = ny * 160 + ship.vy * 0.3;
        state.hull = Math.max(0, state.hull - ASTEROID_HIT_DAMAGE);
        state.hitCooldown = ASTEROID_HIT_COOLDOWN;
        addLog(state, 'SOL ' + currentSol(state) + ' — Hull strike in the asteroid belt (-' + ASTEROID_HIT_DAMAGE + ')');
        playAlarmSound();
        break;
      }
    }
  }
}

// ---- per-frame update ----

function updateState(state, world, input, dt) {
  // Canvas buttons from last frame's render get the click first.
  const clickedButton = handleButtonClick(input, state.buttons);
  if (clickedButton) {
    if (state.buttonAction === 'scan') tryScan(state, world);
    else if (state.buttonAction === 'mine') tryMine(state, world);
    else if (state.buttonAction === 'waypoint' && state.selectedSite) {
      const pos = sitePosition(state.selectedSite, state.elapsed);
      input.waypoint = { x: pos.x, y: pos.y };
    }
    state.buttonAction = null;
  }

  if (state.screen === 'title') {
    // The sky stays alive behind the title; the mission clock has not started.
    // (elapsed advances here only for the backdrop; resetRun zeroes it on launch.)
    state.elapsed += dt * 0.5;
    if (keyPressed(input, 'confirm') || input.clicked) {
      resetRun(state, world);
    }
    return;
  }

  if (state.screen === 'won' || state.screen === 'lost') {
    if (keyPressed(input, 'restart') || input.clicked) {
      resetRun(state, world);
    }
    return;
  }

  // Playing.
  state.elapsed += dt;
  if (state.scanCooldown > 0) state.scanCooldown -= dt;

  updateFlight(state, input, dt);
  updateHazards(state, world, dt);

  // Scan pulse: the answer arrives when the ring finishes expanding.
  if (state.scanPulse) {
    state.scanPulse.t += dt / SCAN_TIME;
    if (state.scanPulse.t >= 1) finishScan(state);
  }

  // Mining: drilling stops if the ship drifts out of range.
  if (state.mining) {
    const pos = sitePosition(state.mining.site, state.elapsed);
    const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
    if (d > MINE_RANGE + 60) {
      state.mining = null;
      addLog(state, 'SOL ' + currentSol(state) + ' — Drilling aborted: drifted out of range');
    } else {
      state.mining.t += dt;
      if (state.mining.t >= MINE_TIME) finishMining(state);
    }
  }

  // Keyboard actions.
  if (keyPressed(input, 'scan')) tryScan(state, world);
  if (keyPressed(input, 'mine')) tryMine(state, world);
  if (keyPressed(input, 'refine')) tryRefine(state);
  if (keyPressed(input, 'dock')) tryDock(state, world);

  // Mouse: click a site to select it, empty space to set a waypoint.
  if (input.clicked && !clickedButton) {
    const w = screenToWorld(state.camera, input.clickX, input.clickY);
    let best = null;
    let bestScreen = 70;
    const sites = allSites(world);
    for (let i = 0; i < sites.length; i++) {
      const pos = sitePosition(sites[i], state.elapsed);
      const s = worldToScreen(state.camera, pos.x, pos.y);
      const d = distance(input.clickX, input.clickY, s.x, s.y);
      if (d < bestScreen) {
        bestScreen = d;
        best = sites[i];
      }
    }
    if (best) {
      state.selectedSite = best;
    } else {
      state.selectedSite = null;
      input.waypoint = { x: w.x, y: w.y };
    }
  }

  // Distance the site panel reads for its SCAN / MINE buttons.
  if (state.selectedSite) {
    const pos = sitePosition(state.selectedSite, state.elapsed);
    state.shipDistanceToSelected = distance(state.ship.x, state.ship.y, pos.x, pos.y);
  } else {
    state.shipDistanceToSelected = undefined;
  }

  // Losing conditions, checked last so a dock on the same frame still counts.
  if (state.fuel <= 0) {
    loseGame(state, 'fuel');
  } else if (state.hull <= 0) {
    loseGame(state, 'hull');
  }
}

// ---- boot ----

function bootKestrelDeep() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const input = createInput(canvas);
  let world = generateStarSystem(1);
  const state = createState(world);
  state.input = input;

  const shot = readShotFromUrl();
  if (shot) {
    world = generateStarSystem(shot.seed);
    state.seed = shot.seed;
    // Rebuild the ship/camera home for the new world, then apply the preset.
    const home = sitePosition(world.homeStation, 0);
    state.ship.x = home.x + 150;
    state.ship.y = home.y + 90;
    state.camera.x = state.ship.x;
    state.camera.y = state.ship.y;
    applyShotPreset(state, world, shot.name);
  }

  // A read/write handle for play-testing and debugging in the browser console.
  // It exposes the live state and world so a test can move the ship, press keys
  // through the real handlers, and read back fuel, cargo and the log.
  window.__kestrel = {
    get state() { return state; },
    get world() { return world; },
  };

  let lastTime = 0;
  function frame(time) {
    const dt = Math.min(0.05, lastTime === 0 ? 0.016 : (time - lastTime) / 1000);
    lastTime = time;
    if (!state.frozen) {
      updateState(state, world, input, dt);
    } else {
      // Screenshot mode: keep the frame alive but never simulate, so the
      // render is identical whenever the screenshot is taken.
      endFrameInput(input);
    }
    renderFrame(ctx, state, world);
    if (!state.frozen) endFrameInput(input);
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

bootKestrelDeep();
