// The page with the rules, which guide.ts writes.
import * as Guide from '../guide.ts';
import { $ } from './elements.ts';
import { hand, session, view } from './state.ts';
import { more } from './war-menu.ts';

// The rules, over the menu or over a war. Alone, the war waits; online it goes on, so anything that needs an answer closes them.
let opener: HTMLElement | null = null;
export function rules(on: boolean) {
  if ($('rules').hidden === !on) return;
  $('rules').hidden = !on;
  if (session.demo) $('menu').hidden = on;
  if (on) {
    opener = session.demo ? $('guideBtn') : $('moreBtn');
    more(false);
    if (!session.demo) {
      hand.press = null;
      hand.fingers.clear();
      hand.pinch = null;
      hand.tool = null;
      view.gather = view.ghost = null;
      hand.panKeysDown.clear();
    }
    if (!$('guide').firstChild) Guide.fill($('guide'));
    $('rulesBack').textContent = session.demo ? 'Back' : 'Close';
    $('rules').scrollTop = 0;
    $('rules').focus({ preventScroll: true });
  } else opener!.focus({ preventScroll: true });
}

export function wireRulesPage() {
  $('guideBtn').onclick = $('rulesBtn').onclick = () => rules(true);
  $('rulesBack').onclick = () => rules(false);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('rules').hidden) {
      e.stopImmediatePropagation();
      rules(false);
    }
  });
}
