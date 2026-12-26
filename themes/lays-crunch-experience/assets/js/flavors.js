/* ==========================================================================
   FLAVOR CATALOG & STORY CHAPTER DATA
   ========================================================================== */
window.LAYS_FLAVORS = [
  {
    id: 'classic',
    index: '01',
    slug: 'classic',
    name: 'Classic',
    lines: ['CLASSIC'],
    note: 'SEA SALT & GOLDEN POTATO • CRUNCH LEVEL 08/10',
    color: '#EBB305',
    deep: '#9A6B00',
    glow: '#FFDA47',
    ink: '#141311',
    cardInk: '#141311',
    stitch: 'rgba(20, 19, 17, 0.28)',
    chipTint: '#F5C443',
    ingredientType: 'potato',
    description: 'Three ingredients, zero shortcuts: farm-grown potatoes sliced thin, golden-cooked, and finished with crisp sea salt.',
    meters: { crunch: 82, heat: 5, tang: 18, richness: 65 }
  },
  {
    id: 'sour-cream-onion',
    index: '02',
    slug: 'sour-cream-onion',
    name: 'Sour Cream & Onion',
    lines: ['SOUR CREAM', '& ONION'],
    note: 'GARDEN CHIVES & TANGY CREAM • CRUNCH LEVEL 08/10',
    color: '#199A41',
    deep: '#0B5322',
    glow: '#3FD96F',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#E9C567',
    ingredientType: 'onion',
    description: 'Velvety cultured sour cream meets crisp green onion and sweet garden chives over wafer-light golden chips.',
    meters: { crunch: 80, heat: 12, tang: 68, richness: 88 }
  },
  {
    id: 'barbecue',
    index: '03',
    slug: 'barbecue',
    name: 'Barbecue',
    lines: ['BARBECUE'],
    note: 'SMOKY BROWN SUGAR & WOODFIRE • CRUNCH LEVEL 09/10',
    color: '#C84B19',
    deep: '#5E1E07',
    glow: '#F26C35',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#DC6B27',
    ingredientType: 'skewer',
    description: 'Hickory-smoked paprika, caramelized molasses, and toasted garlic layered for a backyard grill finish.',
    meters: { crunch: 86, heat: 42, tang: 58, richness: 82 }
  },
  {
    id: 'salt-vinegar',
    index: '04',
    slug: 'salt-vinegar',
    name: 'Salt & Vinegar',
    lines: ['SALT &', 'VINEGAR'],
    note: 'SHARP MALT ZING & SEA SALT • CRUNCH LEVEL 09/10',
    color: '#1C8AE2',
    deep: '#0B4B85',
    glow: '#4BB4FF',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.34)',
    chipTint: '#F2C955',
    ingredientType: 'vinegar',
    description: 'Bright, mouth-watering vinegar tang balanced against coarse flake salt for an electric palate snap.',
    meters: { crunch: 92, heat: 8, tang: 98, richness: 40 }
  },
  {
    id: 'flamin-hot',
    index: '05',
    slug: 'flamin-hot',
    name: "Flamin' Hot",
    lines: ["FLAMIN'", 'HOT'],
    note: 'FIERY CHILI DUST • CRUNCH LEVEL 09/10',
    color: '#CF102D',
    deep: '#690615',
    glow: '#FF3654',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#DF2935',
    ingredientType: 'chili',
    description: 'Bold red chili heat dusted generously across crisp potato ridges — builds fast and lingers with smoky lime.',
    meters: { crunch: 90, heat: 96, tang: 54, richness: 72 }
  },
  {
    id: 'cheddar-sour-cream',
    index: '06',
    slug: 'cheddar-sour-cream',
    name: 'Cheddar & Sour Cream',
    lines: ['CHEDDAR &', 'SOUR CREAM'],
    note: 'AGED CHEDDAR & COOL CREAM • CRUNCH LEVEL 09/10',
    color: '#EE6314',
    deep: '#8E3205',
    glow: '#FF8C42',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#EC8222',
    ingredientType: 'cheddar',
    description: 'Sharp aged cheddar richness mellowed by cool sour cream — bold cheesy dust in every fold.',
    meters: { crunch: 88, heat: 15, tang: 46, richness: 94 }
  },
  {
    id: 'all-dressed',
    index: '07',
    slug: 'all-dressed',
    name: 'All Dressed',
    lines: ['ALL', 'DRESSED'],
    note: 'SWEET, TANGY, SMOKY & SAVORY • CRUNCH LEVEL 09/10',
    color: '#6E2282',
    deep: '#3B0E47',
    glow: '#AC4BC4',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#CE573A',
    ingredientType: 'ketchup',
    description: 'The cult-favorite mashup: ripe tomato ketchup, salt & vinegar tang, smoky barbecue, and sweet onion all at once.',
    meters: { crunch: 89, heat: 36, tang: 84, richness: 86 }
  },
  {
    id: 'sweet-southern-heat',
    index: '08',
    slug: 'sweet-southern-heat',
    name: 'Sweet Southern Heat Barbecue',
    lines: ['SWEET SOUTHERN', 'HEAT BARBECUE'],
    note: 'HONEY MOLASSES & RED PEPPER • CRUNCH LEVEL 09/10',
    color: '#911B1B',
    deep: '#4A0909',
    glow: '#DA3B3B',
    ink: '#FFFFFF',
    cardInk: '#FFFFFF',
    stitch: 'rgba(255, 255, 255, 0.32)',
    chipTint: '#D24B24',
    ingredientType: 'chili',
    description: 'Slow-simmered southern honey BBQ glaze kicked up with cracked cayenne pepper and smoky char.',
    meters: { crunch: 88, heat: 74, tang: 62, richness: 85 }
  },
  {
    id: 'bacon-grilled-cheese',
    index: '09',
    slug: 'bacon-grilled-cheese',
    name: 'Bacon Grilled Cheese',
    lines: ['BACON GRILLED', 'CHEESE'],
    note: 'SMOKED BACON & TOASTED MELT • CRUNCH LEVEL 08/10',
    color: '#DF9434',
    deep: '#7D4508',
    glow: '#FFBA54',
    ink: '#FFFFFF',
    cardInk: '#141311',
    stitch: 'rgba(20, 19, 17, 0.25)',
    chipTint: '#DFAA54',
    ingredientType: 'cheese-toast',
    description: 'Buttery toasted sourdough, melted American cheddar, and crispy applewood-smoked bacon bits.',
    meters: { crunch: 84, heat: 18, tang: 28, richness: 96 }
  }
];

window.DEFAULT_FLAVOR_INDEX = 4; // 05 FLAMIN' HOT (matches Screen 1)
window.STORY_FLAVOR_INDEX = 7;   // 08 SWEET SOUTHERN HEAT BARBECUE (matches Screen 2)

window.STORY_CHAPTERS = [
  {
    num: '01',
    wireframe: '1',
    eyebrow: '— CHAPTER 01 — THE BAG',
    headline: ['BUILT TO', 'PROTECT'],
    body: 'A pillow of air cushions every chip, while a foil-lined film keeps out light and moisture until the moment you tear it open.',
    scanMain: 'AIR-CUSHIONED',
    scanSub: 'FOIL-LINED • SEALED FRESH',
    hotspots: [
      { title: 'HEAT-SEALED CRIMP', desc: 'Locks the freshness in', local: [0.68, 1.48, 0.05] },
      { title: 'FOIL-LINED FILM', desc: 'Blocks light & moisture', local: [-0.88, 0.42, 0.36] },
      { title: 'AIR CUSHION', desc: 'Keeps every chip whole', local: [-0.22, -0.78, 0.52] }
    ]
  },
  {
    num: '02',
    wireframe: '2',
    eyebrow: '— CHAPTER 02 — THE POTATO',
    headline: ['FARM TO', '1.3MM SLICE'],
    body: 'Every bag begins with specially bred, high-solids potatoes harvested at peak starch, washed cool, and micro-sliced for translucent snap.',
    scanMain: '1.3MM CALIBRATED',
    scanSub: 'HIGH-SOLIDS POTATO • ZERO FILLERS',
    hotspots: [
      { title: 'HIGH-STARCH CORE', desc: 'Creates signature light bubble crisp', local: [0.62, 0.92, 0.32] },
      { title: '1.3MM BLADE CUT', desc: 'Uniform translucency & snap', local: [-0.86, -0.1, 0.42] },
      { title: 'COLD RINSE', desc: 'Washes excess surface sugar', local: [0.18, -1.02, 0.38] }
    ]
  },
  {
    num: '03',
    wireframe: '3',
    eyebrow: '— CHAPTER 03 — THE COOK',
    headline: ['GOLDEN IN', 'SECONDS'],
    body: 'Slices dive into pure sunflower and corn oil at 180°C, flashing moisture into micro-blisters that give each chip its airy crunch.',
    scanMain: '180°C FLASH COOK',
    scanSub: 'PURE SUNFLOWER BLEND • GOLDEN POINT',
    hotspots: [
      { title: 'MICRO-BLISTERS', desc: 'Steam escape pockets = crisp lift', local: [0.74, 0.44, 0.38] },
      { title: 'PURE OIL BATH', desc: 'Zero trans fats, clean mouthfeel', local: [-0.76, 0.72, 0.32] },
      { title: 'OPTICAL SORT', desc: 'Color-checked chip by chip', local: [-0.32, -0.94, 0.42] }
    ]
  },
  {
    num: '04',
    wireframe: '4',
    eyebrow: '— CHAPTER 04 — THE DUST',
    headline: ['SEASONED', 'IN FLIGHT'],
    body: 'Still warm from the fryer, chips tumble through precision seasoning drums so spices, chili dust, and herbs cling to every ridge.',
    scanMain: 'ROTARY TUMBLE',
    scanSub: 'WARM ADHESION • EDGE-TO-EDGE COAT',
    hotspots: [
      { title: 'MICRO-MILLED DUST', desc: 'Adheres smoothly on warm oil', local: [0.68, 0.85, 0.36] },
      { title: 'DOUBLE PASS', desc: 'Balances salt & bold top-notes', local: [-0.82, 0.25, 0.44] },
      { title: 'NITROGEN FLUSH', desc: 'Replaces oxygen before crimp', local: [0.12, -1.16, 0.32] }
    ]
  }
];
