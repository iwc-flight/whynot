// The six IWC boutiques, shared by the home page (index.html) and the
// airplane room (boutique.html?store=<id>). Each room differs only in its
// photograph, depth map and message tally.
window.BOUTIQUES = [
  { id: 'zurich', num: '01', city: 'Zurich', country: 'Switzerland',
    address: 'Bahnhofstrasse 61, 8001 Zurich',
    image: 'assets/boutiques/zurich.jpg', depth: 'assets/boutiques/zurich-depth.png',
    focusX: 0.5, focusY: 0.5, sent: 326 },
  { id: 'dubai', num: '02', city: 'Dubai', country: 'United Arab Emirates',
    address: 'The Dubai Mall, Ground Floor',
    image: 'assets/boutiques/dubai.jpg', depth: 'assets/boutiques/dubai-depth.png',
    focusX: 0.5, focusY: 0.56, sent: 138 },
  { id: 'shanghai', num: '03', city: 'Shanghai', country: 'China',
    address: '1181 Nanjing West Road, Shanghai',
    image: 'assets/boutiques/shanghai.jpg', depth: 'assets/boutiques/shanghai-depth.png',
    focusX: 0.42, focusY: 0.5, sent: 275 },
  { id: 'beverly-hills', num: '04', city: 'Beverly Hills', country: 'USA',
    address: '329 North Rodeo Drive, Beverly Hills, California',
    image: 'assets/boutiques/beverly-hills.jpg', depth: 'assets/boutiques/beverly-hills-depth.png',
    focusX: 0.45, focusY: 0.5, sent: 392 },
  { id: 'new-york', num: '05', city: 'New York', country: 'USA',
    address: '645 Madison Avenue, New York',
    image: 'assets/boutiques/new-york.jpg', depth: 'assets/boutiques/new-york-depth.png',
    focusX: 0.5, focusY: 0.5, sent: 226 },
  { id: 'paris', num: '06', city: 'Paris', country: 'France',
    address: 'L’Appartement IWC, 73 Avenue des Champs-Élysées, Paris',
    image: 'assets/boutiques/paris.jpg', depth: 'assets/boutiques/paris-depth.png',
    focusX: 0.5, focusY: 0.5, sent: 428 },
];

// Messages sent this visit are added to the boutique's tally and kept while the
// tab is open, so leaving a room and coming back shows the same number.
window.boutiqueSent = {
  get(b) {
    try { return b.sent + (+sessionStorage.getItem('sent:' + b.id) || 0); } catch (e) { return b.sent; }
  },
  add(b) {
    try {
      const k = 'sent:' + b.id;
      sessionStorage.setItem(k, (+sessionStorage.getItem(k) || 0) + 1);
    } catch (e) { /* storage blocked: the count still rises on screen */ }
  },
};
