// Just enough of the game for the gas files to compile on their own.
#define GLOBAL_LIST_INIT(X, V) /datum/globals/var/list/##X; /datum/globals/proc/init_##X() { ##X = V; }
#define GLOBAL_LIST_EMPTY(X) /datum/globals/var/list/##X = list()
#define GET_TURF_PLANE_OFFSET(X) 0
#define SEND_SIGNAL(ARGS...) do_nothing()
#define CRASH(X) throw EXCEPTION(X)
#define ASSERT(COND, TEXT...) if(!(COND)) { throw EXCEPTION("assertion failed") }
#define SHOULD_BE_PURE(X)
#define SECONDS *10
#define NONE 0
#define TURF_WET_PERMAFROST 1
#define MOUSE_OPACITY_TRANSPARENT 0
#define ABOVE_GAME_PLANE 0
#define ICON_SIZE_X 32
#define ICON_SIZE_Y 32
#define SET_PLANE_W_SCALAR(ARGS...)
#define isatom(A) (isloc(A))
#define isopenturf(A) (istype(A, /turf/open))
#define isgroundlessturf(A) FALSE
#define isnoslipturf(A) FALSE

var/global/datum/globals/GLOB = new
var/global/datum/controller/air/SSair = new
var/global/datum/controller/mapping/SSmapping = new

/datum/var/abstract_type
/datum/proc/GetComponent()
/datum/controller/air/var/list/gas_reactions
/datum/controller/air/var/wait = 5
/datum/controller/mapping/var/max_plane_offset = 0
/datum/component/wet_floor/var/highest_strength
/datum/pipeline/var/list/members = list()
/datum/effect_system/fluid_spread/foam/metal/resin/halon
/obj/effect/particle_effect/fluid/foam
/obj/structure/foamedmetal
/obj/item/stack/sheet/hot_ice
/atom/movable/var/anchored
/atom/proc/Initialize()

/turf/open/proc/freeze_turf()
/turf/open/proc/water_vapor_gas_act()
/turf/open/proc/hotspot_expose()
/turf/open/proc/fire_nuclear_particle()

/proc/subtypesof(path)
	return typesof(path) - path
/proc/typecache_of_gases_with_no_overlays()
	return list()
/proc/do_nothing()
	return 0
/proc/stack_trace(text)
	throw EXCEPTION(text)
/proc/radiation_pulse(source, max_range, threshold)
/proc/visible_hallucination_pulse()
/proc/do_foam(amount, holder, location, foam_type)
