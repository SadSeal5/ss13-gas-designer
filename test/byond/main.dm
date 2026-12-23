// Runs cases.json through the gas code of the game and writes results.json, see record.js.
/world
	maxx = 1
	maxy = 1
	maxz = 1
	turf = /turf/open

/world/New()
	try
		run_cases()
	catch(var/exception/error)
		text2file("[error] ([error.file]:[error.line])", "error.txt")
	shutdown()

/proc/run_cases()
	GLOB.init_meta_gas_info()
	SSair.gas_reactions = init_gas_reactions()
	GLOB.init_electrolyzer_reactions()
	var/list/results = list()
	for(var/list/case as anything in json_decode(file2text("cases.json")))
		var/datum/gas_mixture/mix = new(case["volume"])
		mix.temperature = case["temperature"]
		for(var/list/gas as anything in case["moles"])
			mix.moles[gas_id2path(gas[1])] = gas[2]
		for(var/i in 1 to case["ticks"])
			if(case["power"])
				mix.electrolyze(case["power"], list(ELECTROLYSIS_ARGUMENT_SUPERMATTER_POWER = case["supermatter"]))
			else
				mix.react(case["turf"] ? locate(1, 1, 1) : null)
		var/list/moles = list()
		for(var/path, amount in mix.moles)
			moles += list(list(GLOB.meta_gas_info[META_GAS_ID][path], num2text(amount, 9)))
		results += list(list("moles" = moles, "temperature" = num2text(mix.temperature, 9)))
	var/list/order = list()
	for(var/datum/gas_reaction/standard/path as anything in subtypesof(/datum/gas_reaction/standard))
		order += initial(path.id)
	text2file(json_encode(list("order" = order, "results" = results)), "results.json")
