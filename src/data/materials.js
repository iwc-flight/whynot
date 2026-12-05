// Case materials the paper plane can be "made" of, after IWC's ceramic and
// titanium watch cases. Colours are matched by eye to reference photos; they
// are approximations for this concept, not official IWC colour values.
// reflect is how strongly each finish mirrors its surroundings.
export const MATERIALS = [
  {
    id: 'lake-tahoe',
    name: 'Lake Tahoe',
    note: 'White ceramic',
    color: '#EEEEEA',
    crease: '#A6AAAD',
    roughness: 0.36,
    metalness: 0,
    reflect: 0.5,
  },
  {
    id: 'ceratanium',
    name: 'Ceratanium®',
    note: 'Dark, matte, understated',
    color: '#2E3033',
    crease: '#4C4F54', // a little lighter than the body: folds show without glaring
    roughness: 0.62,
    metalness: 0.45,
    reflect: 0.6,
  },
  {
    id: 'titanium',
    name: 'Titanium',
    note: 'Light grey, metallic, technical',
    color: '#E2E5E8', // a light, bright grey: full metal reads darker than its colour
    crease: '#9A9FA4',
    roughness: 0.5, // scaled down by the brushed texture to a satin 0.3–0.45
    metalness: 0.85,
    reflect: 1.35,
    finish: 'brushed',
  },
  {
    id: 'woodland',
    name: 'Woodland',
    note: 'Green ceramic',
    color: '#3E4B3F',
    crease: '#5D6B5D',
    roughness: 0.38,
    metalness: 0,
    reflect: 0.5,
  },
  {
    id: 'mojave-desert',
    name: 'Mojave Desert',
    note: 'Sand ceramic',
    color: '#B5A389',
    crease: '#857560',
    roughness: 0.42,
    metalness: 0,
    reflect: 0.5,
  },
];

export const materialById = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));
