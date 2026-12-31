// studio-ui.js - the menu, character cards and buttons of the new home screen.
import { SAMPLE_CODE } from './anime-script.js';

if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const go = (id) => $(id).scrollIntoView({ behavior: 'smooth', block: 'start' });
  const say = (text) => { $('uiMsg').textContent = text; };
  const focus = (id) => { go(id); $(id).focus({ preventScroll: true }); };

  for (const button of document.querySelectorAll('.ui-nav button')) {
    button.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.ui-nav button')) other.classList.toggle('on', other === button);
      const { go: target, href, click } = button.dataset;
      if (href) location.href = href;
      else if (click) {
        const real = $(click);
        if (real.disabled) say(click === 'download' ? 'Pehle RUN karke video banao, phir Export dabao.' : 'Video abhi ban raha hai.');
        else real.click();
        go(click === 'download' && real.disabled ? 'library' : 'status');
      } else if (target) go(target);
      else go('uiAbout');
    });
  }
  for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => {
      for (const list of document.querySelectorAll('.ui-details dl')) list.classList.toggle('on', list.id === 'detail-' + button.dataset.view);
      $('detail-' + button.dataset.view).scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  $('uiAdd').addEventListener('click', () => focus('charName'));
  $('uiGear').addEventListener('click', () => focus('aiKey'));
  // Plays the code in the box; with an empty box, the Aarav and Meera scene.
  $('uiStart').addEventListener('click', () => {
    if (!$('code').value.trim()) $('code').value = SAMPLE_CODE.rooftop;
    $('stop').click();
    $('run').click();
    go('status');
  });
}
