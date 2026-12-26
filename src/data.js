// Written by build.py, do not edit.
export const DATA = {
  "defines": {
    "ANTINOBLIUM_CONVERSION_DIVISOR": 90,
    "BZ_FORMATION_ENERGY": 80000,
    "CELL_VOLUME": 2500,
    "CRITICAL_POWER_PENALTY_THRESHOLD": 9000,
    "FIRE_FREON_ENERGY_CONSUMED": 300000.0,
    "FIRE_HYDROGEN_BURN_RATE_DELTA": 2,
    "FIRE_HYDROGEN_ENERGY_RELEASED": 2800000.0,
    "FIRE_MINIMUM_TEMPERATURE_TO_EXIST": 373.15,
    "FIRE_PLASMA_ENERGY_RELEASED": 3000000.0,
    "FREON_BURN_RATE_DELTA": 4,
    "FREON_LOWER_TEMPERATURE": 60,
    "FREON_MAXIMUM_BURN_TEMPERATURE": 283,
    "FREON_OXYGEN_FULLBURN": 10,
    "FREON_TERMINAL_TEMPERATURE": 20,
    "HALON_COMBUSTION_ENERGY": 2500,
    "HALON_COMBUSTION_TEMPERATURE_SCALE": 3731.5,
    "HALON_FORMATION_ENERGY": 91232.1,
    "HEALIUM_FORMATION_ENERGY": 9000,
    "HYDROGEN_OXYGEN_FULLBURN": 10,
    "MAX_DEVIATION_RATE": 1.1,
    "MAX_OUTPUT_PRESSURE": 4500,
    "MAX_TRANSFER_RATE": 200,
    "MIASTER_STERILIZATION_ENERGY": 0.002,
    "MIASTER_STERILIZATION_MAX_HUMIDITY": 0.1,
    "MIASTER_STERILIZATION_RATE_BASE": 20,
    "MIASTER_STERILIZATION_RATE_SCALE": 20,
    "MIASTER_STERILIZATION_TEMP": 443.15,
    "MINIMUM_HEAT_CAPACITY": 0.0003,
    "MINIMUM_MOLE_COUNT": 0.01,
    "MINIMUM_TEMPERATURE_FOR_SUPERCONDUCTION": 373.15,
    "MIN_DEVIATION_RATE": 0.9,
    "MIN_PROGRESS_AMOUNT": 3,
    "MOLAR_ACCURACY": 0.0001,
    "MOLES_GAS_VISIBLE": 0.25,
    "N2O_DECOMPOSITION_ENERGY": 200000,
    "N2O_DECOMPOSITION_MAX_SCALE_TEMP": 100000,
    "N2O_DECOMPOSITION_MIN_SCALE_TEMP": 0,
    "N2O_DECOMPOSITION_RATE_DIVISOR": 2,
    "N2O_DECOMPOSITION_SCALE_DIVISOR": -2500000000.0,
    "N2O_FORMATION_ENERGY": 10000,
    "NITRIUM_DECOMPOSITION_ENERGY": 30000,
    "NITRIUM_DECOMPOSITION_TEMP_DIVISOR": 2985.2,
    "NITRIUM_FORMATION_ENERGY": 100000,
    "NITRIUM_FORMATION_TEMP_DIVISOR": 2985.2,
    "NOBLIUM_FORMATION_ENERGY": 20000000.0,
    "ONE_ATMOSPHERE": 101.325,
    "OXYGEN_BURN_RATIO_BASE": 1.4,
    "PLASMA_BURN_RATE_DELTA": 9,
    "PLASMA_MINIMUM_BURN_TEMPERATURE": 373.15,
    "PLASMA_OXYGEN_FULLBURN": 10,
    "PLASMA_UPPER_TEMPERATURE": 1643.15,
    "PLUOXIUM_FORMATION_ENERGY": 250,
    "PLUOXIUM_FORMATION_MAX_RATE": 5,
    "PN_BZASE_ENERGY": 60000,
    "PN_FORMATION_ENERGY": 650,
    "PN_HYDROGEN_CONVERSION_ENERGY": 2500,
    "PN_HYDROGEN_CONVERSION_MAX_RATE": 5,
    "PN_TRITIUM_CONVERSION_ENERGY": 10000,
    "POWER_PENALTY_THRESHOLD": 5000,
    "REACTION_OPPRESSION_MIN_TEMP": 20,
    "REACTION_OPPRESSION_THRESHOLD": 5,
    "R_IDEAL_GAS_EQUATION": 8.31,
    "SUPER_SATURATION_THRESHOLD": 96,
    "T0C": 273.15,
    "T20C": 293.15,
    "TCMB": 2.7,
    "UNARY_PIPE_VOLUME": 35,
    "VOLUME_PUMP_MAX_OUTPUT_PRESSURE": 9000,
    "WATER_VAPOR_CONDENSATION_POINT": 303.15,
    "WATER_VAPOR_DEPOSITION_POINT": 200,
    "ZAUKER_DECOMPOSITION_ENERGY": 460,
    "ZAUKER_DECOMPOSITION_MAX_RATE": 20,
    "ZAUKER_FORMATION_ENERGY": 5000,
    "ZAUKER_FORMATION_TEMPERATURE_SCALE": 5e-06
  },
  "gases": {
    "o2": {
      "path": "oxygen",
      "name": "Oxygen",
      "heat": 20,
      "rarity": 900,
      "color": "#0000ff",
      "dangerous": false
    },
    "n2": {
      "path": "nitrogen",
      "name": "Nitrogen",
      "heat": 20,
      "rarity": 1000,
      "color": "#ffff00",
      "dangerous": false
    },
    "co2": {
      "path": "carbon_dioxide",
      "name": "Carbon Dioxide",
      "heat": 30,
      "rarity": 700,
      "color": "#808080",
      "dangerous": true
    },
    "plasma": {
      "path": "plasma",
      "name": "Plasma",
      "heat": 200,
      "rarity": 800,
      "color": "#ffc0cb",
      "dangerous": true
    },
    "water_vapor": {
      "path": "water_vapor",
      "name": "Water Vapor",
      "heat": 40,
      "rarity": 500,
      "color": "#b0c4de",
      "dangerous": false
    },
    "hypernoblium": {
      "path": "hypernoblium",
      "name": "Hyper-Noblium",
      "heat": 2000,
      "rarity": 50,
      "color": "#008080",
      "dangerous": false
    },
    "n2o": {
      "path": "nitrous_oxide",
      "name": "Nitrous Oxide",
      "heat": 40,
      "rarity": 600,
      "color": "#ffe4c4",
      "dangerous": true
    },
    "nitrium": {
      "path": "nitrium",
      "name": "Nitrium",
      "heat": 10,
      "rarity": 1,
      "color": "#a52a2a",
      "dangerous": true
    },
    "tritium": {
      "path": "tritium",
      "name": "Tritium",
      "heat": 10,
      "rarity": 300,
      "color": "#32cd32",
      "dangerous": true
    },
    "bz": {
      "path": "bz",
      "name": "BZ",
      "heat": 20,
      "rarity": 400,
      "color": "#9370db",
      "dangerous": true
    },
    "pluoxium": {
      "path": "pluoxium",
      "name": "Pluoxium",
      "heat": 80,
      "rarity": 200,
      "color": "#7b68ee",
      "dangerous": false
    },
    "miasma": {
      "path": "miasma",
      "name": "Miasma",
      "heat": 20,
      "rarity": 250,
      "color": "#808000",
      "dangerous": true
    },
    "freon": {
      "path": "freon",
      "name": "Freon",
      "heat": 600,
      "rarity": 10,
      "color": "#afeeee",
      "dangerous": true
    },
    "hydrogen": {
      "path": "hydrogen",
      "name": "Hydrogen",
      "heat": 15,
      "rarity": 600,
      "color": "#ffffff",
      "dangerous": true
    },
    "healium": {
      "path": "healium",
      "name": "Healium",
      "heat": 10,
      "rarity": 300,
      "color": "#fa8072",
      "dangerous": true
    },
    "proto_nitrate": {
      "path": "proto_nitrate",
      "name": "Proto-Nitrate",
      "heat": 30,
      "rarity": 200,
      "color": "#adff2f",
      "dangerous": true
    },
    "zauker": {
      "path": "zauker",
      "name": "Zauker",
      "heat": 350,
      "rarity": 1,
      "color": "#006400",
      "dangerous": true
    },
    "halon": {
      "path": "halon",
      "name": "Halon",
      "heat": 175,
      "rarity": 300,
      "color": "#800080",
      "dangerous": true
    },
    "helium": {
      "path": "helium",
      "name": "Helium",
      "heat": 15,
      "rarity": 50,
      "color": "#f0f8ff",
      "dangerous": false
    },
    "antinoblium": {
      "path": "antinoblium",
      "name": "Anti-Noblium",
      "heat": 1,
      "rarity": 1,
      "color": "#800000",
      "dangerous": true
    }
  },
  "reactions": {
    "vapor": {
      "path": "water_vapor",
      "name": "Water Vapor Condensation",
      "priority": 3,
      "key": "water_vapor",
      "needs": {
        "water_vapor": 0.25
      },
      "min": null,
      "max": 303.15
    },
    "sterilization": {
      "path": "miaster",
      "name": "Dry Heat Sterilization",
      "priority": 3,
      "key": "miasma",
      "needs": {
        "miasma": 0.01
      },
      "min": 443.15,
      "max": null
    },
    "plasmafire": {
      "path": "plasmafire",
      "name": "Plasma Combustion",
      "priority": 4,
      "key": "plasma",
      "needs": {
        "plasma": 0.01,
        "o2": 0.01
      },
      "min": 373.15,
      "max": null
    },
    "h2fire": {
      "path": "h2fire",
      "name": "Hydrogen Combustion",
      "priority": 4,
      "key": "hydrogen",
      "needs": {
        "hydrogen": 0.01,
        "o2": 0.01
      },
      "min": 373.15,
      "max": null
    },
    "tritfire": {
      "path": "tritfire",
      "name": "Tritium Combustion",
      "priority": 4,
      "key": "tritium",
      "needs": {
        "tritium": 0.01,
        "o2": 0.01
      },
      "min": 373.15,
      "max": null
    },
    "freonfire": {
      "path": "freonfire",
      "name": "Freon Combustion",
      "priority": 4,
      "key": "freon",
      "needs": {
        "o2": 0.01,
        "freon": 0.01
      },
      "min": 20,
      "max": 283
    },
    "nitrousformation": {
      "path": "nitrousformation",
      "name": "Nitrous Oxide Formation",
      "priority": 2,
      "key": "bz",
      "needs": {
        "o2": 10,
        "n2": 20,
        "bz": 5
      },
      "min": 200,
      "max": 250
    },
    "nitrous_decomp": {
      "path": "nitrous_decomp",
      "name": "Nitrous Oxide Decomposition",
      "priority": 3,
      "key": "n2o",
      "needs": {
        "n2o": 0.02
      },
      "min": 1400,
      "max": 100000
    },
    "bzformation": {
      "path": "bzformation",
      "name": "BZ Gas Formation",
      "priority": 2,
      "key": "n2o",
      "needs": {
        "n2o": 10,
        "plasma": 10
      },
      "min": null,
      "max": 313.15
    },
    "pluox_formation": {
      "path": "pluox_formation",
      "name": "Pluoxium Formation",
      "priority": 2,
      "key": "tritium",
      "needs": {
        "co2": 0.01,
        "o2": 0.01,
        "tritium": 0.01
      },
      "min": 50,
      "max": 273.15
    },
    "nitrium_formation": {
      "path": "nitrium_formation",
      "name": "Nitrium Formation",
      "priority": 2,
      "key": "tritium",
      "needs": {
        "tritium": 20,
        "n2": 10,
        "bz": 5
      },
      "min": 1500,
      "max": null
    },
    "nitrium_decomp": {
      "path": "nitrium_decomposition",
      "name": "Nitrium Decomposition",
      "priority": 1,
      "key": "nitrium",
      "needs": {
        "o2": 0.01,
        "nitrium": 0.01
      },
      "min": null,
      "max": 343.15
    },
    "freonformation": {
      "path": "freonformation",
      "name": "Freon Formation",
      "priority": 2,
      "key": "bz",
      "needs": {
        "plasma": 0.06,
        "co2": 0.03,
        "bz": 0.01
      },
      "min": 473.15,
      "max": null
    },
    "nobformation": {
      "path": "nobliumformation",
      "name": "Hyper-Noblium Condensation",
      "priority": 2,
      "key": "tritium",
      "needs": {
        "n2": 10,
        "tritium": 5
      },
      "min": 2.7,
      "max": 15
    },
    "halon_o2removal": {
      "path": "halon_o2removal",
      "name": "Halon Oxygen Absorption",
      "priority": 1,
      "key": "halon",
      "needs": {
        "halon": 0.01,
        "o2": 0.01
      },
      "min": 343.15,
      "max": null
    },
    "healium_formation": {
      "path": "healium_formation",
      "name": "Healium Formation",
      "priority": 2,
      "key": "freon",
      "needs": {
        "bz": 0.01,
        "freon": 0.01
      },
      "min": 25,
      "max": 300
    },
    "zauker_formation": {
      "path": "zauker_formation",
      "name": "Zauker Formation",
      "priority": 2,
      "key": "nitrium",
      "needs": {
        "hypernoblium": 0.01,
        "nitrium": 0.01
      },
      "min": 50000,
      "max": 75000
    },
    "zauker_decomp": {
      "path": "zauker_decomp",
      "name": "Zauker Decomposition",
      "priority": 3,
      "key": "zauker",
      "needs": {
        "n2": 0.01,
        "zauker": 0.01
      },
      "min": null,
      "max": null
    },
    "proto_nitrate_formation": {
      "path": "proto_nitrate_formation",
      "name": "Proto-Nitrate Formation",
      "priority": 2,
      "key": "pluoxium",
      "needs": {
        "pluoxium": 0.01,
        "hydrogen": 0.01
      },
      "min": 5000,
      "max": 10000
    },
    "proto_nitrate_hydrogen_response": {
      "path": "proto_nitrate_hydrogen_response",
      "name": "Proto-Nitrate Hydrogen Response",
      "priority": 1,
      "key": "proto_nitrate",
      "needs": {
        "proto_nitrate": 0.01,
        "hydrogen": 150
      },
      "min": null,
      "max": null
    },
    "proto_nitrate_tritium_response": {
      "path": "proto_nitrate_tritium_response",
      "name": "Proto-Nitrate Tritium Response",
      "priority": 1,
      "key": "proto_nitrate",
      "needs": {
        "proto_nitrate": 0.01,
        "tritium": 0.01
      },
      "min": 150,
      "max": 340
    },
    "proto_nitrate_bz_response": {
      "path": "proto_nitrate_bz_response",
      "name": "Proto-Nitrate BZ Response",
      "priority": 1,
      "key": "proto_nitrate",
      "needs": {
        "proto_nitrate": 0.01,
        "bz": 0.01
      },
      "min": 260,
      "max": 280
    },
    "antinoblium_replication": {
      "path": "antinoblium_replication",
      "name": "Anti-Noblium Replication",
      "priority": 2,
      "key": "antinoblium",
      "needs": {
        "antinoblium": 0.25
      },
      "min": 20,
      "max": null
    }
  },
  "recipes": {
    "hyper_crystalium": {
      "name": "Hyper-Noblium Crystal",
      "min": 3,
      "max": 250,
      "energy": -250000,
      "needs": {
        "o2": 1000,
        "hypernoblium": 85
      },
      "product": "/obj/item/hypernoblium_crystal",
      "amount": 1
    },
    "metal_h": {
      "name": "Metallic Hydrogen",
      "min": 50000,
      "max": 150000,
      "energy": -2500000,
      "needs": {
        "hydrogen": 300,
        "bz": 50
      },
      "product": "/obj/item/stack/sheet/mineral/metal_hydrogen",
      "amount": 1
    },
    "healium_g": {
      "name": "Healium Crystal",
      "min": 200,
      "max": 400,
      "energy": -2000000,
      "needs": {
        "healium": 100,
        "o2": 120,
        "plasma": 50
      },
      "product": "/obj/item/grenade/gas_crystal/healium_crystal",
      "amount": 1
    },
    "proto_nitrate_g": {
      "name": "Proto-Nitrate Crystal",
      "min": 200,
      "max": 400,
      "energy": 1500000,
      "needs": {
        "proto_nitrate": 100,
        "n2": 80,
        "o2": 80
      },
      "product": "/obj/item/grenade/gas_crystal/proto_nitrate_crystal",
      "amount": 1
    },
    "hot_ice": {
      "name": "Hot Ice",
      "min": 15,
      "max": 35,
      "energy": -3000000,
      "needs": {
        "freon": 60,
        "plasma": 160,
        "o2": 80
      },
      "product": "/obj/item/stack/sheet/hot_ice",
      "amount": 1
    },
    "ammonia_crystal": {
      "name": "Ammonia Crystal",
      "min": 200,
      "max": 240,
      "energy": 950000,
      "needs": {
        "hydrogen": 50,
        "n2": 40
      },
      "product": "/obj/item/stack/ammonia_crystals",
      "amount": 2
    },
    "crystal_shard": {
      "name": "Supermatter Crystal Shard",
      "min": 10,
      "max": 20,
      "energy": 3500000,
      "needs": {
        "hypernoblium": 250,
        "antinoblium": 250,
        "bz": 200,
        "plasma": 5000,
        "o2": 4500
      },
      "product": "/obj/machinery/power/supermatter_crystal/shard",
      "amount": 1
    },
    "n2o_crystal": {
      "name": "Nitrous Oxide Crystal",
      "min": 50,
      "max": 350,
      "energy": 3500000,
      "needs": {
        "n2o": 150,
        "bz": 30
      },
      "product": "/obj/item/grenade/gas_crystal/nitrous_oxide_crystal",
      "amount": 1
    },
    "diamond": {
      "name": "Diamond",
      "min": 10000,
      "max": 30000,
      "energy": 9500000,
      "needs": {
        "co2": 1500
      },
      "product": "/obj/item/stack/sheet/mineral/diamond",
      "amount": 1
    },
    "plasma_sheet": {
      "name": "Solidified Plasma",
      "min": 10,
      "max": 20,
      "energy": 3500000,
      "needs": {
        "plasma": 450
      },
      "product": "/obj/item/stack/sheet/mineral/plasma",
      "amount": 1
    },
    "crystal_cell": {
      "name": "Crystal Cell",
      "min": 50,
      "max": 90,
      "energy": -800000,
      "needs": {
        "plasma": 800,
        "helium": 100,
        "bz": 50
      },
      "product": "/obj/item/stock_parts/power_store/cell/crystal_cell",
      "amount": 1
    },
    "zaukerite": {
      "name": "Solidified Zauker",
      "min": 5,
      "max": 20,
      "energy": 2900000,
      "needs": {
        "antinoblium": 5,
        "zauker": 20,
        "bz": 7.5
      },
      "product": "/obj/item/stack/sheet/mineral/zaukerite",
      "amount": 2
    },
    "fuel_basic": {
      "name": "Standard Fuel Pellet",
      "min": 2.7,
      "max": null,
      "energy": -6000000,
      "needs": {
        "o2": 50,
        "plasma": 100
      },
      "product": "/obj/item/fuel_pellet",
      "amount": 1
    },
    "fuel_advanced": {
      "name": "Advanced Fuel Pellet",
      "min": 2.7,
      "max": null,
      "energy": -6000000,
      "needs": {
        "tritium": 100,
        "hydrogen": 100
      },
      "product": "/obj/item/fuel_pellet/advanced",
      "amount": 1
    },
    "fuel_exotic": {
      "name": "Exotic Fuel Pellet",
      "min": 2.7,
      "max": null,
      "energy": -6000000,
      "needs": {
        "hypernoblium": 100,
        "nitrium": 100
      },
      "product": "/obj/item/fuel_pellet/exotic",
      "amount": 1
    },
    "crystal_foam": {
      "name": "Foam Crystal",
      "min": 2.7,
      "max": null,
      "energy": 140000,
      "needs": {
        "co2": 150,
        "n2o": 100,
        "water_vapor": 25
      },
      "product": "/obj/item/grenade/gas_crystal/crystal_foam",
      "amount": 1
    },
    "crystallized_nitrium": {
      "name": "Nitrium Crystal",
      "min": 10,
      "max": 25,
      "energy": -45000,
      "needs": {
        "nitrium": 150,
        "o2": 70,
        "bz": 50
      },
      "product": "/obj/item/nitrium_crystal",
      "amount": 1
    }
  },
  "fuels": {
    "plasma_o2_fuel": {
      "name": "Plasma + Oxygen fuel",
      "heat": 0.1,
      "maxTemperature": 0.6,
      "consumption": 3.3,
      "production": 1.4,
      "fuel": [
        "plasma",
        "o2"
      ],
      "primary": [
        "co2",
        "water_vapor"
      ],
      "tiers": [
        "co2",
        "water_vapor",
        "freon",
        "n2o",
        "pluoxium",
        "halon"
      ]
    },
    "h2_o2_fuel": {
      "name": "Hydrogen + Oxygen fuel",
      "heat": 0.6,
      "maxTemperature": 0.75,
      "consumption": 1.1,
      "production": 0.9,
      "fuel": [
        "hydrogen",
        "o2"
      ],
      "primary": [
        "helium",
        "n2"
      ],
      "tiers": [
        "helium",
        "plasma",
        "o2",
        "n2",
        "bz",
        "hypernoblium"
      ]
    },
    "t2_o2_fuel": {
      "name": "Tritium + Oxygen fuel",
      "heat": 0.5,
      "maxTemperature": 0.8,
      "consumption": 1.2,
      "production": 0.8,
      "fuel": [
        "tritium",
        "o2"
      ],
      "primary": [
        "helium",
        "pluoxium"
      ],
      "tiers": [
        "helium",
        "plasma",
        "o2",
        "n2",
        "bz",
        "hypernoblium"
      ]
    },
    "h2_t2_fuel": {
      "name": "Hydrogen + Tritium fuel",
      "heat": 1,
      "maxTemperature": 0.85,
      "consumption": 1,
      "production": 1,
      "fuel": [
        "hydrogen",
        "tritium"
      ],
      "primary": [
        "helium"
      ],
      "tiers": [
        "helium",
        "plasma",
        "o2",
        "n2",
        "bz",
        "hypernoblium"
      ]
    },
    "hypernob_hydrogen_fuel": {
      "name": "Hyper-Noblium + Hydrogen fuel",
      "heat": 2.2,
      "maxTemperature": 0.9,
      "consumption": 0.55,
      "production": 1.4,
      "fuel": [
        "hypernoblium",
        "hydrogen"
      ],
      "primary": [
        "antinoblium"
      ],
      "tiers": [
        "antinoblium",
        "helium",
        "proto_nitrate",
        "zauker",
        "healium",
        "miasma"
      ]
    },
    "hypernob_trit_fuel": {
      "name": "Hyper-Noblium + Tritium fuel",
      "heat": 2.5,
      "maxTemperature": 0.95,
      "consumption": 0.45,
      "production": 1.7,
      "fuel": [
        "hypernoblium",
        "tritium"
      ],
      "primary": [
        "antinoblium"
      ],
      "tiers": [
        "antinoblium",
        "helium",
        "proto_nitrate",
        "zauker",
        "healium",
        "miasma"
      ]
    },
    "hypernob_antinob_fuel": {
      "name": "Hyper-Noblium + Anti-Noblium fuel",
      "heat": 3.5,
      "maxTemperature": 1,
      "consumption": 0.01,
      "production": 3,
      "fuel": [
        "hypernoblium",
        "antinoblium"
      ],
      "primary": [
        "helium"
      ],
      "tiers": [
        "plasma",
        "o2",
        "n2",
        "proto_nitrate",
        "nitrium",
        "miasma"
      ]
    }
  },
  "tankMoles": {
    "n2o": 6000.0,
    "co2": 50000.0,
    "plasma": 70000.0,
    "o2": 100000.0,
    "n2": 100000.0
  },
  "thermomachine": {
    "heating": 140,
    "cooling": 170
  }
};
