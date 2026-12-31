// Things that are just nice to wear: vests, rash guards, board shorts, helmets, board graphics and jet ski wraps. No numbers that change the riding, only looks.
// Each list: id (saved), name and note (on screen), price in shells (0: everyone has it), n (the number the shaders in mod/people.js and mod/look.js go by; 0 is the look the game always had).
(function (root) {
  const item = (n, id, name, price, note) => ({ id, name, price, note, n });
  const VESTS = [
    item(0, 'slim', 'Inflatable', 0, 'Slim, black, and big when you pull the handle.'),
    item(1, 'pro', 'Inflatable Pro', 450, 'Stitched panels, a chest strap and red pull handles.'),
    item(2, 'foam', 'Impact, red', 350, 'The classic red foam vest with two black belts.'),
    item(3, 'rescue', 'Rescue yellow', 400, 'Easy to spot in whitewater. Reflective bands.'),
    item(4, 'camo', 'Kelp camo', 600, 'Drawn from a kelp bed seen from above.'),
    item(5, 'stripe', 'Deck stripe', 550, 'Three chest stripes in your color.'),
    item(6, 'champ', 'Champion', 2500, 'White, with gold seams.'),
  ];
  const TOPS = [
    item(0, 'block', 'Block', 0, 'Navy, with the front in your color.'),
    item(1, 'band', 'Chest band', 200, 'Two wide bands across the chest and arms.'),
    item(2, 'raglan', 'Raglan', 200, 'White body, sleeves in your color.'),
    item(3, 'fade', 'Low sun', 300, 'Your color, sinking into navy.'),
    item(4, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(5, 'shard', 'Shard', 350, 'Big cut shapes across the chest.'),
    item(6, 'kelp', 'Kelp', 400, 'Long fronds on dark water.'),
  ];
  const SHORTS = [
    item(0, 'stripe', 'Hem stripe', 0, 'Navy, with one stripe in your color.'),
    item(1, 'check', 'Checks', 200, 'Two sizes of check, washed out.'),
    item(2, 'leaf', 'Tropical', 350, 'Big leaves in your color.'),
    item(3, 'sunset', 'Sunset', 300, 'Navy at the waist, warm at the hem.'),
    item(4, 'retro', 'Side panel', 250, 'Curved panels down each side, white piping.'),
    item(5, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(6, 'geo', 'Tile', 300, 'Small triangles, in rows.'),
  ];
  const HELMETS = [
    item(0, 'none', 'No helmet', 0, ''),
    item(1, 'plain', 'Helmet', 400, 'Matte black, with vents and a chin strap.'),
    item(2, 'two', 'Two-tone helmet', 550, 'White over your color.'),
    item(3, 'race', 'Race helmet', 750, 'Your color, with a double stripe.'),
  ];
  const ARTS = [
    item(0, 'plain', 'Plain', 0, 'One color and a nose band.'),
    item(1, 'pin', 'Pinline', 200, 'A thin line that follows the edge.'),
    item(2, 'fade', 'Nose fade', 250, 'The two colors, sprayed into each other.'),
    item(3, 'sun', 'Low sun', 350, 'A sun going down behind bars of water.'),
    item(4, 'topo', 'Sea floor', 350, 'Depth lines of a reef, from the chart.'),
    item(5, 'shard', 'Shard', 400, 'Cut shapes from nose to tail.'),
    item(6, 'check', 'Checker', 300, 'A checkered nose and tail.'),
    item(7, 'leaf', 'Tropical', 450, 'Big leaves under the gloss.'),
    item(8, 'stringer', 'Three stringers', 250, 'Straight lines, tail to nose.'),
  ];
  const WRAPS = [
    item(0, 'none', 'No wrap', 0, 'Just the paint.'),
    item(1, 'slash', 'Slash', 500, 'Slanted bars down the sides.'),
    item(2, 'fade', 'Bow fade', 500, 'The trim color, sprayed back from the bow.'),
    item(3, 'topo', 'Sea floor', 700, 'Depth lines of a reef, from the chart.'),
    item(4, 'camo', 'Kelp camo', 800, 'Goes with the vest.'),
    item(5, 'race', 'Race day', 900, 'A wide stripe over the hood, checks at the back.'),
  ];
  const n = (list, id) => (list.find(o => o.id === id) || list[0]).n;
  // the numbers for the shaders, from what is saved in the kit. Anything missing or unknown looks like it always did
  function look(kit) {
    const k = kit || {}, B = root.Foil && root.Foil.brands, b = B && k.sponsor ? B.LIST.find(o => o.id === k.sponsor) : null;
    return { vest: n(VESTS, k.vest), top: n(TOPS, k.top), shorts: n(SHORTS, k.shorts), helmet: n(HELMETS, k.helmet), art: n(ARTS, k.art), wrap: n(WRAPS, k.wrap), brand: b ? b.n : 0 };
  }
  const API = { VESTS, TOPS, SHORTS, HELMETS, ARTS, WRAPS, look };
  if (typeof module !== 'undefined') module.exports = API; else (root.Foil = root.Foil || {}).style = API;
})(typeof window !== 'undefined' ? window : globalThis);
