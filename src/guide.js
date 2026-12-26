// What the player reads: every text is a pair [Turkish, English].
import { DATA } from './data.js';
import { MIXER_LIMIT, layoutFor } from './rigs.js';
import { CANISTER_MOLES } from './setups.js';

const n = (value) => String(Math.round(value));
export const nameOf = (gas) => DATA.gases[gas].name;
const SHORT = {
  n2o: 'N2O',
  co2: 'CO2',
  hypernoblium: 'Hyper-Nob',
};
/** A name that fits on a tile. */
const shortOf = (gas) => SHORT[gas] ?? nameOf(gas);
const both = (text) => [text, text];

/** "45 sn", "3 dk", "1 sa 5 dk" */
export function timeText(seconds) {
  if (seconds < 90) return [`${n(seconds)} sn`, `${n(seconds)} s`];
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return [`${minutes} dk`, `${minutes} min`];
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [`${h} sa ${m} dk`, `${h} h ${m} min`];
}

export const SETUP_TEXT = {
  ghetto: {
    name: ['Ghetto gas', 'Ghetto gas'],
    size: ['1 karo reaktör', '1 tile reactor'],
    about: [
      'Reaksiyon tek karodaki bir canister\'ın içinde olur. Oda, duvar ve yere döşenen scrubber yok; gazı borudan Portable Pipe Scrubber makineleri çeker. Her gaz aynı düzenekte sırayla yapılır, arada borular temizlenir.',
      'The reaction happens inside a canister on a single tile. No room, no walls and no scrubbers in the floor: Portable Pipe Scrubber machines pull the gas out of the pipe. Every gas is made in the same rig, one after another, and the pipes are cleaned in between.',
    ],
  },
  expert: {
    name: ['Uzman', 'Expert'],
    size: ['3 karo oda', '3 tile chamber'],
    about: [
      'Holofan\'larla çevrili 3 karoluk tek oda her gaza yeter. Tritium içinde yanar; diğer gazlarda vana açılır, oda ve borular bir halka olur. Ürünü scrubber\'lar süzer. Her gazdan önce borular temizlenir.',
      'One chamber of 3 tiles with holofans around it is enough for every gas. Tritium burns in it; for the other gases a valve makes a ring of the chamber and the pipes. The scrubbers pick out the product. The pipes are cleaned before every gas.',
    ],
  },
  pro: {
    name: ['Professional Atmosian', 'Professional Atmosian'],
    size: ['3×3 odalar + mor hatlar', '3×3 chambers + purple lines'],
    about: [
      'Tritium ve BZ için birer 3×3 holofan odası, diğer her gaz için istasyondaki gibi thermomachine\'li mor bir hat. Kurulum aşamadan aşamaya değişmez: bütün istasyonlar bir kez kurulur ve aynı anda çalışır. Her gazın kendi boruları olduğu için eski gaz karışmaz.',
      'A 3×3 holofan chamber each for tritium and BZ, and for every other gas a purple line with a thermomachine like on the station. Nothing is rebuilt between the stages: all stations are built once and run at the same time. Every gas has pipes of its own, so no old gas gets into it.',
    ],
  },
};

/** The rigs that have to be built. The canister of the ghetto rig is taken off for tritium. */
const drawingOf = (rig) => (rig === 'ghettoBurn' ? 'ghetto' : rig);
/** A chamber whose pipes can be a ring. */
const isRing = (rig) => rig.startsWith('chamber');
const isChamber = (rig) => isRing(rig) || rig.startsWith('burn');
const isLine = (rig) => rig.startsWith('line');
const isGhetto = (rig) => rig.startsWith('ghetto');

export function stageTitle(stage) {
  return stage.gas === 'mix' ? ['Karışım', 'Mix'] : both(nameOf(stage.gas));
}

export function rigName(rig, stages = []) {
  if (isGhetto(rig)) return ['Ghetto düzeneği', 'Ghetto rig'];
  if (rig === 'chamber3') return ['3 karoluk holofan odası', '3 tile holofan chamber'];
  if (rig === 'chamber9') return ['3×3 BZ odası', '3×3 BZ chamber'];
  if (rig === 'burn9') return ['3×3 tritium odası', '3×3 tritium chamber'];
  if (rig.startsWith('mixing')) return ['Karıştırma hattı', 'Mixing line'];
  const gases = stages.map((stage) => nameOf(stage.gas)).join(', ');
  return [`Mor hat (${gases})`, `Purple line (${gases})`];
}

/* ---------- the plan of one stage ---------- */

const DOCKS = 'ABCDEFG';
/** The gas in the canister on a connector, `waste` for leftovers, or null if it stays empty in this stage. */
export function gasAt(item, stage) {
  if (item.dock === 'product') return stage.gas;
  if (item.dock === 'waste') return 'waste';
  const i = DOCKS.indexOf(item.dock);
  if (stage.gas === 'mix') return stage.gases[i];
  return stage.fill.flatMap(({ gases }) => gases)[i] ?? null;
}

const fillOf = (stage, dock) => stage.fill?.find((step) => step.dock === dock);
/** The temperatures the thermomachine on the main pipe is set to, in the order of the stage. */
const heats = (stage) => [
  ...new Set((stage.heat ?? []).filter((heat) => heat !== null)),
];

/** Things that stand there but have nothing to do in this stage. */
export function isIdle(item, stage) {
  const { kind, job, dock, holds } = item;
  if (stage.gas === 'mix') return false;
  if (holds === 'reactor') return stage.rig === 'ghettoBurn';
  if (dock) return !gasAt(item, stage);
  if (kind === 'pump' && 'CD'.includes(job)) return !fillOf(stage, job);
  if (kind === 'volume') return !stage.flow;
  if (['igniter', 'switch'].includes(kind))
    return !stage.flow && !stage.phases.includes('spark');
  return false;
}

/** The few words on the map. */
export function labelOf(item, stage) {
  const { kind, job, dock, holds } = item;
  if (isIdle(item, stage)) return null;
  if (dock) {
    const gas = gasAt(item, stage);
    if (gas === 'waste') return ['Artık', 'Leftovers'];
    if (gas === 'mix') return ['Karışım', 'Mix'];
    return both(shortOf(gas));
  }
  if (holds === 'reactor') return ['Reaktör', 'Reactor'];
  if (holds === 'bench') return ['Boşaltma', 'Unload'];
  if (holds === 'scrubber')
    return job === 'product' ? both(shortOf(stage.gas)) : ['Artık', 'Leftovers'];
  if (kind === 'mixer') {
    if (stage.gas === 'mix') return both(stage.mixers[Number(job) - 1].join('/'));
    return both((stage.flow?.percent ?? stage.fill[0].percent).join('/'));
  }
  if (kind === 'pump' && fillOf(stage, job))
    return both(`${fillOf(stage, job).kpa} kPa`);
  if (kind === 'thermo')
    return both(
      job || !heats(stage).length
        ? '293 K'
        : `${heats(stage).map(n).join('→')} K`,
    );
  if (kind === 'volume' || kind === 'injector')
    return both(`${stage.flow?.rate ?? 200} L/s`);
  if (kind === 'filter') return both(shortOf(stage.gas));
  if (kind === 'scrubber')
    return job === 'product' ? both(shortOf(stage.gas)) : both('H2O + CO2');
  return null;
}

/** What a click on a thing shows. */
export function itemInfo(item, stage) {
  const { kind, job, dock, holds } = item;
  const idle = isIdle(item, stage);
  const info = (name, ...lines) => ({
    name,
    lines: idle
      ? [['Bu aşamada kullanılmıyor.', 'Not used in this stage.']]
      : lines,
  });
  if (kind === 'pipe') {
    const names = {
      main: ['Ana boru', 'Main pipe'],
      mix: ['Mixer borusu', 'Mixer pipe'],
      product: ['Ürün borusu', 'Product pipe'],
      waste: ['Artık borusu', 'Leftover pipe'],
    };
    return info(names[item.net], [
      'Haritadaki renge boya. Farklı renkteki borular yan yana dursa da birleşmez.',
      'Paint it in the colour of the map: pipes of different colours do not join, even next to each other.',
    ]);
  }
  if (dock) {
    const gas = gasAt(item, stage);
    const title = gas
      ? gas === 'waste'
        ? ['Artık canister\'ı', 'Leftover canister']
        : gas === 'mix'
          ? ['Karışım canister\'ı', 'Mix canister']
          : [`${nameOf(gas)} canister'ı`, `${nameOf(gas)} canister`]
      : both('Connector');
    return info(
      title,
      ...(gas && DOCKS.includes(dock)
        ? []
        : [['Boş bir canister koy.', 'Put an empty canister here.']]),
      [
        'Connector\'ın üstüne sürükle ve wrench ile sabitle. Kendi vanasını açma, gaz connector\'dan geçer.',
        'Drag it onto the connector and wrench it down. Leave its own valve closed, the gas goes through the connector.',
      ],
    );
  }
  if (holds === 'reactor')
    return info(['Reaktör canister\'ı', 'Reactor canister'], [
      'Boş bir canister. Reaksiyon bunun içinde olur; 10.000 K\'e kadar dayanır.',
      'An empty canister. The reaction happens in here, it survives up to 10,000 K.',
    ], [
      'Tritium yakarken sök, diğer gazlarda takılı kalsın.',
      'Take it off to burn tritium, leave it on for every other gas.',
    ]);
  if (holds === 'scrubber')
    return info(both('Portable Pipe Scrubber'), job === 'product'
      ? [`Filtre: sadece ${nameOf(stage.gas)}.`, `Filter: only ${nameOf(stage.gas)}.`]
      : stage.gas === 'tritium'
        ? ['Filtre: Water Vapor ve Carbon Dioxide.', 'Filter: Water Vapor and Carbon Dioxide.']
        : [`Filtre: ${nameOf(stage.gas)} dışındaki her şey.`, `Filter: everything but ${nameOf(stage.gas)}.`],
    [
      'İç tankı 2533 kPa\'da dolar. Doluysa boşaltma connector\'ına taşı, yönünü dışarı çevir, gaz yanındaki canister\'a geçer.',
      'Its own tank is full at 2533 kPa. Carry it to the unload connector then and switch its direction to out: the gas goes into the canister next to it.',
    ], [
      'Normal Portable Air Scrubber burada olmaz: borudan değil havadan çeker ve ateşte yaklaşık 16 saniyede kırılır.',
      'A normal Portable Air Scrubber does not work here: it takes gas from the air, not from a pipe, and breaks in a fire after about 16 seconds.',
    ]);
  if (holds === 'bench')
    return info(['Boşaltma connector\'ı', 'Unload connector'], [
      'Dolu Pipe Scrubber\'ı buraya wrench\'le, yönünü dışarı çevir ve aç.',
      'Wrench a full Pipe Scrubber down here, switch its direction to out and turn it on.',
    ]);
  switch (kind) {
    case 'mixer': {
      const [a, b] =
        stage.gas === 'mix' ? stage.mixers[Number(job) - 1] : stage.fill[0].percent;
      const { flow } = stage;
      const kpa =
        flow && isChamber(stage.rig) ? flow.fill : (stage.fill?.[0].kpa ?? stage.kpa);
      const lines = [
        [
          `Node 1 (arkadan gelen): %${a}, Node 2 (yandan gelen): %${b}, ${kpa} kPa`,
          `Node 1 (from behind): ${a}%, Node 2 (from the side): ${b}%, ${kpa} kPa`,
        ],
      ];
      if (flow)
        lines.push([
          `Yakarken: %${flow.percent[0]} ve %${flow.percent[1]}, ${flow.mixer} kPa`,
          `While burning: ${flow.percent[0]}% and ${flow.percent[1]}%, ${flow.mixer} kPa`,
        ]);
      return info(both('Gas mixer'), ...lines);
    }
    case 'pump':
      return job === 'product'
        ? info(both('Pressure pump'), [
            `${MIXER_LIMIT} kPa: sarı hattaki ${nameOf(stage.gas)} gazını canister'a basar.`,
            `${MIXER_LIMIT} kPa: pushes the ${nameOf(stage.gas)} from the yellow line into the canister.`,
          ])
        : info(both('Pressure pump'), [
            `Hedef: ${fillOf(stage, job)?.kpa} kPa. Ulaşınca kapat.`,
            `Target: ${fillOf(stage, job)?.kpa} kPa. Turn it off once it is there.`,
          ]);
    case 'volume':
      return info(both('Volume pump'), [
        `${stage.flow?.rate} L/s. Sadece tritium yakarken çalışır.`,
        `${stage.flow?.rate} L/s. Only runs while tritium burns.`,
      ]);
    case 'valve':
      if (job === 'ring')
        return info(both('Manual valve'), stage.flow
          ? ['Tritium yakarken kapalı: mor ve sarı hat ayrı kalır.', 'Closed while tritium burns: the purple and the yellow line stay apart.']
          : ['Açıkken mor ve sarı hat birleşir, oda ile thermomachine arasında bir halka olur. Ürünü çekerken kapat.', 'While it is open the purple and the yellow line are one ring between the chamber and the thermomachine. Close it to take the product out.']);
      return info(both('Manual valve'), stage.flow
        ? ['Oksijeni doldururken açık, yakarken kapalı.', 'Open to fill in the oxygen, closed while it burns.']
        : ['Açık kalsın: mixer borusu reaktörün parçasıdır, içinde eski gaz kalmaz.', 'Leave it open: the mixer pipe is a part of the reactor, so no old gas stays in it.']);
    case 'thermo':
      return info(both('Thermomachine'), job || !heats(stage).length
        ? ['293 K ve açık: sıcak gazı canister\'dan önce soğutur.', '293 K and on: cools the hot gas before the canister.']
        : [`Sırayla: ${heats(stage).map(n).join(' K, ')} K`, `In this order: ${heats(stage).map(n).join(' K, ')} K`], [
        'Alt-click sıcaklık aralığını, Ctrl-click açma kapamayı değiştirir. Port\'u boruya bakmalı: panel açıkken wrench ile döner.',
        'Alt-click changes the temperature range, Ctrl-click turns it on and off. Its port has to face the pipe: a wrench turns it while the panel is open.',
      ]);
    case 'filter':
      return info(both('Gas filter'), [
        `${nameOf(stage.gas)} seç, ${MIXER_LIMIT} kPa. Reaksiyon bitene kadar kapalı.`,
        `Select ${nameOf(stage.gas)}, ${MIXER_LIMIT} kPa. Keep it off until the reaction is over.`,
      ]);
    case 'meter':
      return info(both('Gas meter'), [
        'Borunun üstüne konur; basıncını ve sıcaklığını uzaktan bakınca gösterir.',
        'Sits on the pipe; look at it to see the pressure and temperature inside.',
      ]);
    case 'injector':
      return info(both('Air injector'), stage.flow
        ? [
            `Oksijeni doldururken 200 L/s, yakarken ${stage.flow.rate} L/s.`,
            `200 L/s to fill in the oxygen, ${stage.flow.rate} L/s while it burns.`,
          ]
        : ['200 L/s: borudaki gazı odaya basar.', '200 L/s: pushes the gas from the pipe into the chamber.']);
    case 'scrubber':
      return info(both('Vent scrubber'), job === 'product'
        ? [`Ürünü çekerken: Scrubbing, sadece ${nameOf(stage.gas)}, Expanded range.`, `To take the product out: scrubbing, only ${nameOf(stage.gas)}, expanded range.`]
        : ['Water Vapor ve Carbon Dioxide, Expanded range.', 'Water Vapor and Carbon Dioxide, expanded range.'], [
        'Air alarm\'dan ayarlanır.',
        'You set it at the air alarm.',
      ]);
    case 'igniter':
      return info(both('Igniter'), [
        'Multitool ile bir ID ver, düğmeyle aynı olsun. Alev alınca kapat.',
        'Give it an ID with a multitool, the same as on the switch. Turn it off once the gas burns.',
      ]);
    case 'switch':
      return info(both('Ignition switch'), [
        'Odanın dışından igniter\'ı açıp kapatır. ID\'si igniter ile aynı olmalı.',
        'Turns the igniter on and off from outside. It needs the ID of the igniter.',
      ]);
    case 'sensor':
      return info(both('Air sensor'), [
        'Multitool ile önce buna, sonra air alarm\'a tıkla: alarm artık odanın içini gösterir.',
        'Click this and then the air alarm with a multitool: the alarm shows the inside of the chamber then.',
      ]);
    case 'alarm':
      return info(both('Air alarm'), [
        'Odanın basıncını, sıcaklığını ve gazlarını gösterir, scrubber\'ları buradan ayarlarsın.',
        'Shows pressure, temperature and gases of the chamber. The scrubbers are set here.',
      ]);
    case 'holofan':
      return info(both('ATMOS holofan'), [
        'Gazı tutar, ışığı ve insanı geçirir. Projektörü sağ tıklayınca (elindeyken) 40 saniye neredeyse şeffaf olur. Bir projektör en fazla 6 tane tutar.',
        'Holds the gas, lets light and people through. Right-click the projector in your hand to make them nearly clear for 40 seconds. One projector keeps 6 of them at most.',
      ], [
        'Isıyı tutmaz: içeride ateş yanacaksa bu karo vakum olmalı, yoksa dışarıdaki hava ısınır. Köşelere gerek yok.',
        'It does not hold heat: with a fire inside this tile has to be a vacuum, or the air outside gets hot. The corners need none.',
      ]);
    case 'wall':
      return info(both('Reinforced wall'), [
        'Air alarm ve düğme duvara asılır, bu yüzden iki köşede birer duvar var. Odanın yanında zaten duvar varsa onu kullan.',
        'An air alarm and a button hang on walls, that is why there is one at two corners. If there is a wall next to the chamber anyway, use that.',
      ]);
    default:
      return info(both('Reinforced floor'), [
        'Plating\'e 2 rods ile yapılır, sıcağa dayanır.',
        'Made with 2 rods on plating, stands the heat.',
      ]);
  }
}

/* ---------- running it ---------- */

const over = (stage, phase) => {
  const at = stage.phases.indexOf(phase);
  return timeText(stage.seconds[at]);
};

/** What to do in one stage, in order. */
export function runSteps(stage) {
  if (stage.gas === 'mix') return mixSteps(stage);
  if (stage.gas === 'tritium') return burnSteps(stage);
  const ghetto = isGhetto(stage.rig);
  const ring = isRing(stage.rig);
  const gas = nameOf(stage.gas);
  const [first, ...rest] = stage.fill;
  const [a, b] = first.gases.map(nameOf);
  const steps = rinseSteps(stage);
  steps.push(
    ghetto
      ? [
          `Reaktör canister'ı takılı olsun. Vanayı aç, mixer: ${a} %${first.percent[0]}, ${b} %${first.percent[1]}, ${first.kpa} kPa. Reaktör ${first.kpa} kPa olunca mixer'ı kapat, vana açık kalsın.`,
          `Have the reactor canister on. Open the valve, mixer: ${a} ${first.percent[0]}%, ${b} ${first.percent[1]}%, ${first.kpa} kPa. Turn the mixer off when the reactor is at ${first.kpa} kPa, leave the valve open.`,
        ]
      : [
          `${ring ? 'Vana açık; injector, scrubber\'lar ve ürün pompası kapalı. ' : ''}Mixer: ${a} %${first.percent[0]}, ${b} %${first.percent[1]}, ${first.kpa} kPa. Meter ${first.kpa} kPa gösterince mixer'ı kapat.`,
          `${ring ? 'Valve open; injector, scrubbers and product pump off. ' : ''}Mixer: ${a} ${first.percent[0]}%, ${b} ${first.percent[1]}%, ${first.kpa} kPa. Turn the mixer off when the meter shows ${first.kpa} kPa.`,
        ],
  );
  for (const { gases, kpa } of rest)
    steps.push([
      `${nameOf(gases[0])} pompasını ${kpa} kPa yap ve aç, ulaşınca kapat.`,
      `Set the ${nameOf(gases[0])} pump to ${kpa} kPa, turn it on, and off again once it is there.`,
    ]);
  if (stage.goesRound)
    steps.push([
      'Injector: 200 L/s, aç. Air alarm\'dan scrubber\'ları Siphon ve Expanded range yap: gaz artık oda ile thermomachine arasında döner.',
      'Injector: 200 L/s, turn it on. At the air alarm set the scrubbers to siphon and expanded range: the gas goes round between the chamber and the thermomachine now.',
    ]);
  stage.phases.forEach((phase, i) => {
    const kelvin = stage.heat[i] ? n(stage.heat[i]) : '';
    const [tr, en] = over(stage, phase);
    const hot = n(stage.maxTemperature);
    if (phase === 'light')
      steps.push([
        `Thermomachine: ${kelvin} K, aç. Yaklaşık ${tr} sonra tritium kendiliğinden alev alır.`,
        `Thermomachine: ${kelvin} K, turn it on. The tritium lights by itself after about ${en}.`,
      ]);
    else if (phase === 'spark')
      steps.push([
        'Düğmeyle igniter\'ı aç, oda alev alınca kapat.',
        'Turn the igniter on with the button, and off once the chamber burns.',
      ]);
    else if (phase === 'burn' && ring)
      steps.push([
        `Thermomachine kapalı kalsın. Gaz ${hot} K'e kadar çıkar ve yaklaşık ${tr} içinde Nitrium olur.`,
        `Leave the thermomachine off. The gas gets up to ${hot} K and turns into Nitrium in about ${en}.`,
      ]);
    else if (phase === 'blow')
      steps.push([
        `${stage.goesRound ? 'Scrubber\'ları kapat, injector açık kalsın' : 'Injector: 200 L/s, aç'}. Meter 0 kPa'ya inince (yaklaşık ${tr}) vanayı kapat.`,
        `${stage.goesRound ? 'Turn the scrubbers off, leave the injector on' : 'Injector: 200 L/s, turn it on'}. Close the valve when the meter is down to 0 kPa (about ${en}).`,
      ]);
    else if (phase === 'burn')
      steps.push([
        `Alev alınca thermomachine'i kapat. Gaz ${hot} K'e kadar çıkar ve yaklaşık ${tr} içinde Nitrium olur.`,
        `Turn the thermomachine off when it burns. The gas gets up to ${hot} K and turns into Nitrium in about ${en}.`,
      ]);
    else if (phase === 'settle')
      steps.push([
        `Thermomachine: ${kelvin} K, aç ve 450 K'in altını bekle (yaklaşık ${tr}). 343 K'in altına indirme, oksijen varken Nitrium bozulur.`,
        `Thermomachine: ${kelvin} K, turn it on and wait for less than 450 K (about ${en}). Do not go below 343 K, Nitrium falls apart there while there is oxygen.`,
      ]);
    else if (phase !== 'empty')
      steps.push([
        `Thermomachine: ${kelvin} K, aç ve yaklaşık ${tr} bekle. ${ring && !stage.goesRound ? 'Gaz borularda kalsın, henüz odaya basma. ' : ''}Analyzer'da ${n(stage.made / stage.batches)} mol ${gas} görünce bitmiştir.`,
        `Thermomachine: ${kelvin} K, turn it on and wait for about ${en}. ${ring && !stage.goesRound ? 'Keep the gas in the pipes, not in the chamber yet. ' : ''}It is done when the analyzer shows ${n(stage.made / stage.batches)} mol of ${gas}.`,
      ]);
  });
  const [tr, en] = over(stage, 'empty');
  if (ghetto)
    steps.push(
      [
        `Pipe Scrubber'ları aç: ikisi sadece ${gas}, üçüncüsü geri kalan her şey. ${tr} sonra boru boşalır.`,
        `Turn the Pipe Scrubbers on: two of them take only ${gas}, the third one everything else. The pipe is empty after ${en}.`,
      ],
      [
        `${gas} scrubber'larını tek tek boşaltma connector'ına taşı, yönlerini dışarı çevir, canister'a boşalt.`,
        `Carry the ${gas} scrubbers to the unload connector one by one, switch their direction to out and empty them into the canister.`,
      ],
    );
  else if (ring)
    steps.push(
      [
        `Thermomachine: 293 K. Scrubber'lar: Scrubbing, sadece ${gas}, Expanded range. Ürün pompası: ${MIXER_LIMIT} kPa, aç. ${tr} sonra ${gas} canister'dadır.`,
        `Thermomachine: 293 K. Scrubbers: scrubbing, only ${gas}, expanded range. Product pump: ${MIXER_LIMIT} kPa, turn it on. The ${gas} is in the canister after ${en}.`,
      ],
      [
        'Ürün canister\'ını artık canister\'ıyla değiştir, scrubber\'ları Siphon yap. Air alarm 0 kPa gösterince oda sıradaki gaz için boş.',
        'Swap the product canister for the leftover canister and set the scrubbers to siphon. The chamber is ready for the next gas when the air alarm shows 0 kPa.',
      ],
    );
  else
    steps.push([
      `Filter'da ${gas} seç, ${MIXER_LIMIT} kPa, aç. ${tr} içinde ${gas} filter'ın yanındaki, artıklar karşısındaki canister'a gider.`,
      `Select ${gas} on the filter, ${MIXER_LIMIT} kPa, turn it on. In ${en} the ${gas} goes to the canister at the side of the filter and the leftovers straight on.`,
    ]);
  if (stage.batches > 1)
    steps.push(
      [
        `Hepsini toplam ${stage.batches} kez yap.`,
        `Do all of this ${stage.batches} times.`,
      ],
      ...(ring ? [ROUND_RINSE] : []),
    );
  return steps;
}

/** In between two rounds the leftovers went through the port of the product. */
const ROUND_RINSE = [
  'Turlar arasında ürün connector\'ına birkaç saniye Portable Pipe Scrubber tak (yön içeri, bütün gazlar): pompanın çıkışında artık gaz kalmasın.',
  'Between the rounds put a Portable Pipe Scrubber on the product connector for a few seconds (direction in, every gas), so that no leftovers stay behind the pump.',
];

/** What to clean before a stage, because other gases were in the same rig. */
function rinseSteps(stage) {
  if (!stage.rinse) return [];
  const { docks, product } = stage.rinse;
  const ghetto = isGhetto(stage.rig);
  const old = nameOf(product);
  const names = docks.map(({ gas }) => nameOf(gas)).join(', ');
  // The leftovers of the last stage went through the port of the product.
  const off = [
    [names && `${names} canister'larını`, !ghetto && 'ürün connector\'ındaki canister\'ı'],
    [names && `the canisters of ${names}`, !ghetto && 'the one on the product connector'],
  ].map((parts) => parts.filter(Boolean));
  const steps = [];
  if (off[0].length)
    steps.push([
      `Önce temizlik: ${off[0].join(' ve ')} sök. Boşalan her connector'a ${ghetto ? 'Artık scrubber\'ını' : 'Portable Pipe Scrubber\'ı'} tak: yön içeri, bütün gazlar seçili (Oxygen ve Nitrogen başta kapalıdır). 0 kPa olunca sök. Yoksa mixer ya da pompa girişinde kalan gaz yeni canister'a karışır.`,
      `Clean first: take off ${off[1].join(' and ')}. Put ${ghetto ? 'the leftovers scrubber' : 'the Portable Pipe Scrubber'} on every connector that is free now: direction in, every gas selected (Oxygen and Nitrogen are off at first). Take it off at 0 kPa. Otherwise the gas left in the mixer or pump gets into the next canister.`,
    ]);
  if (ghetto)
    steps.push([
      `İki ${old} scrubber'ını sırayla boşaltma connector'ına (yön dışarı), Artık scrubber'ını yanındaki canister'ın yerine tak (yön içeri). İçlerinde ${old} kalmayınca filtrelerini yeni gaza çevir, hepsini yön içeri yerine koy.`,
      `Put the two ${old} scrubbers on the unload connector one after another (direction out) and the leftovers scrubber where the canister next to it was (direction in). When there is no ${old} left in them, select the new gas and put all of them back, direction in.`,
    ]);
  if ([product, ...docks.map(({ gas }) => gas)].includes('hypernoblium'))
    steps.push([
      'Hyper-Noblium\'dan sonra iki kat dikkat et: 20 K\'in üstünde 5 mol\'ü bile bütün reaksiyonları durdurur.',
      'Be twice as careful after Hyper-Noblium: above 20 K as little as 5 mol of it stops every reaction.',
    ]);
  return steps;
}

function burnSteps(stage) {
  const { flow, kpa } = stage;
  const [o2, plasma] = flow.percent;
  const steps = rinseSteps(stage);
  const [tr, en] = over(stage, 'feed');
  if (isChamber(stage.rig)) {
    steps.push(
      [
        `${isRing(stage.rig) ? 'Vanayı kapat. ' : ''}Air alarm'dan scrubber'ları aç, Expanded range yap ve gazlarını seç: ${stage.rig === 'burn9' ? 'sarı hattaki 5\'i sadece Tritium, kırmızı hatlardaki 2\'si Water Vapor + Carbon Dioxide' : 'ikisi de sadece Tritium'}.`,
        `${isRing(stage.rig) ? 'Close the valve. ' : ''}At the air alarm turn the scrubbers on, set expanded range and select their gases: ${stage.rig === 'burn9' ? 'the 5 on the yellow line only Tritium, the 2 on the red lines Water Vapor + Carbon Dioxide' : 'both only Tritium'}.`,
      ],
      [
        `Bütün thermomachine'ler 293 K ve açık, ürün pompası ${MIXER_LIMIT} kPa ve açık.`,
        `All thermomachines at 293 K and on, the product pump at ${MIXER_LIMIT} kPa and on.`,
      ],
      [
        `Mixer: Oxygen %100, ${flow.fill} kPa. Injector: 200 L/s. Air alarm ${kpa} kPa gösterince mixer'ı, meter 0 kPa'ya inince injector'ı kapat.`,
        `Mixer: Oxygen 100%, ${flow.fill} kPa. Injector: 200 L/s. Turn the mixer off when the air alarm shows ${kpa} kPa, and the injector when the meter is down to 0 kPa.`,
      ],
      [
        `Mixer: Oxygen %${o2}, Plasma %${plasma}, ${flow.mixer} kPa, aç. Injector: ${flow.rate} L/s, aç. Igniter'ı aç.`,
        `Mixer: Oxygen ${o2}%, Plasma ${plasma}%, ${flow.mixer} kPa, turn it on. Injector: ${flow.rate} L/s, turn it on. Turn the igniter on.`,
      ],
      [
        'Ateş radyasyon yayar. Yanarken en az 6 karo uzakta dur ya da radiation suit giy. Sıcaklık 1600 K\'i geçince igniter\'ı kapat.',
        'The fire gives off radiation: stay 6 tiles away or wear a radiation suit. Turn the igniter off above 1600 K.',
      ],
    );
  } else {
    const [warm, warmEn] = over(stage, 'preheat');
    steps.push(
      [
        'Reaktör canister\'ını sök, connector boş kalsın. Pipe Scrubber\'ları aç: ikisi Tritium, üçüncüsü Water Vapor + Carbon Dioxide.',
        'Take the reactor canister off and leave its connector empty. Turn the Pipe Scrubbers on: two take Tritium, the third one Water Vapor + Carbon Dioxide.',
      ],
      [
        `Vanayı aç, mixer: Oxygen %100, ${kpa} kPa. Boru ${kpa} kPa olunca vanayı kapat.`,
        `Open the valve, mixer: Oxygen 100%, ${kpa} kPa. Close the valve when the pipe is at ${kpa} kPa.`,
      ],
      [
        `Thermomachine: ${n(stage.heat[0])} K, aç ve boru 520 K olana kadar bekle (yaklaşık ${warm}).`,
        `Thermomachine: ${n(stage.heat[0])} K, turn it on and wait until the pipe has 520 K (about ${warmEn}).`,
      ],
      [
        `Mixer: Oxygen %${o2}, Plasma %${plasma}, ${flow.mixer} kPa. Volume pump: ${flow.rate} L/s, aç.`,
        `Mixer: Oxygen ${o2}%, Plasma ${plasma}%, ${flow.mixer} kPa. Volume pump: ${flow.rate} L/s, turn it on.`,
      ],
      [
        'Boru 1600 K\'i geçince thermomachine\'i 293 K yap.',
        'Set the thermomachine to 293 K when the pipe is above 1600 K.',
      ],
    );
  }
  steps.push([
    `Yaklaşık ${tr} yansın: dakikada ${n(stage.rate)} mol Tritium. Oksijen plazmanın 96 katından fazla kalmalı, yoksa Tritium çıkmaz.`,
    `Let it burn for about ${en}: ${n(stage.rate)} mol Tritium a minute. There has to be more than 96 times as much oxygen as plasma, or no Tritium comes out.`,
  ]);
  if (stage.swaps)
    steps.push([
      `Bir scrubber 2533 kPa'ya gelince boşaltma connector'ında boşaltıp geri tak (toplam yaklaşık ${stage.swaps} kez).`,
      `When a scrubber reaches 2533 kPa, empty it at the unload connector and put it back (about ${stage.swaps} times in all).`,
    ]);
  if (stage.exhaust)
    steps.push([
      `Artık canister'ları ${MIXER_LIMIT} kPa'ya gelince değiştir (toplam ${stage.exhaust * 2} boş canister yeter).`,
      `Swap the leftover canisters at ${MIXER_LIMIT} kPa (${stage.exhaust * 2} empty ones are enough).`,
    ]);
  steps.push(
    isChamber(stage.rig)
      ? [
          'Bitince önce mixer\'ı kapat. Meter 0 kPa olana kadar injector açık kalsın, yoksa mor boruda plazma ve oksijen kalır. Alev sönünce Tritium canister\'ını boş canister ile değiştir, kalanı Siphon ile ona çek.',
          'To stop, turn the mixer off first. Leave the injector on until the meter shows 0 kPa, or plasma and oxygen stay in the purple pipe. When the fire is out, swap the Tritium canister for an empty one and siphon the rest into it.',
        ]
      : [
          'Bitince önce mixer\'ı, mixer borusu boşalınca volume pump\'ı kapat. Boru 373 K\'in altına inince vanayı aç, üçüncü scrubber\'da bütün gazları seç ve boruyu 0 kPa yap. Tritium scrubber\'larını canister\'a boşalt.',
          'To stop, turn the mixer off first, and the volume pump when the mixer pipe is empty. Below 373 K open the valve, select every gas on the third scrubber and get the pipe down to 0 kPa. Empty the Tritium scrubbers into the canister.',
        ],
  );
  if (stage.batches > 1)
    steps.push(
      ...(isChamber(stage.rig)
        ? [
            [
              `Toplam ${stage.batches} tur gerekiyor. Arada scrubber'ları Siphon yapıp odayı boş canister'lara boşalt.`,
              `This takes ${stage.batches} rounds. In between, set the scrubbers to siphon and empty the chamber into empty canisters.`,
            ],
            ROUND_RINSE,
          ]
        : [
            [
              `Hepsini toplam ${stage.batches} kez yap.`,
              `Do all of this ${stage.batches} times.`,
            ],
          ]),
    );
  return steps;
}

function mixSteps(stage) {
  const steps = stage.mixers.map(([a, b], i) => {
    const next = nameOf(stage.gases[i + 1]);
    return [
      `${i + 1}. mixer: arkadan gelen ${i ? 'karışım' : nameOf(stage.gases[0])} %${a}, yandan gelen ${next} %${b}, ${stage.kpa} kPa.`,
      `Mixer ${i + 1}: ${i ? 'the mix' : nameOf(stage.gases[0])} from behind ${a}%, ${next} from the side ${b}%, ${stage.kpa} kPa.`,
    ];
  });
  steps.push([
    'Hepsini aç, gazlardan biri bitince kapat. Taşınabilir tankı bu canister\'dan doldur.',
    'Turn them all on, and off when one of the gases is used up. Fill your tank from this canister.',
  ]);
  return steps;
}

/* ---------- building it ---------- */

/** Every rig of a design once, with the stages that run in it. */
export function rigsOf(design) {
  const rigs = new Map();
  for (const stage of design.stages) {
    // The line for a gas in the pro setup is used for nothing else.
    const id = drawingOf(stage.rig);
    const key =
      design.setup === 'pro' && isLine(id) ? `${id}:${stage.gas}` : id;
    if (!rigs.has(key)) rigs.set(key, { id, layout: layoutFor(id), stages: [] });
    rigs.get(key).stages.push(stage);
  }
  return [...rigs.values()];
}

/** One map of everything that has to be built. It stays the same in every stage. */
export function siteOf(design) {
  const rigs = rigsOf(design);
  const widest = Math.max(...rigs.map(({ layout }) => layout.w));
  const most = design.setup === 'pro' ? Math.max(16, widest) : widest;
  // Shelves, the highest station first, with a free tile between the stations.
  const shelves = [];
  for (const rig of [...rigs].sort((a, b) => b.layout.h - a.layout.h)) {
    let shelf = shelves.find(({ w }) => w + 1 + rig.layout.w <= most);
    if (!shelf) {
      const above = shelves.at(-1);
      shelf = { w: -1, y: above ? above.y + above.h + 1 : 0, h: rig.layout.h, rigs: [] };
      shelves.push(shelf);
    }
    shelf.rigs.push(rig);
    shelf.w += 1 + rig.layout.w;
  }
  // On a shelf they stand in the order of the stages.
  for (const { y, rigs: row } of shelves) {
    let x = 0;
    for (const rig of row.sort((a, b) => rigs.indexOf(a) - rigs.indexOf(b))) {
      Object.assign(rig, { x, y });
      x += rig.layout.w + 1;
    }
  }
  return {
    w: Math.max(...shelves.map(({ w }) => w)),
    h: shelves.at(-1).y + shelves.at(-1).h,
    stations: rigs.map(({ id, x, y, layout, stages }) => ({
      id,
      x,
      y,
      w: layout.w,
      h: layout.h,
      stages,
    })),
    items: rigs.flatMap(({ x, y, layout }, station) =>
      layout.items.map((item) => ({ ...item, x: item.x + x, y: item.y + y, station })),
    ),
  };
}
/** What a station does while `stage` is chosen. */
export const jobOf = ({ stages }, stage) =>
  stages.includes(stage) ? stage : stages.at(-1);

const FITTINGS = {
  pipe: ['Boru', 'Pipe'],
  connector: both('Connector'),
  mixer: both('Gas mixer'),
  filter: both('Gas filter'),
  pump: both('Pressure pump'),
  volume: both('Volume pump'),
  valve: both('Manual valve'),
  scrubber: both('Vent scrubber'),
  injector: both('Air injector'),
  meter: both('Gas meter'),
};
const FITTING_ART = {
  pipe: 'pipe12',
  connector: 'connector2',
  mixer: 'mixer1',
  filter: 'filter1',
  pump: 'pump1',
  volume: 'volume1',
  valve: 'valve1',
  scrubber: 'scrubber0',
  injector: 'injector2',
  meter: 'meter',
};

const STOCK_PARTS = {
  1: ['matter bin', 'micro-laser'],
  2: ['advanced matter bin', 'high-power micro-laser'],
  3: ['super matter bin', 'ultra-high-power micro-laser'],
  4: ['bluespace matter bin', 'quad-ultra micro-laser'],
};
const canisters = (moles) => Math.max(1, Math.ceil(moles / CANISTER_MOLES));

/** What to get: { art, name, count, how } */
export function shopping(design) {
  const rigs = rigsOf(design);
  const count = {};
  const add = (kind, amount = 1) => {
    count[kind] = (count[kind] ?? 0) + amount;
  };
  for (const { layout } of rigs)
    for (const { kind, holds } of layout.items) {
      add(kind);
      if (holds === 'scrubber') add('pipe_scrubber');
    }
  // The ghetto rig has some anyway.
  const rinser =
    !count.pipe_scrubber &&
    design.stages.some(
      ({ rinse, rig, batches }) => rinse || (isChamber(rig) && batches > 1),
    );
  if (rinser) add('pipe_scrubber');
  const products = design.stages.reduce(
    (sum, stage) => sum + (stage.gas === 'mix' ? stage.batches : canisters(stage.made)),
    0,
  );
  const exhaust = design.stages.reduce(
    (sum, stage) => sum + 2 * (stage.exhaust ?? 0),
    0,
  );
  // What is left in a chamber goes into canisters, every line has one for it.
  const left = design.stages.reduce((sum, stage) => sum + (stage.left ?? 0), 0);
  const wastes =
    design.setup === 'ghetto'
      ? 1
      : rigs.filter(({ id }) => isLine(id)).length +
        (left ? canisters(left) : 0);
  const empty =
    products + exhaust + wastes + (design.setup === 'ghetto' ? 1 : 0);
  const list = [];
  const put = (art, name, amount, how) => {
    if (amount) list.push({ art, name, count: amount, how });
  };
  const machine = (tier, amount) => {
    const [bin, laser] = STOCK_PARTS[tier];
    put('heater1', [`Thermomachine (T${tier})`, `Thermomachine (T${tier})`], amount, [
      `Machine frame + Thermomachine board + 2 ${bin} + 2 ${laser} + 1 kablo + 1 cam.`,
      `Machine frame + Thermomachine board + 2 ${bin} + 2 ${laser} + 1 cable + 1 glass.`,
    ]);
  };
  // Only the machine of a reaction that has to be that cold needs better parts.
  const better = rigs.filter(({ stages }) =>
    stages.some(({ tier }) => tier > design.base),
  ).length;
  put('rpd', ['RPD (boru dispenser)', 'RPD (pipe dispenser)'], 1, [
    'Aşağıdaki bütün boru parçalarını bedava yapar.',
    'Makes all of the pipe fittings below for free.',
  ]);
  put('gas:empty', ['Boş canister', 'Empty canister'], empty, [
    '10 iron ile yapılır.',
    'Made of 10 iron.',
  ]);
  machine(design.base, count.thermo - better);
  machine(design.tier, better);
  put('pipe_scrubber', both('Portable Pipe Scrubber'), count.pipe_scrubber, [
    `${rinser ? 'Aşamalar arasında connector\'ları temizlemek için. ' : ''}Machine frame + Portable Pipe Scrubber board + RPD'den 1 gas filter.`,
    `${rinser ? 'To clean the connectors between the stages. ' : ''}Machine frame + Portable Pipe Scrubber board + 1 gas filter from the RPD.`,
  ]);
  put('projector', both('ATMOS holofan projector'), Math.ceil((count.holofan ?? 0) / 6), [
    `Her atmos dolabında 1 tane var, protolathe de yapar. Biri 6 holofan tutar, ${count.holofan} gerekiyor.`,
    `There is 1 in every atmospherics locker, a protolathe makes more. Each keeps 6 holofans, you need ${count.holofan}.`,
  ]);
  put('portable_pump', both('Portable Air Pump'), count.holofan ? 1 : 0, [
    'Holofan\'ın durduğu karoların havasını çekmek için.',
    'To suck the air off the tiles that the holofans stand on.',
  ]);
  put('wall0', both('Reinforced wall'), count.wall, [
    'Alarm ve düğme için. Girder (2 iron), üstüne 2 plasteel.',
    'For the alarm and the button. A girder (2 iron) and 2 plasteel on it.',
  ]);
  put('engine', both('Reinforced floor'), count.floor, [
    'Plating üstüne 2 rods.',
    '2 rods on plating.',
  ]);
  put('igniter', both('Igniter'), count.igniter, [
    '5 iron + igniter assembly, crafting menüsünden.',
    '5 iron + igniter assembly, in the crafting menu.',
  ]);
  put('switch', both('Ignition switch'), count.switch, [
    'Button frame (1 iron) + autolathe\'ten Ignition Switch Controller.',
    'Button frame (1 iron) + Ignition Switch Controller from the autolathe.',
  ]);
  put('alarm', both('Air alarm'), count.alarm, [
    'Air alarm frame (2 iron) + autolathe\'ten elektroniği + kablo.',
    'Air alarm frame (2 iron) + its electronics from the autolathe + cable.',
  ]);
  put('sensor', both('Air sensor'), count.sensor, [
    'Analyzer + 1 iron, crafting menüsünden. Wrench\'le ve elinle aç.',
    'Analyzer + 1 iron, in the crafting menu. Wrench it down and turn it on by hand.',
  ]);
  const tools = ['crowbar', 'wrench', 'welder', 'screwdriver', 'multitool', 'analyzer'].filter(
    (tool) => tool !== 'multitool' || count.igniter,
  );
  return {
    list,
    fittings: Object.keys(FITTINGS)
      .filter((kind) => count[kind])
      .map((kind) => ({
        art: FITTING_ART[kind],
        name: FITTINGS[kind],
        count: count[kind],
      })),
    tools,
    iron:
      10 * empty +
      2 * (count.wall ?? 0) +
      5 * ((count.thermo ?? 0) + (count.pipe_scrubber ?? 0) + (count.igniter ?? 0)) +
      (count.alarm ? 2 + 1 + 1 : 0),
    plasteel: 2 * (count.wall ?? 0),
  };
}

export function buildSteps(design) {
  const steps = [];
  const rigs = rigsOf(design);
  steps.push([
    'Zemini crowbar ile aç: borular ve connector\'lar plating üstüne gelir. Boruları RPD ile haritadaki gibi döşe ve her hattı haritadaki rengine boya, yoksa yan yana duran hatlar birleşir.',
    'Pry the floor tiles up with a crowbar: pipes and connectors go on plating. Lay the pipes with the RPD like on the map and give every line its colour, or lines next to each other join.',
  ]);
  const lines = rigs.filter(({ id }) => isLine(id));
  if (lines.length) {
    const sizes = lines
      .map(
        ({ layout, stages }) =>
          `${stages.map((stage) => nameOf(stage.gas)).join(', ')} ${layout.w}×${layout.h}`,
      )
      .join('; ');
    steps.push([
      `Mor hatlar için yer ayır (${sizes} karo). Mixer, pompa ve filter oklarını haritadaki yöne çevir, hepsini wrench'le. Her hatta thermomachine'in yanındaki connector'a boş bir canister tak: reaksiyon onun içinde olur.`,
      `Find room for the purple lines (${sizes} tiles). Turn mixers, pumps and filters like on the map and wrench them all down. Every line gets an empty canister on the connector next to the thermomachine: the reaction happens in there.`,
    ]);
  }
  for (const { id, layout, stages } of rigs) {
    if (isLine(id)) continue;
    const [tr, en] = rigName(id, stages);
    const say = (a, b) => steps.push([`${tr}: ${a}`, `${en}: ${b}`]);
    say(
      `${layout.w}×${layout.h} karo yer ayır. Mixer, pompa ve filter oklarını haritadaki yöne çevir, hepsini wrench'le.`,
      `find room for ${layout.w}×${layout.h} tiles. Turn mixers, pumps and filters like on the map and wrench them all down.`,
    );
    if (isChamber(id)) {
      const fans = layout.items.filter(({ kind }) => kind === 'holofan').length;
      say(
        'injector\'ı ve scrubber\'ları plating üstüne koy, sonra oda karolarını rods ile reinforced floor yap. Igniter ile air sensor aynı karoda durur.',
        'place the injector and the scrubbers on the plating, then make the chamber tiles reinforced floor with rods. The igniter and the air sensor share a tile.',
      );
      steps.push(
        [
          'Multitool: igniter\'a ve düğmeye aynı ID\'yi ver. Air sensor\'a, sonra kilidi açık air alarm\'a tıkla.',
          'Multitool: give the igniter and the switch the same ID. Click the air sensor and then the unlocked air alarm.',
        ],
        [
          `Odanın çevresine haritadaki gibi ${fans} holofan koy (${Math.ceil(fans / 6)} projektör). Projektörü güvenli bir yere bırak: elindeyken sol tıklarsan bütün holofan'lar silinir.`,
          `Put ${fans} holofans around the chamber like on the map (${Math.ceil(fans / 6)} projectors). Leave the projector in a safe place: a left click with it in your hand clears all of its holofans.`,
        ],
      );
      // Only a fire gets hot enough for the heat to go through.
      if (stages.some((stage) => stage.flow || stage.phases?.includes('spark')))
        steps.push([
          'Portable Air Pump\'ı sırayla her holofan karosuna çek, In yönünde 0 kPa olana kadar çalıştır (2533 kPa\'da dolar, uzakta boşalt). Holofan ısıyı geçirir, vakum geçirmez. Bunu atlarsan ateş bütün odayı ısıtır.',
          'Drag a Portable Air Pump onto every holofan tile in turn and run it inwards until there are 0 kPa (it is full at 2533 kPa, empty it far away). A holofan lets heat through, a vacuum does not. Without this the fire heats the whole room.',
        ]);
      steps.push([
        'Son olarak odanın havasını çek: scrubber\'lar Siphon, ürün pompası açık, boş canister takılı, air alarm 0 kPa gösterene kadar.',
        'Last, suck the air out of the chamber: scrubbers on siphon, product pump on, an empty canister on its connector, until the air alarm shows 0 kPa.',
      ]);
    }
    if (id === 'ghetto')
      say(
        'reaktör için boş bir canister ve üç Portable Pipe Scrubber\'ı connector\'larına wrench\'le. Dördüncü boş connector boşaltma içindir.',
        'wrench an empty canister for the reactor and three Portable Pipe Scrubbers onto their connectors. The connector left over is for unloading.',
      );
  }
  steps.push([
    'Hiçbir şeyi açmadan önce her hattı analyzer ile kontrol et: boş ve kaçaksız olmalı. Hardsuit giy ve internals kullan.',
    'Check every line with an analyzer before you turn anything on: it has to be empty and without leaks. Wear a hardsuit and internals.',
  ]);
  return steps;
}

/* ---------- breathing ---------- */

/** What a tank of this mix does at the lowest release pressure that is safe: 16 kPa of oxygen, pluoxium counts 8 times. */
export function breathing(wanted) {
  const total = Object.values(wanted).reduce((a, b) => a + b, 0);
  const share = (gas) => (wanted[gas] ?? 0) / total;
  if (!wanted.pluoxium) return null;
  const air = share('o2') + 8 * share('pluoxium');
  const release = Math.max(16, Math.ceil(16 / air));
  const nitrium = release * share('nitrium');
  return {
    release,
    air: release * air,
    nitrium,
    verdict:
      nitrium > 15
        ? 'damage'
        : nitrium > 10
          ? 'toxic'
          : nitrium > 5
            ? 'fast'
            : nitrium > 0
              ? 'weak'
              : 'air',
  };
}
export const VERDICTS = {
  damage: [
    'Nitrium 15 kPa\'nın üstünde: akciğerlere zarar verir. Payını azalt.',
    'Nitrium is above 15 kPa: it damages the lungs. Use less of it.',
  ],
  toxic: [
    'Nitrium 10 kPa\'nın üstünde: güçlü etki ama zehirler. 5 ile 10 kPa arası güvenlidir.',
    'Nitrium is above 10 kPa: a strong effect, but it poisons you. Between 5 and 10 kPa is safe.',
  ],
  fast: [
    'Nefes almaya yeter ve Nitrium hız verir, zehir sınırının altında kalır.',
    'Enough to breathe, and the Nitrium makes you fast while it stays below the toxic limit.',
  ],
  weak: [
    'Nefes almaya yeter ama Nitrium 5 kPa\'nın altında: hız etkisi yok.',
    'Enough to breathe, but Nitrium is below 5 kPa: no speed from it.',
  ],
  air: [
    'Oksijenin yerini tutar: Pluoxium nefeste oksijenin 8 katı sayılır.',
    'Replaces oxygen: Pluoxium counts as 8 times as much oxygen in your lungs.',
  ],
};
