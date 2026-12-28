'use strict';
// The rules on one page, to look something up: opened from the menu and from the menu under the clock during a war.
// The first war and the practice map teach; this only reminds, so keep a line to what somebody would look up. Numbers come from RULES.
(root => {
const R = Sim.RULES, F = R.final, C = R.crown, S = R.supply;
const times = n => ({ 2: 'twice', 3: 'three times', 4: 'four times' })[n] || `${n} times`, share = k => `${Math.round(k * 100)}%`;
// A picture is a piece from the tray, or what a crate shows on the map. Each line is [name, what it does, picture].
const PAGES = [
  { title: 'Goal', lines: [
    ['Win', 'Take every rival base and be the last colour, or team, on the map.'],
    ['Lose', 'Without a base you are out: your troops and walls go, and your other buildings turn grey.'],
  ] },
  { title: 'Controls', lines: [
    ['Pick up troops', 'Hold beside them until the circle covers them, or tap a bunch. Select all takes everyone.'],
    ['Send them', 'Tap the place. They fight, break walls and capture by themselves.'],
    ['Build', 'Drag a piece from the tray onto open ground, not into water, trees or a rival gate. Draw walls as a line, one at a time.'],
    ['Look around', 'Drag the map, pinch or scroll to zoom. Tap a colour at the top to see its base.'],
    ['Keyboard', 'A selects all, Esc lets go, arrows move the map, M is sound. Playing alone: space pauses, S, 1 and 2 set the speed.', null, 'keys'],
  ] },
  { title: 'Each day', lines: [
    ['The clock', `One lap is a day, ${R.daySeconds} seconds at normal speed.`],
    ['Dawn', `Everyone gets ${R.dailyWalls} walls and picks one of the same two cards. You also see tomorrow's.`],
  ] },
  { title: 'Buildings', lines: [
    ['Base', `Trains a troop every ${R.base.spawnHours} hours and makes room for ${R.base.houses}. Its gate is a ring of walls.`, 'base'],
    ['Barracks', `Trains a troop every ${R.barracks.spawnHours} hours and makes room for ${R.barracks.houses} more. With no room left, nobody is trained.`, 'barracks'],
    ['Castle', 'Your troops inside its circle roll an extra die.', 'castle'],
    ['Harbour', `Stands by inland seas and great lakes. Whoever holds it can send troops across by boat, ${share(R.harbour.speed - 1)} faster than walking. They use it by themselves when it is quicker.`, 'harbour'],
    ['Walls', `Your troops walk through, rivals must break them. They lose a third of their strength every dawn, except round your own bases. The card gives ${R.wallBundle}.`, 'wall'],
    ['Airstrike', `Lands after ${Math.round(R.strike.delay)} seconds. Everyone in the ring has an even chance to die, yours too, and walls there fall.`, 'strike'],
    ['Another look', 'In the campaign some barracks have a shape of their own, such as a quarry, a hive or a lighthouse. They still train troops.', 'hive'],
  ] },
  { title: 'Capturing', lines: [
    ['Fill the dial', `Keep a troop beside a building: ${R.barracks.captureHours} hours for a barracks or castle, ${R.base.captureHours} for a base. More troops are safer, not faster.`],
    ['Cut off', 'A building trains nobody while its dial is filling, so even a few troops at the door hurt.'],
    ['Stop a capture', 'Clear every attacker away from the building, and the dial starts over.'],
    ['Grey buildings', 'These belong to nobody. Capture them the same way.'],
  ] },
  { title: 'Fighting', lines: [
    ['Dice', 'Two troops that meet each roll a die. The higher number lives, the lower one dies.'],
    ['Extra dice', `Only your best die counts, and you roll ${R.mostDice} at most. You earn one each for:`, null, null, [
      'being in the circle of your castle', 'standing higher on a hill', 'a long run-up, or the first blow out of a forest', 'hitting from behind', 'a last stand']],
    ['A tie', 'A hit from behind wins it. Otherwise whoever stands still does, unless they are being charged.'],
    ['Idle troops', 'They run to help anything of yours under attack nearby, then walk back. In quiet moments they pull down rival walls close by.'],
  ] },
  { title: 'Ground', lines: [
    ['Forest', 'Rivals only see who is inside from close by. Nobody can charge in there.'],
    ['Hill', 'Whoever stands on a higher ring rolls an extra die. Climbing is slow. Going down is fast and needs a shorter run-up to charge.'],
    ['River', 'Wading slows troops to a third and ends a charge. Bridges do neither.'],
    ['Lakes and sea', 'Too deep to cross without a harbour. Troops walk round by themselves. Afloat they get no extra dice, and whoever fights them gets one more.'],
  ] },
  { title: 'Supply crates', intro: `Hold the ring for ${S.open} seconds to open one. Rivals in the ring stop the count.`, lines: [
    ['Reinforcements', `${S.reinforce[0]} to ${S.reinforce[1]} troops, more if you are behind.`, 'reinforce'],
    ['Airstrike', 'One to keep in your tray.', 'strike'],
    ['Double time', `Your troops move ${share(S.rushSpeed - 1)} faster for ${S.rush} seconds, and need no run-up to charge.`, 'rush'],
    ['Turncoats', `Up to ${S.turncoat} troops of your strongest rival join you.`, 'turncoat'],
  ] },
  { title: 'Wagons', lines: [
    ['Bring it home', `Falls with the crates when ${R.wagon.from} or more play. Too heavy to open where it lands. Stand by it alone for ${R.wagon.hitch} seconds, and your troops walk it to your nearest base, where ${R.wagon.troops} more climb out.`, 'wagon'],
    ['Steal it', 'A fight in its ring stops it. Drive the others off and it goes home with you instead. The dots show where it is heading.'],
  ] },
  { title: 'Strong and weak', lines: [
    ['The crown', `Marks a clear leader while three or more sides are left, or in a war of two. Take one of their buildings and troops join you at once: ${C.base} for a base, ${C.barracks} for a barracks or castle.`],
    ['Last stand', `Down to one base and under half the strength of the strongest rival, you roll an extra die near it for a day. Its gate is mended at dawn.`],
    ['Catching up', `In a war of two, the weaker player trains up to ${share(R.behind.most - 1)} faster.`],
  ] },
  { title: 'The endgame', intro: `Starts once two sides are left and ${F.from} days have passed, and on Day ${F.late + 1} at the latest.`, lines: [
    ['Faster takeovers', `Capturing goes ${times(F.capture)} as fast.`],
    ['Walls crumble', 'All of them lose half their strength every dawn, even round a base, and nobody is given new ones.'],
    ['Dawn', 'The cards are always an airstrike or a castle.'],
    ['Siege crate', `Hold its ring for ${F.open} seconds to get ${F.troops} troops and a day of siege power: walls break ${times(F.raze)} as fast, and capturing goes ${times(F.take)} as fast again.`, 'siege'],
    ['Concede', 'You can give up from the menu under the clock.'],
  ] },
  { title: 'Computer rivals', intro: 'In a single war or online, each has a way of its own. Tap its colour at the top to see which.', lines: Object.values(AI.TEMPERS).map(t => [t.is.replace(/^an? /, '').replace(/^./, c => c.toUpperCase()), `${t.way}.`]) },
  { title: 'Teams', lines: [
    ['Shared', 'Teammates use each other\'s castles, walk through each other\'s walls and see what the others see. Idle troops help teammates nearby.'],
    ['Your own', 'Troops, buildings and the morning card. Teammates\' things are edged in your colour.'],
  ] },
  { title: 'Campaign', lines: [
    ['Different here', 'Each mission has its own goal. Most have no endgame, and there walls do not wear down at dawn. In “King of the fair” and “Fridays at four” all the usual rules hold.'],
    ['Difficulty', 'Every mission is a little harder than the last. Lose one, and the next try is a bit easier. Win, and the next is a bit harder.'],
    ['Friends', 'They fight on your side in some missions, and some teach you a trick that lasts for the rest of the story.'],
  ] },
];
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
// Fills a box with the page. Pictures are drawn by render.js, so they match the map and the tray.
function fill(box) {
  box.replaceChildren(...PAGES.map(p => {
    const part = el('section'), list = el('dl'); part.append(el('h3', p.title)); if (p.intro) part.append(el('p', p.intro)); part.append(list);
    for (const [name, text, pic, cls, more] of p.lines) {
      const row = el('div', '', [pic && 'pic', cls].filter(Boolean).join(' ')), dt = el('dt', name), dd = el('dd', text);
      if (pic) { const i = el('i'); i.setAttribute('aria-hidden', 'true'); if (p.title === 'Buildings') i.innerHTML = Render.icon(pic); else i.append(Render.contents(pic)); dt.prepend(i); }
      if (more) { const ul = el('ul'); ul.append(...more.map(t => el('li', t))); dd.append(ul); }
      row.append(dt, dd); list.append(row);
    }
    return part; }));
}
root.Guide = { PAGES, fill };
})(self);
