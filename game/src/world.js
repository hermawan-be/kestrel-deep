// Kestrel Deep — the star system: one seeded generator builds the whole map,
// so seed 1 always grows the same planets, moons, stations and asteroid belt.
// Sites are the places worth reaching: planets, the derelict ark and home station.

// Planet definitions are fixed fiction (names, colours, orbits, ores); only their
// starting angles, moons and surface detail are rolled from the seed.
const PLANET_DEFS = [
  { name: 'Veyl', color: '#d97b4f', dark: '#8a3f22', radius: 54, orbit: 540, resource: 'helium', yield: 12, blurb: 'rust-red deserts, helium trapped in dune glass' },
  { name: 'Tharos', color: '#9fb4c7', dark: '#4d6478', radius: 66, orbit: 820, resource: 'titanium', yield: 10, blurb: 'a grey foundry world, titanium in open veins' },
  { name: 'Mirelle', color: '#5ec9a7', dark: '#2a7a5e', radius: 46, orbit: 1120, resource: 'helium', yield: 12, blurb: 'shallow teal seas under a thin sky' },
  { name: 'Karnax', color: '#c98cff', dark: '#6b3aa0', radius: 58, orbit: 1560, resource: 'xenocrystal', yield: 1, blurb: 'violet crystal spires sing in the dark' },
  { name: 'Sable', color: '#c7a15a', dark: '#7a5c22', radius: 72, orbit: 1980, resource: 'titanium', yield: 10, blurb: 'banded dunes, old mining roads still visible' },
  { name: 'Ilyra', color: '#7fa8ff', dark: '#3c5ea8', radius: 48, orbit: 2380, resource: 'xenocrystal', yield: 1, blurb: 'ice-blue, crystal seams under the frost' },
];

const ASTEROID_BELT_INNER = 1300;
const ASTEROID_BELT_OUTER = 1480;
const ASTEROID_COUNT = 130;
const ROCK_COUNT = 26;

// Build the system for a seed. Returns planets, moons, stations, asteroids and
// the backdrop (stars and nebulae), all plain data the renderer draws.
function generateStarSystem(seed) {
  const rng = mulberry32(seed);

  const planets = PLANET_DEFS.map(function (def, index) {
    const angle = rng() * Math.PI * 2;
    // Inner planets lap faster: orbital speed falls with the square root of radius.
    const speed = 0.055 * Math.sqrt(540 / def.orbit) * (rng() < 0.5 ? 1 : 1);
    const detailRng = mulberry32(hashSeed(def.name));
    const spots = [];
    for (let i = 0; i < 7; i++) {
      spots.push({
        x: (detailRng() - 0.5) * 1.4,
        y: (detailRng() - 0.5) * 1.4,
        r: 0.08 + detailRng() * 0.16,
        shade: detailRng() < 0.5,
      });
    }
    const bands = [];
    for (let i = 0; i < 3; i++) {
      bands.push({ y: (detailRng() - 0.5) * 1.2, h: 0.06 + detailRng() * 0.1 });
    }
    const planet = {
      kind: 'planet',
      id: 'planet-' + index,
      name: def.name,
      color: def.color,
      dark: def.dark,
      radius: def.radius,
      orbit: def.orbit,
      angle: angle,
      speed: speed,
      resource: def.resource,
      yieldTotal: def.yield,
      yieldLeft: def.yield,
      blurb: def.blurb,
      scanned: false,
      mined: false,
      spots: spots,
      bands: bands,
      moons: [],
    };
    return planet;
  });

  // Two moons: one circling Tharos, one circling Sable.
  planets[1].moons.push(makeMoon(rng, planets[1], 'Pell', 26, 110));
  planets[4].moons.push(makeMoon(rng, planets[4], 'Dusk', 20, 118));
  planets[4].moons.push(makeMoon(rng, planets[4], 'Ember', 14, 150));

  // Home station: Haven Ring, parked on a fixed bearing so the player can learn it.
  const homeStation = {
    kind: 'station',
    id: 'home',
    name: 'Haven Ring',
    color: '#7fe3ff',
    radius: 34,
    orbit: 660,
    angle: -Math.PI / 2,
    speed: 0,
    blurb: 'home station — dock to refuel, repair and deliver Xenocrystal',
  };

  // The derelict ark: a dead colony ship drifting between the outer planets,
  // and the third Xenocrystal in the system.
  const derelict = {
    kind: 'derelict',
    id: 'derelict',
    name: 'The Hollow Ark',
    color: '#b8c4d4',
    radius: 40,
    orbit: 1760,
    angle: rng() * Math.PI * 2,
    speed: 0.012,
    resource: 'xenocrystal',
    yieldTotal: 1,
    yieldLeft: 1,
    blurb: 'a dead colony ship — one Xenocrystal glints in its broken hold',
    scanned: false,
    mined: false,
  };

  // The asteroid belt: a ring of tumbling rocks between Mirelle and Karnax.
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = randomRange(rng, ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER);
    const rockRng = mulberry32(hashSeed('rock-' + i));
    const verts = [];
    const points = 7 + Math.floor(rockRng() * 3);
    for (let v = 0; v < points; v++) {
      verts.push(0.7 + rockRng() * 0.5);
    }
    asteroids.push({
      angle: angle,
      radius: radius,
      size: randomRange(rng, 9, 26),
      spin: randomRange(rng, -0.6, 0.6),
      spinAngle: rng() * Math.PI * 2,
      verts: verts,
      shade: 0.55 + rng() * 0.35,
    });
  }

  // Scattered rocks near the derelict ark: a small hazard field to fly through.
  for (let i = 0; i < ROCK_COUNT; i++) {
    const angle = derelict.angle + randomRange(rng, -0.35, 0.35);
    const radius = derelict.orbit + randomRange(rng, -160, 160);
    const rockRng = mulberry32(hashSeed('drift-' + i));
    const verts = [];
    for (let v = 0; v < 8; v++) verts.push(0.7 + rockRng() * 0.5);
    asteroids.push({
      angle: angle,
      radius: radius,
      size: randomRange(rng, 8, 20),
      spin: randomRange(rng, -0.8, 0.8),
      spinAngle: rng() * Math.PI * 2,
      verts: verts,
      shade: 0.5 + rng() * 0.4,
    });
  }

  // Backdrop: far stars and soft nebulae, fixed in world space for parallax.
  const backdropStars = [];
  for (let i = 0; i < 420; i++) {
    backdropStars.push({
      x: randomRange(rng, -WORLD_HALF, WORLD_HALF),
      y: randomRange(rng, -WORLD_HALF, WORLD_HALF),
      r: randomRange(rng, 0.6, 2.1),
      twinkle: randomRange(rng, 0, Math.PI * 2),
      warm: rng() < 0.22,
    });
  }
  const nebulae = [];
  const nebulaColors = ['rgba(90, 60, 160, 0.10)', 'rgba(40, 110, 140, 0.10)', 'rgba(160, 70, 90, 0.08)'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: randomRange(rng, -WORLD_HALF, WORLD_HALF),
      y: randomRange(rng, -WORLD_HALF, WORLD_HALF),
      r: randomRange(rng, 320, 640),
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  return {
    seed: seed,
    planets: planets,
    moons: planets.reduce(function (all, p) { return all.concat(p.moons); }, []),
    homeStation: homeStation,
    derelict: derelict,
    asteroids: asteroids,
    backdropStars: backdropStars,
    nebulae: nebulae,
  };
}

// A moon orbiting its planet: small, fast, and worth a look on the map.
function makeMoon(rng, planet, name, radius, orbit) {
  return {
    kind: 'moon',
    id: 'moon-' + name.toLowerCase(),
    name: name,
    color: '#c9d2dd',
    dark: '#7c8896',
    radius: radius,
    orbit: orbit,
    angle: rng() * Math.PI * 2,
    speed: 0.35,
    parent: planet,
  };
}

// Every site the player can reach, in one list: planets, the derelict, home station.
function allSites(world) {
  return world.planets.concat([world.derelict, world.homeStation]);
}

// A site's current world position: planets and the derelict drift along their orbits.
function sitePosition(site, elapsed) {
  const angle = site.angle + site.speed * elapsed;
  return {
    x: Math.cos(angle) * site.orbit,
    y: Math.sin(angle) * site.orbit,
  };
}

// A moon's current world position, relative to its parent planet.
function moonPosition(moon, elapsed) {
  const parent = sitePosition(moon.parent, elapsed);
  const angle = moon.angle + moon.speed * elapsed;
  return {
    x: parent.x + Math.cos(angle) * moon.orbit,
    y: parent.y + Math.sin(angle) * moon.orbit,
  };
}

// An asteroid's current world position: it drifts slowly around the star.
function asteroidPosition(rock, elapsed) {
  const angle = rock.angle + 0.004 * elapsed * (1400 / rock.radius);
  return {
    x: Math.cos(angle) * rock.radius,
    y: Math.sin(angle) * rock.radius,
  };
}

// Distance between two points.
function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}
