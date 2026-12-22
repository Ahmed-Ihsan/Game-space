/**
 * Radius of the play volume. Past this a soft force pulls the ship back.
 * Sized to give 400 units of clearance past the outermost orbit (1200),
 * so the player can fly around the outer planets without hitting the boundary.
 */
export const WORLD_RADIUS = 1600

/** Longest simulation step we accept, so a backgrounded tab cannot tunnel. */
export const MAX_DT = 1 / 30

/**
 * Angular rates in rad/s at full pointer deflection. Arcade-fast on purpose:
 * turn radius is speed / rate, so slower rates make small targets impossible
 * to line up at speed.
 */
export const YAW_RATE = 2.4
export const PITCH_RATE = 2
export const ROLL_RATE = 2.4

/**
 * Forward acceleration in units/s^2 while thrusting. Tuned against
 * WORLD_RADIUS and the turn rates: top speed is THRUST / DRAG, so this gives
 * roughly a 40 unit turn radius flat out, tight enough to line up on an orb.
 */
export const THRUST = 34

/** Linear drag in 1/s. Coasting top speed is THRUST / DRAG. */
export const DRAG = 0.35

/** Extra drag added by the airbrake. */
export const BRAKE_DRAG = 1.6

/** Visual roll into turns: target angle in rad, and its smoothing rate in 1/s. */
export const MAX_BANK = 0.6
export const BANK_SMOOTHING = 3.5

/** Inward acceleration applied per unit of relative overshoot past WORLD_RADIUS. */
export const BOUNDARY_PUSH = 240

export const ORB_COUNT = 80

/** Generous, because the ship moves fast and precise hit-testing feels unfair. */
export const PICKUP_RADIUS = 12

/** Drawn smaller than PICKUP_RADIUS, so collection never looks like a miss. */
export const ORB_RADIUS = 3

/** Matches PICKUP_RADIUS: touching the halo is exactly what collects the orb. */
export const ORB_HALO_RADIUS = 12

/** Below this off-axis offset the HUD calls it a lock-on. */
export const LOCK_ON_OFFSET = 0.03

/** Orbs never respawn closer than this, so none appear in the player's face. */
export const MIN_SPAWN_DISTANCE = 90

/** Orbs spawn inside this fraction of the world radius. */
export const SPAWN_RADIUS = WORLD_RADIUS * 0.9

/** Coasting top speed, used to normalise the HUD bar and the speed-based FOV. */
export const TOP_SPEED = THRUST / DRAG

/** Fraction of the half-screen around the centre that reads as "no input". */
export const POINTER_DEAD_ZONE = 0.08

/** The HUD is React DOM, so it refreshes on an interval instead of every frame. */
export const HUD_INTERVAL = 0.1

/** Chase camera: offset behind/above the ship, and how quickly it catches up. */
export const CAMERA_OFFSET: readonly [number, number, number] = [0, 1.7, 7]
export const CAMERA_SMOOTHING = 9
/** Slight downward tilt, so the ship sits just under the centre of the frame. */
export const CAMERA_TILT = -0.07
/** How much of the ship's cosmetic bank the camera copies. */
export const CAMERA_BANK_FACTOR = 0.4

/** Field of view widens with speed, which is what makes speed readable. */
export const BASE_FOV = 62
export const FOV_SPEED_BOOST = 16

/** Distant stars: pinned to the camera, so they read as infinitely far away. */
export const STAR_COUNT = 6000
export const STAR_SHELL_RADIUS = 6000

/** Near dust: wraps around the camera to give parallax, the real speed cue. */
export const DUST_COUNT = 1200
export const DUST_BOX = 400

/**
 * Planets. Medium density: enough to populate the world without crowding it.
 * Gravity is inverse-square with softening so it stays finite inside the body;
 * at the surface it sums to roughly SURFACE_GRAVITY, deliberately below THRUST
 * so a thrusting ship can always climb out of a well.
 */
export const PLANET_COUNT = 25
export const PLANET_MIN_RADIUS = 20
export const PLANET_MAX_RADIUS = 55
/** Minimum gap between planet surfaces when placing them. */
export const PLANET_SPACING = 120
/** Gravitational constant; mass is stored as radius^2 so bigger = heavier. */
export const GRAVITY_G = 30
/** Softening as a fraction of radius, kills the singularity at the core. */
export const GRAVITY_SOFTENING_FACTOR = 0.6
/** Cap so a near-head-on pass cannot produce an unescapable jerk. */
export const GRAVITY_MAX_ACCEL = 55
/** Ship collision sphere, matched to the visible model size. */
export const SHIP_RADIUS = 3
/** Fraction of inbound velocity kept after a planet bounce. */
export const BOUNCE_RESTITUTION = 0.55
/** Fraction of orbs that respawn near a planet rather than in open space. */
export const ORB_NEAR_PLANET_CHANCE = 0.55
/** How far above a planet's surface an orb spawns. */
export const ORB_PLANET_CLEARANCE = 16

/** Energy system for shooting. Starts full, each shot costs this, recharges per second. */
export const ENERGY_MAX = 100
export const SHOT_COST = 25
export const ENERGY_RECHARGE = 20
/** Minimum energy required to fire. */
export const SHOT_MIN_ENERGY = 25

/** Boost: costs energy, pushes forward at BOOST_FORCE units/s^2 for BOOST_DURATION seconds. */
export const BOOST_COST = 40
export const BOOST_MIN_ENERGY = 40
export const BOOST_FORCE = 120
export const BOOST_DURATION = 0.3

/** Lock-on missile settings. */
export const MISSILE_SPEED = 80
export const MISSILE_TURN_RATE = 3
export const MISSILE_LIFETIME = 4
export const MISSILE_DAMAGE = 50
export const MISSILE_MAX = 4
