// Kestrel Deep — screenshot shots: deterministic scenes for ?shot=start|play|scan|end.
// Each shot places the ship, the camera, the cargo and the discovery log in a
// fixed state, so a screenshot of the same URL always renders the same frame.
// Shots never take input: the game loop keeps rendering but skips updates.

// Read the shot name and seed from the page URL. Returns null on a normal play visit.
function readShotFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (!shot) return null;
    const seed = parseInt(params.get('seed') || '1', 10);
    return { name: shot, seed: Number.isFinite(seed) ? seed : 1 };
  } catch (err) {
    return null;
  }
}

// Apply a shot preset to a fresh state. The world is already generated from the
// shot's seed; the preset only moves the ship and fills in the story so far.
function applyShotPreset(state, world, name) {
  state.frozen = true;
  // Positions are computed inside each branch, after that branch sets
  // state.elapsed — planets orbit, so a position read at elapsed 0 is wrong
  // for a shot staged at elapsed 187.

  if (name === 'start') {
    // The cover: title over the map, the Kestrel parked by Haven Ring, full tanks.
    // The engine burns so the ship reads in the gap below the title block.
    state.screen = 'title';
    state.elapsed = 0;
    const home = sitePosition(world.homeStation, state.elapsed);
    state.ship.x = home.x + 150;
    state.ship.y = home.y + 90;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -0.6;
    state.thrusting = true;
    state.fuel = FUEL_START;
    state.hull = HULL_START;
    state.cargo = { helium: 0, titanium: 0, xenocrystal: 0 };
    state.score = 0;
    state.log = ['SOL 1 — Kestrel cleared Haven Ring. The Helios Prime system lies ahead.'];
    state.selectedSite = null;
  } else if (name === 'play') {
    // Mid-flight: thrusting past Tharos with a waypoint set and cargo in the hold.
    // The log, the cargo and the score agree: Veyl and Tharos mined out,
    // one Xenocrystal taken on Karnax, next stop Ilyra.
    state.screen = 'playing';
    state.elapsed = 187;
    const tharos = sitePosition(world.planets[1], state.elapsed);
    // The ship sits down-left of Tharos, so the planet reads upper-right with
    // its name clear of the HUD above and the site panel below.
    state.ship.x = tharos.x - 60;
    state.ship.y = tharos.y + 160;
    state.ship.vx = 120;
    state.ship.vy = 60;
    state.ship.angle = 0.6;
    state.thrusting = true;
    state.fuel = 74;
    state.hull = 92;
    state.cargo = { helium: 12, titanium: 10, xenocrystal: 1 };
    state.score = 1590;
    state.log = [
      'SOL 1 — Scanned Veyl: Helium-3 deposit (12 units)',
      'SOL 2 — Mined 12 Helium-3 on Veyl',
      'SOL 3 — Scanned Tharos: Titanium deposit (10 units)',
      'SOL 3 — Mined 10 Titanium on Tharos',
      'SOL 4 — Mined 1 Xenocrystal on Karnax',
    ];
    world.planets[0].scanned = true;
    world.planets[0].mined = true;
    world.planets[0].yieldLeft = 0;
    world.planets[1].scanned = true;
    world.planets[1].mined = true;
    world.planets[1].yieldLeft = 0;
    world.planets[3].scanned = true;
    world.planets[3].mined = true;
    world.planets[3].yieldLeft = 0;
    state.selectedSite = world.planets[1];
    const ilyra = sitePosition(world.planets[5], state.elapsed);
    state.input.waypoint = { x: ilyra.x, y: ilyra.y };
  } else if (name === 'scan') {
    // The scan answers: a pulse ringing out from Veyl, the log filling in.
    // Veyl and Tharos scanned but not yet mined, so the hold is still empty.
    state.screen = 'playing';
    state.elapsed = 190;
    const veyl = sitePosition(world.planets[0], state.elapsed);
    state.ship.x = veyl.x - 330;
    state.ship.y = veyl.y - 60;
    state.ship.vx = 30;
    state.ship.vy = 12;
    state.ship.angle = 0.55;
    state.fuel = 63;
    state.hull = 100;
    state.cargo = { helium: 0, titanium: 0, xenocrystal: 0 };
    state.score = 300;
    state.log = [
      'SOL 1 — Kestrel cleared Haven Ring. The Helios Prime system lies ahead.',
      'SOL 2 — Scanned Tharos: Titanium deposit (10 units)',
      'SOL 4 — Scanned Veyl: Helium-3 deposit (12 units)',
    ];
    state.selectedSite = world.planets[0];
    world.planets[0].scanned = true;
    world.planets[1].scanned = true;
    state.scanPulse = { x: veyl.x, y: veyl.y, t: 0.45 };
  } else if (name === 'end') {
    // Victory: three Xenocrystal in the hold, docked home at Haven Ring.
    // Docking refuels, so the tanks read full; the score is the run's own
    // arithmetic (5 scans, 5 mines, 3 Xenocrystal, win time bonus).
    state.screen = 'won';
    state.elapsed = 512;
    const home = sitePosition(world.homeStation, state.elapsed);
    state.ship.x = home.x + 60;
    state.ship.y = home.y + 40;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -2.2;
    state.fuel = FUEL_MAX;
    state.hull = 78;
    state.cargo = { helium: 12, titanium: 10, xenocrystal: 3 };
    state.score = 3954;
    state.log = [
      'SOL 2 — Mined 12 Helium-3 on Veyl',
      'SOL 3 — Mined 10 Titanium on Tharos',
      'SOL 4 — Mined 1 Xenocrystal on Karnax',
      'SOL 6 — Mined 1 Xenocrystal on Ilyra',
      'SOL 8 — Mined 1 Xenocrystal on The Hollow Ark',
      'SOL 9 — Docked at Haven Ring: 3 Xenocrystal delivered',
    ];
    state.selectedSite = world.homeStation;
    world.planets[0].scanned = true;
    world.planets[0].mined = true;
    world.planets[0].yieldLeft = 0;
    world.planets[1].scanned = true;
    world.planets[1].mined = true;
    world.planets[1].yieldLeft = 0;
    world.planets[3].scanned = true;
    world.planets[3].mined = true;
    world.planets[3].yieldLeft = 0;
    world.planets[5].scanned = true;
    world.planets[5].mined = true;
    world.planets[5].yieldLeft = 0;
    world.derelict.scanned = true;
    world.derelict.mined = true;
    world.derelict.yieldLeft = 0;
  } else {
    // An unknown shot name falls back to the start scene.
    applyShotPreset(state, world, 'start');
    return;
  }

  // Camera follows the ship in every shot. On the victory shot it sits off to
  // one side, so the ship reads clear of the end overlay's text.
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  if (name === 'end') {
    state.camera.x = state.ship.x - 200;
    state.camera.y = state.ship.y - 120;
  }
  // Distances the site panel reads.
  if (state.selectedSite) {
    const pos = sitePosition(state.selectedSite, state.elapsed);
    state.shipDistanceToSelected = distance(state.ship.x, state.ship.y, pos.x, pos.y);
  }
}
