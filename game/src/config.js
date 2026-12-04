// Kestrel Deep — configuration: every tunable number of the game lives here,
// so the rest of the code reads as rules, not magic numbers.

// Logical canvas size. The canvas element is fixed at this size and scaled by CSS,
// so screenshots and play are identical on any desktop window.
const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;

// The star system is a square of world space; the camera follows the ship inside it.
const WORLD_HALF = 3200;
const STAR_RADIUS = 230;

// Ship physics: thrust along the nose, gentle drag so drift is visible, a firm cap.
const SHIP_THRUST = 170; // px per second squared
const SHIP_TURN = 3.4; // radians per second
const SHIP_BRAKE = 120; // px per second squared, retro thrust
const SHIP_DRAG = 0.12; // fraction of velocity lost per second
const SHIP_MAX_SPEED = 330;
const SHIP_RADIUS = 14;

// Fuel: thrust burns it, refining Helium-3 restores it, docking refills it.
const FUEL_MAX = 100;
const FUEL_START = 100;
const FUEL_BURN_PER_SECOND = 2.1;
const FUEL_REFINE_HE3_COST = 5; // Helium-3 units spent per refine
const FUEL_REFINE_GAIN = 30; // fuel restored per refine

// Hull: asteroids and the star's heat wear it down; docking repairs it.
const HULL_MAX = 100;
const HULL_START = 100;
const ASTEROID_HIT_DAMAGE = 10;
const ASTEROID_HIT_COOLDOWN = 1.0; // seconds of invulnerability after a hit
const STAR_HEAT_RADIUS = STAR_RADIUS + 60;
const STAR_HEAT_DAMAGE_PER_SECOND = 6;
const DOCK_REPAIR = 50;

// Interaction ranges, in world pixels.
const SCAN_RANGE = 430;
const SCAN_TIME = 0.9; // seconds a scan pulse takes to answer
const SCAN_COOLDOWN = 1.2;
const MINE_RANGE = 170;
const MINE_TIME = 2.6; // seconds of drilling per site
const DOCK_RANGE = 190;

// The mission: three Xenocrystal, then home.
const XENOCRYSTAL_TO_WIN = 3;

// Time: one sol is a minute of flight.
const SOL_SECONDS = 60;

// Scoring: discoveries pay, cargo pays, Xenocrystal pays most, speed pays on victory.
const SCORE_PER_SCAN = 150;
const SCORE_PER_MINE = 60;
const SCORE_PER_CARGO_UNIT = 20;
const SCORE_PER_XENOCRYSTAL = 500;
const SCORE_WIN_TIME_BONUS = 5000;
const SCORE_WIN_TIME_PENALTY_PER_SECOND = 8;

// Resources the ship can carry. Keys are the short codes used in the HUD and log.
const RESOURCES = {
  helium: { code: 'HE-3', name: 'Helium-3', color: '#7fe3ff', plural: 'units' },
  titanium: { code: 'TI', name: 'Titanium', color: '#d8b48a', plural: 'units' },
  xenocrystal: { code: 'XENO', name: 'Xenocrystal', color: '#c98cff', plural: 'crystals' },
};

// Palette for the whole interface: deep space blue, warm amber text, one accent per resource.
const COLORS = {
  spaceTop: '#070b1d',
  spaceBottom: '#02030a',
  starCore: '#fff3c4',
  starGlow: '#ffb347',
  hudPanel: 'rgba(6, 12, 28, 0.78)',
  hudBorder: 'rgba(127, 227, 255, 0.35)',
  hudText: '#cfe8ff',
  hudDim: '#7d93b5',
  hudAmber: '#ffcf7a',
  hudDanger: '#ff6b5e',
  logText: '#b9d2ea',
  title: '#ffe9b0',
  button: '#12294d',
  buttonHover: '#1d3f73',
  waypoint: '#7fe3ff',
};
