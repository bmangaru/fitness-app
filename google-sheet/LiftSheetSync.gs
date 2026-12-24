/**
 * Lift → Google Sheet (one way: the app writes, the sheet never writes back).
 *
 * Setup (once, on a computer):
 *   1. Make a new Google Sheet.
 *   2. Extensions → Apps Script. Delete what's there, paste this whole file, Save.
 *   3. Deploy → New deployment → Select type: Web app.
 *      Execute as: Me.  Who has access: Anyone.  Deploy, and allow access.
 *   4. Copy the Web app URL (ends in /exec) and paste it in Lift → Setup → Google Sheet.
 *
 * Security: the first time Lift connects, the sheet saves this phone's secret key and
 * from then on ignores anything without it. New phone or reinstalled Lift? In this editor,
 * pick resetLiftKey in the function menu at the top, click Run, then Connect again in Lift.
 *
 * If you change this script later: Deploy → Manage deployments → edit (pencil) →
 * Version: New version → Deploy. The URL stays the same.
 *
 * Layout (like your 2025 sheets): one tab per exercise, one row per workout, newest on top.
 *   Strength: Date | Workout | Set N: Weight, Reps, Set Vol, 1RM | Overall Vol | Notes
 *   Cardio:   Date | Workout | Round N: Time, Distance, Pace, Level, Cal | Total Time | Total Distance | Notes
 * A hidden last column holds the workout's id, so edits replace the row and deletes remove it.
 *
 * Skips (Round 22): a skipped exercise still gets its row, with "Skipped · Sore · your note" in
 * Notes. A "Skips" tab lists every skip in one place for analysis:
 *   Date | Workout | Exercise | Group | Muscle | Reason | Sets done | Sets planned | Note
 */

var TITLE_ROW = 1;
var GROUP_ROW = 2;
var HEAD_ROW = 3;
var FIRST_DATA = 4;
var MIN_SETS = 3;

var GROUP_COLORS = {
  push: '#4C8DF6',
  pull: '#EF5B5B',
  legs: '#F29B38',
  core: '#A879F2',
  cardio: '#3DBE7A',
  other: '#8A94A3',
};
var BLANK_RED = '#F4C7C3';

var STRENGTH = {
  per: 4,
  label: 'Set',
  heads: ['Weight', 'Reps', 'Set Vol', '1RM'],
  tail: ['Overall Vol', 'Notes'],
};
var CARDIO = {
  per: 5,
  label: 'Round',
  heads: ['Time', 'Distance', 'Pace', 'Level', 'Cal'],
  tail: ['Total Time', 'Total Distance', 'Notes'],
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    var body = JSON.parse(e.postData.contents);
    if (body.app !== 'lift') return reply({ ok: false, error: 'Not from Lift.' });
    if (!checkKey(body.key)) return reply({ ok: false, error: 'wrong key' });
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var touched = {};

    // Take out old copies first: deleted workouts and the ones being re-sent.
    var drop = (body.removed || []).slice();
    (body.workouts || []).forEach(function (w) { drop.push(w.id); });
    if (drop.length) removeIds(ss, drop, touched);

    (body.workouts || []).forEach(function (w) {
      (w.exercises || []).forEach(function (ex) {
        var sh = tabFor(ss, ex);
        writeRow(sh, ex, w);
        touched[sh.getName()] = true;
      });
      if (w.skips && w.skips.length) {
        var sk = skipsTab(ss);
        w.skips.forEach(function (s) { writeSkip(sk, s, w); });
        touched[sk.getName()] = true;
      }
    });

    Object.keys(touched).forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (sh) sortNewestFirst(sh);
    });
    removeDefaultTab(ss);
    return reply({ ok: true, wrote: (body.workouts || []).length, removed: (body.removed || []).length });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/** The first phone to connect sets the key; after that it has to match. */
function checkKey(key) {
  if (!key || String(key).length < 20) return false;
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty('LIFT_KEY');
  if (!saved) {
    props.setProperty('LIFT_KEY', String(key));
    return true;
  }
  return saved === String(key);
}

/** Run this from the editor to let a new phone connect (the next one to send gets locked in). */
function resetLiftKey() {
  PropertiesService.getScriptProperties().deleteProperty('LIFT_KEY');
  Logger.log('Key cleared. Tap Connect in Lift.');
}

/** Opening the link in a browser just says it's working. */
function doGet() {
  return reply({ ok: true, hello: 'Lift sheet sync is set up. Paste this link into Lift.' });
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- tabs ----------

function tabName(name) {
  var n = String(name || 'Exercise').replace(/[\[\]\*\?\/\\:]/g, '-').trim();
  return n.slice(0, 90) || 'Exercise';
}

function kindOf(ex) { return ex.cardio ? CARDIO : STRENGTH; }

function tabFor(ss, ex) {
  var name = tabName(ex.name);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    buildLayout(sh, ex, MIN_SETS);
  }
  var need = Math.max(MIN_SETS, ex.sets.length);
  if (setCount(sh, ex) < need) growTo(sh, ex, need);
  return sh;
}

function setCount(sh, ex) {
  var k = kindOf(ex);
  var lastCol = sh.getLastColumn();
  if (lastCol < 1) return 0;
  var heads = sh.getRange(HEAD_ROW, 1, 1, lastCol).getValues()[0];
  return heads.filter(function (h) { return h === k.heads[0]; }).length;
}

function idCol(sets, k) { return 3 + sets * k.per + k.tail.length; }

function buildLayout(sh, ex, sets) {
  var k = kindOf(ex);
  var color = GROUP_COLORS[ex.group] || GROUP_COLORS.other;
  var width = idCol(sets, k);
  sh.clear();
  sh.getRange(TITLE_ROW, 1).setValue('Exercise: ' + ex.name).setFontWeight('bold').setFontSize(14).setFontColor('#FFFFFF');
  sh.getRange(TITLE_ROW, 1, 1, width).setBackground(color);
  sh.setTabColor(color);
  writeHeaders(sh, ex, sets);
  sh.setFrozenRows(HEAD_ROW);
  sh.setFrozenColumns(2);
  sh.setColumnWidth(1, 100);
  sh.setColumnWidth(2, 130);
}

function writeHeaders(sh, ex, sets) {
  var k = kindOf(ex);
  var width = idCol(sets, k);
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  var groupRow = sh.getRange(GROUP_ROW, 1, 1, sh.getMaxColumns());
  groupRow.breakApart().clearContent();
  var heads = ['Date', 'Workout'];
  for (var i = 0; i < sets; i++) {
    var c = 3 + i * k.per;
    sh.getRange(GROUP_ROW, c, 1, k.per).merge().setValue(k.label + ' ' + (i + 1)).setHorizontalAlignment('center');
    heads = heads.concat(k.heads);
  }
  heads = heads.concat(k.tail).concat(['id']);
  sh.getRange(HEAD_ROW, 1, 1, sh.getMaxColumns()).clearContent();
  sh.getRange(HEAD_ROW, 1, 1, heads.length).setValues([heads]);
  sh.getRange(GROUP_ROW, 1, 2, width).setFontWeight('bold').setBackground('#EFEFEF');
  var color = GROUP_COLORS[ex.group] || GROUP_COLORS.other;
  sh.getRange(TITLE_ROW, 1, 1, width).setBackground(color);
  sh.hideColumns(width);
}

/** More sets than the tab has room for: add a set group before the totals. */
function growTo(sh, ex, sets) {
  var k = kindOf(ex);
  var have = setCount(sh, ex);
  var at = 3 + have * k.per; // first totals column
  sh.showColumns(idCol(have, k));
  sh.insertColumnsBefore(at, (sets - have) * k.per);
  writeHeaders(sh, ex, sets);
  refreshFormulas(sh, ex, sets);
  applyFormatting(sh, ex, sets);
}

// ---------- rows ----------

function writeRow(sh, ex, w) {
  var k = kindOf(ex);
  var sets = setCount(sh, ex);
  var width = idCol(sets, k);
  var row = new Array(width).fill('');
  row[0] = new Date(w.date);
  row[1] = w.name || '';
  ex.sets.forEach(function (s, i) {
    var c = 2 + i * k.per;
    if (ex.cardio) {
      row[c] = s.seconds ? s.seconds / 86400 : '';
      row[c + 1] = s.miles || '';
      row[c + 3] = s.level || '';
      row[c + 4] = s.calories || '';
    } else {
      row[c] = s.weight;
      row[c + 1] = s.reps;
    }
  });
  row[width - 2] = [skipText(ex.skip), w.notes || ''].filter(function (x) { return x; }).join(' · ');
  row[width - 1] = w.id;
  var r = Math.max(sh.getLastRow() + 1, FIRST_DATA);
  sh.getRange(r, 1, 1, width).setValues([row]);
  refreshFormulas(sh, ex, sets, r, 1);
  if (sh.getLastRow() === FIRST_DATA) applyFormatting(sh, ex, sets);
}

/** Formulas are row-relative (R1C1), so they stay right through sorting and growing. */
function refreshFormulas(sh, ex, sets, fromRow, rows) {
  var k = kindOf(ex);
  var first = fromRow || FIRST_DATA;
  var n = rows || sh.getLastRow() - FIRST_DATA + 1;
  if (n < 1) return;
  for (var i = 0; i < sets; i++) {
    var c = 3 + i * k.per;
    if (ex.cardio) {
      // Pace = time ÷ distance (min per mile).
      sh.getRange(first, c + 2, n, 1).setFormulaR1C1('=IF(AND(N(R[0]C[-2])>0,N(R[0]C[-1])>0),R[0]C[-2]/R[0]C[-1],"")');
    } else {
      sh.getRange(first, c + 2, n, 1).setFormulaR1C1('=N(R[0]C[-2])*N(R[0]C[-1])');
      sh.getRange(first, c + 3, n, 1).setFormulaR1C1('=IF(AND(N(R[0]C[-3])>0,N(R[0]C[-2])>0),ROUND(R[0]C[-3]*(1+R[0]C[-2]/30),1),0)');
    }
  }
  var tot = 3 + sets * k.per;
  var cells = function (offset) {
    var parts = [];
    for (var j = 0; j < sets; j++) parts.push('N(R[0]C[' + (3 + j * k.per + offset - tot) + '])');
    return parts.join('+');
  };
  if (ex.cardio) {
    sh.getRange(first, tot, n, 1).setFormulaR1C1('=' + cells(0));
    sh.getRange(first, tot + 1, n, 1).setFormulaR1C1('=' + cells(1).replace(/C\[(-?\d+)\]/g, function (m, d) { return 'C[' + (Number(d) - 1) + ']'; }));
  } else {
    sh.getRange(first, tot, n, 1).setFormulaR1C1('=' + cells(2));
  }
  numberFormats(sh, ex, sets, first, n);
}

function numberFormats(sh, ex, sets, first, n) {
  var k = kindOf(ex);
  sh.getRange(first, 1, n, 1).setNumberFormat('m/d/yyyy');
  for (var i = 0; i < sets; i++) {
    var c = 3 + i * k.per;
    if (ex.cardio) {
      sh.getRange(first, c, n, 1).setNumberFormat('[m]:ss');
      sh.getRange(first, c + 1, n, 1).setNumberFormat('0.00');
      sh.getRange(first, c + 2, n, 1).setNumberFormat('[m]:ss');
    } else {
      sh.getRange(first, c + 2, n, 2).setNumberFormat('0.#');
    }
  }
  var tot = 3 + sets * k.per;
  if (ex.cardio) {
    sh.getRange(first, tot, n, 1).setNumberFormat('[h]:mm:ss');
    sh.getRange(first, tot + 1, n, 1).setNumberFormat('0.00');
  } else {
    sh.getRange(first, tot, n, 1).setNumberFormat('#,##0');
  }
}

function sortNewestFirst(sh) {
  var last = sh.getLastRow();
  if (last <= FIRST_DATA) return;
  sh.getRange(FIRST_DATA, 1, last - FIRST_DATA + 1, sh.getLastColumn()).sort({ column: 1, ascending: false });
}

/** Remove every row whose hidden id matches, on every Lift tab. */
function removeIds(ss, ids, touched) {
  var want = {};
  ids.forEach(function (id) { want[id] = true; });
  ss.getSheets().forEach(function (sh) {
    var last = sh.getLastRow();
    var cols = sh.getLastColumn();
    if (last < FIRST_DATA || cols < 1) return;
    var heads = sh.getRange(HEAD_ROW, 1, 1, cols).getValues()[0];
    var col = heads.indexOf('id') + 1;
    if (!col) return;
    var vals = sh.getRange(FIRST_DATA, col, last - FIRST_DATA + 1, 1).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      if (want[vals[i][0]]) {
        sh.deleteRow(FIRST_DATA + i);
        touched[sh.getName()] = true;
      }
    }
  });
}

// ---------- colors (your 2025 look) ----------

function applyFormatting(sh, ex, sets) {
  var k = kindOf(ex);
  var rows = Math.max(sh.getMaxRows() - FIRST_DATA + 1, 1);
  var rules = [];
  var blankCols = [];
  var scaleCols = [];
  for (var i = 0; i < sets; i++) {
    var c = 3 + i * k.per;
    if (ex.cardio) {
      blankCols.push(c, c + 1);
    } else {
      blankCols.push(c, c + 1, c + 2, c + 3);
      scaleCols.push(c + 3); // 1RM
    }
  }
  var tot = 3 + sets * k.per;
  scaleCols.push(tot);
  if (ex.cardio) scaleCols.push(tot + 1);

  // Light red for a zero or empty set, only on rows that have a date.
  blankCols.forEach(function (c) {
    var range = sh.getRange(FIRST_DATA, c, rows, 1);
    var a1 = range.getCell(1, 1).getA1Notation().replace(/\d+/, '');
    var date = 'A' + FIRST_DATA;
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND($' + date + '<>"",N(' + a1 + FIRST_DATA + ')=0)')
        .setBackground(BLANK_RED)
        .setRanges([range])
        .build(),
    );
  });
  // Color scales: low to high, like your volume and 1RM columns.
  scaleCols.forEach(function (c) {
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .setGradientMinpoint('#FFFFFF')
        .setGradientMidpointWithValue('#FFE599', SpreadsheetApp.InterpolationType.PERCENTILE, '50')
        .setGradientMaxpoint('#57BB8A')
        .setRanges([sh.getRange(FIRST_DATA, c, rows, 1)])
        .build(),
    );
  });
  sh.setConditionalFormatRules(rules);
}

// ---------- skips ----------

var SKIPS = 'Skips';
var SKIP_HEADS = ['Date', 'Workout', 'Exercise', 'Group', 'Muscle', 'Reason', 'Sets done', 'Sets planned', 'Note', 'id'];

/** "Skipped · Sore · Left forearm" or "2 of 3 sets, rest skipped · No time" for the Notes column. */
function skipText(skip) {
  if (!skip) return '';
  var head = skip.done ? skip.done + ' of ' + skip.planned + ' sets, rest skipped' : 'Skipped';
  return [head, skip.reason, skip.note].filter(function (x) { return x; }).join(' · ');
}

/** The Skips tab, made the first time: same rows as the exercise tabs (title, blank, headings). */
function skipsTab(ss) {
  var sh = ss.getSheetByName(SKIPS);
  if (sh) return sh;
  sh = ss.insertSheet(SKIPS);
  var width = SKIP_HEADS.length;
  sh.getRange(TITLE_ROW, 1).setValue('Skipped exercises').setFontWeight('bold').setFontSize(14).setFontColor('#FFFFFF');
  sh.getRange(TITLE_ROW, 1, 1, width).setBackground('#8A94A3');
  sh.getRange(GROUP_ROW, 1).setValue('Why exercises were skipped, for spotting patterns (soreness, injuries).');
  sh.getRange(HEAD_ROW, 1, 1, width).setValues([SKIP_HEADS]).setFontWeight('bold').setBackground('#EFEFEF');
  sh.setTabColor('#8A94A3');
  sh.setFrozenRows(HEAD_ROW);
  sh.setColumnWidth(1, 100);
  sh.setColumnWidth(3, 160);
  sh.setColumnWidth(9, 320);
  sh.hideColumns(width);
  return sh;
}

function writeSkip(sh, s, w) {
  var row = [new Date(w.date), w.name || '', s.exercise || '', s.group || '', s.muscle || '', s.reason || '', s.done || 0, s.planned || 0, s.note || '', w.id];
  var r = Math.max(sh.getLastRow() + 1, FIRST_DATA);
  sh.getRange(r, 1, 1, row.length).setValues([row]);
  sh.getRange(r, 1).setNumberFormat('m/d/yyyy');
}

function removeDefaultTab(ss) {
  var s1 = ss.getSheetByName('Sheet1');
  if (s1 && ss.getSheets().length > 1 && s1.getLastRow() === 0) ss.deleteSheet(s1);
}
