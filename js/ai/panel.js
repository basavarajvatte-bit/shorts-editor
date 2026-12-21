// panel.js - the "AI Edit" panel: paste, check, apply.
// Only this file (plus contactSheet.js) touches the DOM in the script system.

import { parseScriptText } from './parse.js';
import { validateScript } from './validate.js';
import { applyScript } from './apply.js';
import { buildGuide } from './guide.js';
import { LOOK_NAMES } from './grades.js';
import { buildProjectInfo, infoSizeText } from './projectInfo.js';
import { makeContactSheet } from './contactSheet.js';

function el(id) {
  return document.getElementById(id);
}

function listHtml(items, className) {
  const list = document.createElement('ul');
  list.className = className;
  for (const item of items) {
    const row = document.createElement('li');
    row.textContent = item.message + (item.path ? '  (' + item.path + ')' : '');
    list.append(row);
  }
  return list;
}

export function createAiPanel({ project, actions }) {
  const ui = {
    panel: el('aiPanel'),
    button: el('aiBtn'),
    text: el('aiText'),
    check: el('aiCheckBtn'),
    apply: el('aiApplyBtn'),
    clear: el('aiClearBtn'),
    paste: el('aiPasteBtn'),
    guide: el('aiGuideBtn'),
    info: el('aiInfoBtn'),
    sheet: el('aiSheetBtn'),
    status: el('aiStatus'),
    summary: el('aiSummary'),
    errors: el('aiErrors'),
    warnings: el('aiWarnings'),
    infos: el('aiInfos'),
    copyErrors: el('aiCopyErrorsBtn'),
    history: el('aiHistory'),
    infoSize: el('aiInfoSize'),
    sheetOptions: el('aiSheetOptions'),
    sheetSource: el('aiSheetSource'),
    sheetFrames: el('aiSheetFrames'),
    sheetGo: el('aiSheetGoBtn'),
    sheetMode: el('aiSheetMode'),
    looksBtn: el('looksBtn'),
    looksStrip: el('looksStrip'),
  };

  let result = null;   // the last validation result
  let busy = false;

  function toast(text) {
    if (actions.toast) actions.toast(text);
  }

  async function copyText(text, what) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast('Copied ' + what + '.');
        return true;
      }
    } catch (err) {
      // fall through to the message below
    }
    toast('Could not copy. Select the text and copy it by hand.');
    return false;
  }

  function setStatus(kind, text) {
    if (!ui.status) return;
    ui.status.textContent = text;
    ui.status.dataset.kind = kind;
  }

  function clearLists() {
    for (const node of [ui.errors, ui.warnings, ui.infos]) {
      if (node) node.replaceChildren();
    }
    if (ui.copyErrors) ui.copyErrors.hidden = true;
    if (ui.summary) ui.summary.textContent = '';
  }

  function showResult(checked) {
    clearLists();
    if (!checked) {
      // The looks strip: one small picture per look, drawn one at a time so the
  // phone never holds 18 frames in memory at once.
  async function showLooks() {
    if (!ui.looksStrip) return;
    if (!ui.looksStrip.hidden) {
      ui.looksStrip.hidden = true;
      ui.looksStrip.replaceChildren();
      return;
    }
    const frame = actions.currentFrame ? actions.currentFrame() : null;
    if (!frame) {
      toast('Add a clip and put the playhead on it first.');
      return;
    }

    ui.looksStrip.hidden = false;
    ui.looksStrip.replaceChildren();
    const tiles = [];

    for (const name of LOOK_NAMES) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'look-tile';
      tile.title = name;

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = Math.round(96 / (frame.aspect || 0.5625));
      tile.append(canvas);
      const label = document.createElement('span');
      label.textContent = name.replace(/_/g, ' ');
      tile.append(label);

      tile.addEventListener('click', () => {
        copyText(name, 'the look name');
      });

      ui.looksStrip.append(tile);
      tiles.push({ tile, canvas, name });
    }

    // Draw them one by one, yielding between tiles.
    for (const entry of tiles) {
      if (!actions.drawLook) continue;
      await actions.drawLook(entry.canvas, entry.name, 0.6);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (ui.looksBtn) ui.looksBtn.addEventListener('click', () => { showLooks(); });

  setStatus('none', 'No script checked yet.');
      if (ui.apply) ui.apply.disabled = true;
      return;
    }

    const { errors, warnings, infos, summary } = checked;
    if (errors.length) {
      setStatus('bad', 'Needs fixing');
      if (ui.errors) ui.errors.append(listHtml(errors, 'ai-list ai-list-error'));
      if (ui.copyErrors) ui.copyErrors.hidden = false;
    } else if (warnings.length) {
      setStatus('warn', 'Ready, with notes');
      if (ui.warnings) ui.warnings.append(listHtml(warnings, 'ai-list ai-list-warn'));
    } else {
      setStatus('good', 'Ready to apply');
    }

    if (!errors.length && warnings.length && ui.warnings) {
      ui.warnings.append(listHtml(warnings, 'ai-list ai-list-warn'));
    }
    if (infos.length && ui.infos) ui.infos.append(listHtml(infos, 'ai-list ai-list-info'));

    if (ui.summary && summary) ui.summary.textContent = summary;
    if (ui.apply) ui.apply.disabled = errors.length > 0 || busy;
  }

  function check() {
    const text = ui.text ? ui.text.value : '';
    const parsed = parseScriptText(text);
    if (!parsed.ok) {
      result = { ok: false, errors: parsed.errors, warnings: parsed.warnings, infos: parsed.infos, summary: '', normalized: null };
      showResult(result);
      return result;
    }

    const checked = validateScript(parsed.value, {
      labels: { video: project.videoLabels(), audio: project.audioLabels() },
      knownIds: {
        timeline: project.getSegments().map((segment) => segment.id),
        layers: project.getOverlays().map((overlay) => overlay.id),
        cues: project.getCaptions().cues.map((cue) => cue.id),
      },
    });

    result = {
      ok: checked.ok,
      errors: [...parsed.errors, ...checked.errors],
      warnings: [...parsed.warnings, ...checked.warnings],
      infos: [...parsed.infos, ...checked.infos],
      summary: checked.summary,
      normalized: checked.normalized,
    };
    showResult(result);
    return result;
  }

  async function apply() {
    if (!result || !result.ok || !result.normalized || busy) return;

    const normalized = result.normalized;
    const isReplace = normalized.mode !== 'update';
    const itemCount = project.getSegments().length;
    const hasText = project.getOverlays().length > 0 || project.getCaptions().cues.length > 0;

    if (isReplace && (itemCount > 3 || hasText)) {
      const go = await actions.confirm({
        title: 'Replace the current edit?',
        message: 'This will replace your current edit. You can Undo.',
        confirmLabel: 'Replace',
        cancelLabel: 'Cancel',
      });
      if (!go) return;
    }

    const applied = applyScript(normalized, project);
    if (!applied.ok) {
      setStatus('bad', 'Needs fixing');
      if (ui.errors) ui.errors.append(listText(applied.error));
      return;
    }

    project.recordScript({
      name: normalized.name || 'Script',
      time: Date.now(),
      mode: normalized.mode,
      summary: result.summary,
      textSize: (ui.text ? ui.text.value.length : 0),
      ok: true,
    }, ui.text ? ui.text.value : '');

    result = null;
    clearLists();
    setStatus('good', 'Applied');
    if (ui.apply) ui.apply.disabled = true;

    actions.afterApply();
    toast('Done. Tap Undo to go back.');
    renderHistory();
  }

  function listText(text) {
    const list = document.createElement('ul');
    list.className = 'ai-list ai-list-error';
    const row = document.createElement('li');
    row.textContent = text;
    list.append(row);
    return list;
  }

  function copyErrors() {
    if (!result) return;
    const lines = ['The Shorts Editor app rejected your script. Fix exactly these problems and send the COMPLETE corrected script again (one JSON block).', ''];
    const all = [...result.errors, ...result.warnings].map((item) => ({
      severity: item.severity,
      path: item.path,
      message: item.message,
    }));
    lines.push(JSON.stringify(all, null, 1));
    lines.push('');
    lines.push('Start of the script:');
    lines.push((ui.text ? ui.text.value : '').slice(0, 200));
    lines.push('');
    lines.push('App build: Phase 8 · stage 2g');
    copyText(lines.join('\n'), 'the errors');
  }

  function renderHistory() {
    if (!ui.history) return;
    const scripts = project.getScripts();
    ui.history.replaceChildren();
    if (!scripts.log.length) {
      const empty = document.createElement('p');
      empty.className = 'note';
      empty.textContent = 'No scripts applied yet.';
      ui.history.append(empty);
      return;
    }

    scripts.log.slice(0, 5).forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = 'ai-history-row';

      const title = document.createElement('span');
      title.className = 'ai-history-name';
      title.textContent = entry.name + ' · ' + entry.mode;
      row.append(title);

      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn small';
      again.textContent = 'Copy again';
      again.addEventListener('click', () => {
        const texts = project.getScripts().texts;
        const found = texts.find((item) => item.time === entry.time);
        if (found) {
          ui.text.value = found.text;
          copyText(found.text, 'the script');
        } else {
          toast('That script is no longer kept.');
        }
      });
      row.append(again);

      ui.history.append(row);
    });
  }

  function refresh() {
    const hasVideos = project.videoLabels().length > 0;
    if (ui.info) ui.info.disabled = !hasVideos;
    if (ui.sheet) ui.sheet.disabled = !hasVideos;
    renderHistory();
  }

  // --- wiring ---------------------------------------------------------

  if (ui.button) {
    ui.button.addEventListener('click', () => {
      const hidden = ui.panel.hidden;
      ui.panel.hidden = !hidden;
      if (hidden) {
        refresh();
        actions.scroll(ui.panel);
      }
    });
  }

  if (ui.check) ui.check.addEventListener('click', () => check());
  if (ui.apply) ui.apply.addEventListener('click', () => apply());
  if (ui.clear) {
    ui.clear.addEventListener('click', () => {
      ui.text.value = '';
      result = null;
      clearLists();
      // The looks strip: one small picture per look, drawn one at a time so the
  // phone never holds 18 frames in memory at once.
  async function showLooks() {
    if (!ui.looksStrip) return;
    if (!ui.looksStrip.hidden) {
      ui.looksStrip.hidden = true;
      ui.looksStrip.replaceChildren();
      return;
    }
    const frame = actions.currentFrame ? actions.currentFrame() : null;
    if (!frame) {
      toast('Add a clip and put the playhead on it first.');
      return;
    }

    ui.looksStrip.hidden = false;
    ui.looksStrip.replaceChildren();
    const tiles = [];

    for (const name of LOOK_NAMES) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'look-tile';
      tile.title = name;

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = Math.round(96 / (frame.aspect || 0.5625));
      tile.append(canvas);
      const label = document.createElement('span');
      label.textContent = name.replace(/_/g, ' ');
      tile.append(label);

      tile.addEventListener('click', () => {
        copyText(name, 'the look name');
      });

      ui.looksStrip.append(tile);
      tiles.push({ tile, canvas, name });
    }

    // Draw them one by one, yielding between tiles.
    for (const entry of tiles) {
      if (!actions.drawLook) continue;
      await actions.drawLook(entry.canvas, entry.name, 0.6);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (ui.looksBtn) ui.looksBtn.addEventListener('click', () => { showLooks(); });

  setStatus('none', 'No script checked yet.');
      if (ui.apply) ui.apply.disabled = true;
    });
  }

  if (ui.paste) {
    ui.paste.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard');
        const text = await navigator.clipboard.readText();
        if (!text) {
          toast('The clipboard is empty. Long-press the box and paste by hand.');
          return;
        }
        ui.text.value = text;
        toast('Pasted.');
      } catch (err) {
        toast('Pasting is blocked here. Long-press the box and paste by hand.');
      }
    });
  }

  if (ui.guide) ui.guide.addEventListener('click', () => copyText(buildGuide(), 'the guide for Claude'));

  if (ui.info) {
    ui.info.addEventListener('click', () => {
      const built = buildProjectInfo(project, { build: 'Phase 8 · stage 2g' });
      if (ui.infoSize) ui.infoSize.textContent = 'Info is ' + infoSizeText(built.bytes) + '.';
      copyText(built.text, 'the info (' + infoSizeText(built.bytes) + ')');
    });
  }

  if (ui.copyErrors) ui.copyErrors.addEventListener('click', () => copyErrors());

  if (ui.sheet) {
    ui.sheet.addEventListener('click', () => {
      if (ui.sheetOptions) ui.sheetOptions.hidden = !ui.sheetOptions.hidden;
      if (!ui.sheetOptions.hidden && ui.sheetSource) {
        ui.sheetSource.replaceChildren();
        const whole = document.createElement('option');
        whole.value = 'whole';
        whole.textContent = 'Whole edit';
        ui.sheetSource.append(whole);
        for (const segment of project.getSegments()) {
          const label = project.labelForSourceId(segment.sourceId);
          const option = document.createElement('option');
          option.value = segment.id;
          option.textContent = (label || 'clip') + ' · ' + segment.id;
          ui.sheetSource.append(option);
        }
      }
    });
  }

  if (ui.sheetGo) {
    ui.sheetGo.addEventListener('click', async () => {
      const choice = ui.sheetSource.value;
      const mode = ui.sheetMode ? ui.sheetMode.value : 'graded';
      const count = Number(ui.sheetFrames.value) || 12;

      // A single clip means its own part of the timeline; "whole" means all of it.
      let start = 0;
      let end = project.totalDuration();
      let title = 'the whole edit';
      if (choice !== 'whole') {
        const segments = project.getSegments();
        const segment = segments.find((entry) => entry.id === choice);
        if (!segment) {
          toast('That clip is not on the timeline.');
          return;
        }
        start = project.timelineTimeOf(segment.id, segment.inPoint) || 0;
        end = start + project.durationOf(segment);
        const label = project.labelForSourceId(segment.sourceId);
        title = label || 'the clip';
      }

      busy = true;
      if (ui.apply) ui.apply.disabled = true;
      toast('Making the picture...');
      try {
        const blob = await makeContactSheet({
          player: actions.player(),
          project,
          mode,
          start,
          end,
          count,
          title,
        });
        if (!blob) {
          toast('The picture could not be made.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'contact-sheet-' + mode + '.jpg';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 20000);
        toast('Picture saved.');
      } catch (err) {
        toast('The picture could not be made.');
      } finally {
        busy = false;
        refresh();
        if (result && result.ok) ui.apply.disabled = false;
      }
    });
  }

  // The looks strip: one small picture per look, drawn one at a time so the
  // phone never holds 18 frames in memory at once.
  async function showLooks() {
    if (!ui.looksStrip) return;
    if (!ui.looksStrip.hidden) {
      ui.looksStrip.hidden = true;
      ui.looksStrip.replaceChildren();
      return;
    }
    const frame = actions.currentFrame ? actions.currentFrame() : null;
    if (!frame) {
      toast('Add a clip and put the playhead on it first.');
      return;
    }

    ui.looksStrip.hidden = false;
    ui.looksStrip.replaceChildren();
    const tiles = [];

    for (const name of LOOK_NAMES) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'look-tile';
      tile.title = name;

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = Math.round(96 / (frame.aspect || 0.5625));
      tile.append(canvas);
      const label = document.createElement('span');
      label.textContent = name.replace(/_/g, ' ');
      tile.append(label);

      tile.addEventListener('click', () => {
        copyText(name, 'the look name');
      });

      ui.looksStrip.append(tile);
      tiles.push({ tile, canvas, name });
    }

    // Draw them one by one, yielding between tiles.
    for (const entry of tiles) {
      if (!actions.drawLook) continue;
      await actions.drawLook(entry.canvas, entry.name, 0.6);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (ui.looksBtn) ui.looksBtn.addEventListener('click', () => { showLooks(); });

  setStatus('none', 'No script checked yet.');
  if (ui.apply) ui.apply.disabled = true;
  renderHistory();

  // Locked while exporting, and while captions are being made.
  function setLocked(locked, applyOnly) {
    const targets = [ui.check, ui.clear, ui.paste, ui.guide, ui.info, ui.sheet, ui.sheetGo, ui.text];
    for (const node of targets) if (node) node.disabled = !!locked;
    if (ui.apply) ui.apply.disabled = !!locked || !!(applyOnly || (result && result.errors.length));
  }

  return {
    refresh,
    check,
    apply,
    setLocked,
    open: () => { ui.panel.hidden = false; refresh(); },
  };
}
