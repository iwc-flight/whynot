// One fact per boutique city, shown in the boutique panel. Each is a moment of
// human ambition tied to the place: flight, exploration, engineering, precision
// and daring to try. They are widely documented general history, written for
// this concept, and never name the brand. Cities without an entry fall back to
// a fact about the country. Keys match `cityDisplay` and `country` in
// boutiques.json.
export const CITY_FACTS = {
  // Switzerland
  Schaffhausen: 'In 1866 industrialist Heinrich Moser dammed the Rhine here to power the town’s workshops, betting a small city could build things the world would want.',
  Zurich: 'Albert Einstein studied in Zurich and earned his doctorate here in 1905, the same year he rewrote physics.',
  Geneve: 'The World Wide Web was invented at CERN, just outside Geneva, in 1989.',
  Luzern: 'Pilatus Railway, opened above Lucerne in 1889, is still the steepest cogwheel railway in the world.',
  'St. Moritz': 'Winter holidays were born here in 1864, when a hotelier bet his summer guests they would love the Alps in snow.',
  Zermatt: 'In 1865 a team set out from Zermatt and made the first ascent of the Matterhorn.',

  // Rest of Europe
  London: 'Clockmaker John Harrison spent decades in London perfecting a sea clock that finally let sailors find their longitude, anywhere on the ocean.',
  Edinburgh: 'Alexander Graham Bell, who went on to invent the telephone, was born in Edinburgh in 1847.',
  Dublin: 'In 1919 Alcock and Brown flew non-stop across the Atlantic for the first time, landing in a bog in the west of Ireland.',
  Paris: 'In 1783 the first people to fly rose over Paris in a Montgolfier hot-air balloon.',
  Lyon: 'The Lumière brothers shot one of the first films ever made in Lyon in 1895.',
  Strasbourg: 'Johannes Gutenberg worked on his early printing experiments in Strasbourg.',
  Amsterdam: 'Much of Amsterdam stands on wooden piles driven into soft ground: a great city built where none should stand.',
  Rotterdam: 'Rotterdam’s Maeslant storm barrier, which swings shut to protect the city from the sea, is one of the largest moving structures on Earth.',
  Antwerp: 'In 1570 Abraham Ortelius published the first modern atlas in Antwerp, putting the whole known world in one book.',
  Brussels: 'Andreas Vesalius, born in Brussels, founded modern anatomy by daring to look for himself.',
  Berlin: 'In the 1890s Otto Lilienthal made the first repeated, controlled glider flights in the hills around Berlin.',
  Hamburg: 'Heinrich Hertz, born in Hamburg, proved radio waves exist, the discovery behind every wireless signal today.',
  München: 'In Munich in the 1870s, engineer Carl von Linde built pioneering refrigeration machines that changed how the world keeps food fresh.',
  Stuttgart: 'In 1885 Gottlieb Daimler built the first motorcycle in Bad Cannstatt, today part of Stuttgart.',
  Copenhagen: 'In 1820 Hans Christian Ørsted discovered in Copenhagen that electric current creates magnetism, opening the age of electricity.',
  Oslo: 'The polar ship Fram, now in Oslo, carried Roald Amundsen’s expedition that first reached the South Pole in 1911.',
  Warszawa: 'Marie Skłodowska-Curie, born in Warsaw, became the first person to win two Nobel Prizes.',
  Madrid: 'Juan de la Cierva first flew his autogyro near Madrid in 1923, a forerunner of the helicopter.',
  Lisboa: 'In 1497 Vasco da Gama sailed from Lisbon and opened the sea route from Europe to India.',
  Milano: 'While working in Milan, Leonardo da Vinci filled his notebooks with designs for flying machines.',
  Roma: 'The Pantheon’s dome, almost 1,900 years old, is still the largest unreinforced concrete dome in the world.',
  Firenze: 'Brunelleschi raised Florence’s great cathedral dome in the 1400s without the full wooden support frame everyone said it needed.',
  Venezia: 'Marco Polo set out from Venice in 1271 on a journey across Asia that lasted 24 years.',
  Athens: 'Athens hosted the first modern Olympic Games in 1896.',
  Istanbul: 'Hagia Sophia, completed in 537, was the world’s largest cathedral for nearly a thousand years.',
  Valletta: 'Valletta, laid out in the 1560s, was one of the first planned cities in Europe.',

  // Middle East
  Dubai: 'The Burj Khalifa in Dubai rises about 828 metres, the tallest building ever built.',
  'Abu Dhabi': 'Solar Impulse 2 left Abu Dhabi in 2015 and landed back there in 2016, completing the first round-the-world flight powered only by the sun.',
  Riyadh: 'In 1985 Prince Sultan bin Salman of Saudi Arabia became the first Arab to travel to space.',
  Lusail: 'Lusail is a whole city built largely from scratch on the coast since the 2000s, and hosted the 2022 World Cup final.',
  'Kuwait City': 'The spheres of the Kuwait Towers, opened in 1979, hold the city’s water high above the sea.',
  Manama: 'Over 4,000 years ago, traders from Bahrain sailed the Gulf linking Mesopotamia with the Indus Valley.',
  'Marassi Al Bahrain': 'Over 4,000 years ago, traders from Bahrain sailed the Gulf linking Mesopotamia with the Indus Valley.',
  Beirut: 'The Phoenician sailors of this coast spread one of the world’s first alphabets across the Mediterranean.',

  // Asia Pacific
  Shanghai: 'In 2004 Shanghai opened the world’s first commercial high-speed maglev line, floating trains at up to 431 km/h.',
  Beijing: 'The Great Wall, built over many centuries, winds through the mountains north of Beijing.',
  Shenzhen: 'Shenzhen grew from a small market town into a city of millions in about 40 years.',
  Chengdu: 'The Dujiangyan irrigation system near Chengdu, built over 2,200 years ago, still waters the plain today.',
  Hangzhou: 'Hangzhou sits at the southern end of the Grand Canal, the longest canal ever built.',
  Nanjing: 'In the early 1400s Nanjing’s shipyards built the treasure fleets that Zheng He sailed as far as East Africa.',
  "Xi'an": 'Xi’an, once called Chang’an, was the eastern starting point of the Silk Road.',
  Wuhan: 'In 1957 Wuhan opened the first bridge ever to cross the Yangtze River.',
  Changsha: 'In Changsha, scientist Yuan Longping developed hybrid rice that has helped feed hundreds of millions of people.',
  Luoyang: 'The Longmen Grottoes outside Luoyang hold tens of thousands of statues carved into the cliffs over four centuries.',
  Haikou: 'Rockets to the Moon and Mars launch from Wenchang, on the coast of Hainan Island.',
  Sanya: 'Rockets to the Moon and Mars launch from Wenchang, on the coast of Hainan Island.',
  'Hong Kong Island': 'Hong Kong’s airport stands on an island that was flattened and extended out of the sea.',
  Kowloon: 'Hong Kong’s airport stands on an island that was flattened and extended out of the sea.',
  'New Territories': 'Tsing Ma Bridge carries both road and rail on one of the longest suspension spans in the world.',
  Cotai: 'The Hong Kong–Zhuhai–Macau Bridge links Macau to Hong Kong across 55 kilometres of sea.',
  Taipei: 'A 660-tonne steel ball hangs inside Taipei 101 to keep the tower steady in typhoons and earthquakes.',
  Seoul: 'In 1443 King Sejong created the Korean alphabet, Hangul, so that everyone could learn to read.',
  Incheon: 'Incheon Airport was built on land reclaimed from the sea between two islands.',
  Tokyo: 'In 1964 the world’s first high-speed railway, the Shinkansen, opened between Tokyo and Osaka.',
  'Chuo-Ku': 'Nihonbashi bridge, in Chuo, is the point from which every road distance in Japan is measured.',
  'Minato-Ku': 'Tokyo Tower, in Minato, was finished in 1958 as a symbol of a country rebuilding itself.',
  Osaka: 'Osaka hosted Asia’s first World Expo in 1970, welcoming more than 60 million visitors.',
  Kobe: 'The Akashi Kaikyō Bridge near Kobe held the record for the world’s longest suspension span for 24 years.',
  'Nagoya-Shi': 'In 1924 Sakichi Toyoda perfected an automatic loom in the Nagoya region, the start of a great industrial story.',
  Singapore: 'Singapore’s Marina Barrage turned the sea at the heart of the city into a freshwater reservoir.',
  'Kuala Lumpur': 'The Petronas Twin Towers were the tallest buildings in the world from 1998 to 2004.',
  Bangkok: 'In 2018 divers from around the world came together in Thailand to rescue 12 boys and their coach from a flooded cave.',
  Jakarta: 'Borobudur, built on Java in the 9th century, is the largest Buddhist temple in the world.',
  'Makati City': 'Makati’s business district rose on the site of Nielson Field, once Manila’s international airport.',
  Hanoi: 'Hanoi’s Temple of Literature became Vietnam’s first university in 1076.',
  Mumbai: 'Mumbai was once seven separate islands, joined into one city by centuries of land reclamation.',
  Bengaluru: 'From Bengaluru, India’s space agency guided Chandrayaan-3 to the first landing near the Moon’s south pole, in 2023.',
  Sydney: 'The Sydney Opera House roof took years to design; its shells were finally solved as pieces of one imaginary sphere.',
  Melbourne: 'The flight data recorder, the “black box” on every airliner, was invented in Melbourne by David Warren in the 1950s.',

  // Americas
  'New York': 'In 1927 Charles Lindbergh took off from Long Island and flew solo, non-stop, all the way to Paris.',
  'Las Vegas': 'Hoover Dam, just outside Las Vegas, was finished in 1936, two years ahead of schedule.',
  Chicago: 'The world’s first skyscraper was built in Chicago in 1885.',
  Boston: 'Alexander Graham Bell made the first telephone call in Boston in 1876.',
  Houston: 'NASA’s Mission Control, which guided the Apollo Moon landings, is in Houston.',
  Dallas: 'In 1958 engineer Jack Kilby built the first integrated circuit in Dallas, the ancestor of every microchip.',
  Tampa: 'The world’s first scheduled airline flight landed in Tampa in 1914, 23 minutes after leaving St. Petersburg.',
  'Palo Alto': 'Hewlett-Packard was founded in a Palo Alto garage, now called the birthplace of Silicon Valley.',
  'La Jolla': 'After creating the first polio vaccine, Jonas Salk founded his research institute on the cliffs of La Jolla.',
  Scottsdale: 'Frank Lloyd Wright built his desert studio, Taliesin West, in Scottsdale from 1937.',
  Toronto: 'Insulin was discovered in Toronto in 1921, turning a fatal illness into one people live with.',
  'Ville Mont-Royal': 'Montreal is home to the UN body that sets the rules for flying between every nation.',
  'Ciudad De Mexico': 'The Aztecs built their capital, Tenochtitlan, on an island in a lake, where Mexico City stands today.',
  'São Paulo': 'Brazilian aviator Alberto Santos-Dumont made one of the first powered aeroplane flights, in Paris in 1906.',
  'San Juan': 'Puerto Rico’s Arecibo telescope was the largest single-dish radio telescope in the world for 53 years.',
  'George Town': 'In 1794 islanders in the Cayman Islands rescued the crews of ten wrecked ships in a single night.',

  // Africa
  Johannesburg: 'In 1952 Nelson Mandela and Oliver Tambo opened South Africa’s first Black-run law firm in Johannesburg.',
};

export const COUNTRY_FACTS = {
  'United States of America': 'In 1903 the Wright brothers made the first powered, controlled aeroplane flight, lasting 12 seconds.',
  China: 'Paper, printing, the compass and gunpowder were all first invented in China.',
  'South Korea': 'Within two generations, South Korea rebuilt itself from war into one of the most advanced economies on Earth.',
  Japan: 'In 2020 Japan’s Hayabusa2 probe brought samples of an asteroid back to Earth.',
  'Taiwan': 'Taiwan makes most of the world’s most advanced computer chips.',
  Germany: 'Karl Benz’s 1886 Motorwagen, built in Germany, is regarded as the first true automobile.',
  'Saudi Arabia': 'In 1985 Prince Sultan bin Salman of Saudi Arabia became the first Arab to travel to space.',
  Mexico: 'In 1940 Mexican engineer Guillermo González Camarena patented one of the first colour television systems.',
  Canada: 'Canada’s robotic arm, the Canadarm2, helped build the International Space Station.',
  Switzerland: 'In 1960 Swiss oceanographer Jacques Piccard and Don Walsh dived to the deepest point of the ocean, almost 11 kilometres down.',
};

export function funFactFor(boutique) {
  return CITY_FACTS[boutique.cityDisplay] || COUNTRY_FACTS[boutique.country] || null;
}
