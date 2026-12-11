/* Regex Lab — daily build 2026-12-11, Adeyanju Adeola.
   A regular-expression workbench: live matching, highlighted results and a
   plain-English explanation of the pattern. Runs entirely in the browser —
   no network calls, no dependencies, works from file:// and from Pages. */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Constants
   * ------------------------------------------------------------------ */

  var LS_KEY = 'regexlab.session.v1';
  var MAX_RENDER = 200;

  var AMP = String.fromCharCode(38);

  var FLAGS = [
    { key: 'g', note: 'global — find every match, not just the first' },
    { key: 'i', note: 'ignore case — A matches a as well' },
    { key: 'm', note: 'multiline — the anchors ^ and $ match at every line' },
    { key: 's', note: 'dot all — the dot also matches a line break' },
    { key: 'u', note: 'unicode — the pattern and the text are read as unicode' },
    { key: 'y', note: 'sticky — the match must start exactly where the last one ended' }
  ];

  var PRESETS = [
    {
      id: 'email',
      label: 'Email',
      pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}',
      flags: 'gi',
      note: 'Two real addresses match; the broken ones do not.',
      text: 'Write to ada@example.com or grace.hopper@lab.ng about the invoice.\nBroken: not-an-email@ and @nope.com'
    },
    {
      id: 'url',
      label: 'URL',
      pattern: 'https?:\\/\\/[^\\s/$.?#].[^\\s]*',
      flags: 'gi',
      note: 'Only the two http and https links match.',
      text: 'See https://adeyanju-adeola24.github.io/daily-builds/ and http://example.com/page?q=1\nNot a url: ftp://old.server or example.com'
    },
    {
      id: 'date',
      label: 'ISO date',
      pattern: '\\d{4}-\\d{2}-\\d{2}',
      flags: 'g',
      note: 'The three ISO dates match; the other two formats do not.',
      text: 'Shipped 2026-12-08, reviewed 2026-12-09, released 2026-01-01.\nAlso seen: 08/12/2026 and Dec 8 2026.'
    },
    {
      id: 'ipv4',
      label: 'IPv4',
      pattern: '(?<![\\d.])(?:(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)(?![\\d.])',
      flags: 'g',
      note: 'Lookbehind and lookahead keep 256.1.1.1 from matching.',
      text: 'Host 192.168.1.10 answered, gateway 10.0.0.1, public 8.8.8.8.\nInvalid: 256.1.1.1 and 192.168.1.'
    },
    {
      id: 'colour',
      label: 'Hex colour',
      pattern: '#(?:[0-9a-f]{3}|[0-9a-f]{6})\\b',
      flags: 'gi',
      note: 'Three and six digit colours match; the seven digit one does not.',
      text: 'Palette: #ff5c35, #101319, #FFF and #a1b2c3d (too long).'
    },
    {
      id: 'phone',
      label: 'Nigerian phone',
      pattern: '(?:\\+?234|0)[789][01]\\d{8}',
      flags: 'g',
      note: 'Both real numbers match; the spaced and short ones do not.',
      text: 'Call +2348012345678 or 08012345678.\nNot matched: +234 801 234 5678 and 0812.'
    },
    {
      id: 'slug',
      label: 'Slug',
      pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
      flags: 'gm',
      note: 'The multiline flag makes the anchors work line by line.',
      text: 'daily-builds\nprojects\n2026-12-11-regexlab\nblog/my-post\nblog/My Post\nblog--double'
    },
    {
      id: 'password',
      label: 'Strong password',
      pattern: '(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[\\W_]).{12,}',
      flags: 'gm',
      note: 'One strong password and two weak ones — only the strong one matches.',
      text: 'Tr0ub4dor&3xyz\npassword123\nPassw0rd'
    }
  ];

  var SAMPLE = {
    pattern: '(?<user>[\\w.+-]+)@(?<host>[\\w-]+)\\.(?<tld>\\w+)',
    flags: 'g',
    text: 'ada@example.com\ngrace.hopper@lab.ng\nnot-an-email@ and @nope.com'
  };

  var ERROR_HINTS = [
    { re: /Unterminated group/i, hint: 'a group was opened with a bracket and never closed' },
    { re: /Unterminated character class/i, hint: 'a square bracket was opened and never closed' },
    { re: /Nothing to repeat/i, hint: 'a quantifier has nothing in front of it to repeat' },
    { re: /Invalid escape/i, hint: 'that escape sequence is not valid' },
    { re: /Invalid group/i, hint: 'that group syntax is not valid' },
    { re: /duplicate/i, hint: 'a named group is used twice with the same name' }
  ];

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */

  function el(id) { return document.getElementById(id); }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, AMP + '#38;')
      .replace(/</g, AMP + '#60;')
      .replace(/>/g, AMP + '#62;');
  }

  function now() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }

  function store(key, value) {
    try {
      if (value === undefined) {
        var raw = window.localStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      }
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* private mode — the lab still works, it just forgets */
    }
    return null;
  }

  var SUPPORTS_INDICES = (function () {
    try { new RegExp('a', 'd'); return true; } catch (e) { return false; }
  })();

  /* ------------------------------------------------------------------ *
   * Pattern tokeniser and explainer
   * ------------------------------------------------------------------ */

  function readEscape(pattern, i) {
    var next = pattern.charAt(i + 1);
    if (next === '') return { type: 'literal', raw: '\\', desc: 'a literal backslash' };

    if (/[1-9]/.test(next)) {
      return { type: 'backref', raw: '\\' + next, desc: 'the same text that group ' + next + ' captured' };
    }

    if (next === 'k') {
      var mk = /^\\k<([^>]+)>/.exec(pattern.slice(i));
      if (mk) return { type: 'backref', raw: mk[0], desc: 'the same text that the group named "' + mk[1] + '" captured' };
      return { type: 'literal', raw: '\\k', desc: 'the literal characters backslash and k' };
    }

    if (next === 'b') return { type: 'boundary', raw: '\\b', desc: 'a word boundary — the edge between a word character and something else' };
    if (next === 'B') return { type: 'boundary', raw: '\\B', desc: 'anywhere that is not a word boundary' };

    if ('dDwWsS'.indexOf(next) !== -1) {
      var shorthand = {
        d: 'any digit, 0 to 9',
        D: 'any character that is not a digit',
        w: 'any word character — a letter, a digit or an underscore',
        W: 'any character that is not a word character',
        s: 'any whitespace — space, tab, newline or carriage return',
        S: 'any character that is not whitespace'
      };
      return { type: 'shorthand', raw: '\\' + next, desc: shorthand[next] };
    }

    if (next === 'p' || next === 'P') {
      var mp = /^\\[pP]\{([^}]*)\}/.exec(pattern.slice(i));
      if (mp) {
        return {
          type: 'property',
          raw: mp[0],
          desc: (next === 'p' ? 'any character with the Unicode property ' : 'any character without the Unicode property ') + mp[1]
        };
      }
      return { type: 'property', raw: '\\' + next, desc: 'a Unicode property escape' };
    }

    if (next === 'x') {
      var mx = /^\\x([0-9a-fA-F]{2})/.exec(pattern.slice(i));
      if (mx) return { type: 'escape', raw: mx[0], desc: 'the character with hex code ' + mx[1] };
    }

    if (next === 'u') {
      var mu = /^\\u\{([0-9a-fA-F]+)\}/.exec(pattern.slice(i));
      if (mu) return { type: 'escape', raw: mu[0], desc: 'the character with Unicode code U+' + mu[1].toUpperCase() };
      var mu2 = /^\\u([0-9a-fA-F]{4})/.exec(pattern.slice(i));
      if (mu2) return { type: 'escape', raw: mu2[0], desc: 'the character with Unicode code U+' + mu2[1].toUpperCase() };
    }

    if (next === 'c') {
      var mc = /^\\c([A-Za-z])/.exec(pattern.slice(i));
      if (mc) return { type: 'escape', raw: mc[0], desc: 'the control character Ctrl-' + mc[1].toUpperCase() };
    }

    var ctrl = {
      n: 'a newline character',
      r: 'a carriage return',
      t: 'a tab character',
      f: 'a form feed',
      v: 'a vertical tab',
      '0': 'a null character'
    };
    if (Object.prototype.hasOwnProperty.call(ctrl, next)) {
      return { type: 'escape', raw: '\\' + next, desc: ctrl[next] };
    }

    return { type: 'literal', raw: '\\' + next, desc: 'the literal character "' + next + '"' };
  }

  function readCharClass(pattern, i) {
    var j = i + 1;
    var negated = false;
    var raw = '[';
    if (pattern.charAt(j) === '^') { negated = true; raw += '^'; j++; }

    var items = [];
    var first = true;

    while (j < pattern.length) {
      var c = pattern.charAt(j);
      if (c === ']' && !first) break;
      first = false;

      if (c === '\\') {
        var esc = readEscape(pattern, j);
        raw += esc.raw;
        j += esc.raw.length;
        items.push(esc.raw);
        continue;
      }

      raw += c;
      j++;

      if (pattern.charAt(j) === '-' && pattern.charAt(j + 1) !== ']' && j + 1 < pattern.length) {
        raw += '-';
        j++;
        var end = pattern.charAt(j);
        raw += end;
        j++;
        items.push(c + '-' + end);
        continue;
      }

      items.push(c);
    }

    raw += ']';
    var set = items.join(' ');
    var desc = negated
      ? 'a character class — matches one character that is not in this set: ' + set
      : 'a character class — matches one character from this set: ' + set;

    return { raw: raw, desc: desc };
  }

  function readGroup(pattern, i, groupNo) {
    var rest = pattern.slice(i);

    if (rest.indexOf('(?:') === 0) {
      return { type: 'group', raw: '(?:', desc: 'a non-capturing group — it matches as a whole but is not stored', capturing: false };
    }
    if (rest.indexOf('(?=') === 0) {
      return { type: 'lookahead', raw: '(?=', desc: 'a positive lookahead — the text inside must match here, but it is not consumed', capturing: false };
    }
    if (rest.indexOf('(?!') === 0) {
      return { type: 'lookahead', raw: '(?!', desc: 'a negative lookahead — the text inside must not match here', capturing: false };
    }
    if (rest.indexOf('(?<=') === 0) {
      return { type: 'lookbehind', raw: '(?<=', desc: 'a positive lookbehind — the text just before this point must match the pattern inside', capturing: false };
    }
    if (rest.indexOf('(?<!') === 0) {
      return { type: 'lookbehind', raw: '(?<!', desc: 'a negative lookbehind — the text just before this point must not match the pattern inside', capturing: false };
    }

    var named = /^\(\?<([^>]+)>/.exec(rest);
    if (named) {
      return { type: 'group', raw: named[0], desc: 'a capture group named "' + named[1] + '"', capturing: true, name: named[1] };
    }

    var inline = /^\(\?([a-zA-Z]+)\)/.exec(rest);
    if (inline) {
      return { type: 'group', raw: inline[0], desc: 'a group with inline options (' + inline[1] + ')', capturing: false };
    }

    return { type: 'group', raw: '(', desc: 'a capture group — it stores what it matches as group ' + (groupNo + 1), capturing: true };
  }

  function readQuantifier(pattern, i) {
    var ch = pattern.charAt(i);
    var raw = ch;
    var desc;
    if (ch === '*') desc = 'zero or more times';
    else if (ch === '+') desc = 'one or more times';
    else desc = 'optional — zero or one time';

    if (pattern.charAt(i + 1) === '?') { raw += '?'; desc += ' — as few as possible (lazy)'; }
    else desc += ' — as many as possible (greedy)';

    return { raw: raw, desc: desc };
  }

  function readBraceQuantifier(pattern, i) {
    var m = /^\{(\d+)(,(\d*)?)?\}/.exec(pattern.slice(i));
    if (!m) return null;

    var raw = m[0];
    var min = parseInt(m[1], 10);
    var max = min;
    if (m[2]) max = m[3] ? parseInt(m[3], 10) : Infinity;

    var desc;
    if (max === Infinity) desc = min + ' times or more';
    else if (min === max) desc = 'exactly ' + min + (min === 1 ? ' time' : ' times');
    else desc = 'between ' + min + ' and ' + max + ' times';

    if (pattern.charAt(i + raw.length) === '?') { raw += '?'; desc += ' — as few as possible (lazy)'; }
    else desc += ' — as many as possible (greedy)';

    return { raw: raw, desc: desc };
  }

  function tokenize(pattern) {
    var tokens = [];
    var groups = 0;
    var i = 0;
    var n = pattern.length;

    while (i < n) {
      var ch = pattern.charAt(i);

      if (ch === '\\') {
        var esc = readEscape(pattern, i);
        tokens.push(esc);
        i += esc.raw.length;
        continue;
      }

      if (ch === '[') {
        var cls = readCharClass(pattern, i);
        tokens.push({ type: 'class', raw: cls.raw, desc: cls.desc });
        i += cls.raw.length;
        continue;
      }

      if (ch === '(') {
        var grp = readGroup(pattern, i, groups);
        if (grp.capturing) groups++;
        tokens.push(grp);
        i += grp.raw.length;
        continue;
      }

      if (ch === ')') {
        tokens.push({ type: 'close', raw: ')', desc: 'the end of the group' });
        i++;
        continue;
      }

      if (ch === '|') {
        tokens.push({ type: 'alt', raw: '|', desc: 'or — the pattern matches the left side or the right side' });
        i++;
        continue;
      }

      if (ch === '.') {
        tokens.push({ type: 'dot', raw: '.', desc: 'any single character except a line break' });
        i++;
        continue;
      }

      if (ch === '^') {
        tokens.push({ type: 'anchor', raw: '^', desc: 'the start of the text — or the start of a line when the m flag is on' });
        i++;
        continue;
      }

      if (ch === '$') {
        tokens.push({ type: 'anchor', raw: '$', desc: 'the end of the text — or the end of a line when the m flag is on' });
        i++;
        continue;
      }

      if (ch === '*' || ch === '+' || ch === '?') {
        var q = readQuantifier(pattern, i);
        tokens.push({ type: 'quant', raw: q.raw, desc: q.desc });
        i += q.raw.length;
        continue;
      }

      if (ch === '{') {
        var qb = readBraceQuantifier(pattern, i);
        if (qb) {
          tokens.push({ type: 'quant', raw: qb.raw, desc: qb.desc });
          i += qb.raw.length;
          continue;
        }
      }

      tokens.push({
        type: 'literal',
        raw: ch,
        desc: ch === ' ' ? 'a space' : 'the literal character "' + ch + '"'
      });
      i++;
    }

    return { tokens: tokens, groups: groups };
  }

  /* ------------------------------------------------------------------ *
   * Matcher
   * ------------------------------------------------------------------ */

  function packMatch(m) {
    var groups = [];
    for (var i = 1; i < m.length; i++) {
      groups.push(m[i] === undefined ? null : m[i]);
    }
    var named = {};
    if (m.groups) {
      for (var k in m.groups) {
        if (Object.prototype.hasOwnProperty.call(m.groups, k)) named[k] = m.groups[k];
      }
    }
    return {
      text: m[0],
      index: m.index,
      end: m.index + m[0].length,
      groups: groups,
      named: named
    };
  }

  function runMatches(pattern, flags, text) {
    var t0 = now();
    var result = { matches: [], error: null, ms: 0, truncated: false };

    if (!pattern) {
      result.ms = now() - t0;
      return result;
    }

    var useFlags = flags;
    if (SUPPORTS_INDICES && useFlags.indexOf('d') === -1) useFlags += 'd';

    var re;
    try {
      re = new RegExp(pattern, useFlags);
    } catch (err) {
      result.error = err;
      result.ms = now() - t0;
      return result;
    }

    if (flags.indexOf('g') !== -1) {
      var m;
      var guard = 0;
      while ((m = re.exec(text)) !== null) {
        result.matches.push(packMatch(m));
        if (m[0] === '') re.lastIndex++;
        if (++guard > 50000) { result.truncated = true; break; }
      }
    } else {
      var one = re.exec(text);
      if (one) result.matches.push(packMatch(one));
    }

    result.ms = now() - t0;
    return result;
  }

  function friendlyError(err) {
    var msg = String(err && err.message ? err.message : err);
    var m = /^Invalid regular expression: \/.*?\/[a-z]*: ([\s\S]*)$/.exec(msg);
    if (m) msg = m[1];
    for (var i = 0; i < ERROR_HINTS.length; i++) {
      if (ERROR_HINTS[i].re.test(msg)) return msg + ' — ' + ERROR_HINTS[i].hint + '.';
    }
    return msg;
  }

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */

  var state = {
    flags: 'g',
    preset: ''
  };

  var patternInput = el('pattern');
  var textInput = el('text');
  var flagsEl = el('flags');
  var notesEl = el('flag-notes');
  var presetsEl = el('presets');
  var previewEl = el('preview');
  var rowsEl = el('match-rows');
  var explainEl = el('explain');
  var errorEl = el('error');
  var statusEl = el('status');
  var patternLenEl = el('pattern-len');
  var tokenCountEl = el('token-count');
  var matchCountEl = el('match-count');
  var matchNoteEl = el('match-note');
  var presetNameEl = el('preset-name');

  var sMatches = el('s-matches');
  var sTime = el('s-time');
  var sGroups = el('s-groups');
  var sFlags = el('s-flags');

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function renderFlags() {
    flagsEl.innerHTML = '';
    FLAGS.forEach(function (f) {
      var on = state.flags.indexOf(f.key) !== -1;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'flag' + (on ? ' on' : '');
      b.textContent = f.key;
      b.title = f.note;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.dataset.flag = f.key;
      b.addEventListener('click', function () {
        toggleFlag(f.key);
      });
      flagsEl.appendChild(b);
    });

    notesEl.innerHTML = '';
    FLAGS.forEach(function (f) {
      var li = document.createElement('li');
      var tag = document.createElement('b');
      tag.textContent = f.key;
      li.appendChild(tag);
      li.appendChild(document.createTextNode(f.note));
      notesEl.appendChild(li);
    });
  }

  function renderPresets() {
    presetsEl.innerHTML = '';
    PRESETS.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset' + (state.preset === p.id ? ' on' : '');
      b.textContent = p.label;
      b.dataset.preset = p.id;
      b.title = p.note;
      b.addEventListener('click', function () {
        applyPreset(p.id);
      });
      presetsEl.appendChild(b);
    });
  }

  function renderExplain(pattern) {
    explainEl.innerHTML = '';
    var parsed = tokenize(pattern);
    tokenCountEl.textContent = parsed.tokens.length + (parsed.tokens.length === 1 ? ' part' : ' parts');

    if (!parsed.tokens.length) {
      var empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'Nothing to explain yet — type a pattern and each piece of it is described here.';
      explainEl.appendChild(empty);
      return parsed;
    }

    parsed.tokens.forEach(function (t) {
      var box = document.createElement('div');
      box.className = 'token ' + t.type;
      box.title = t.raw;
      var code = document.createElement('code');
      code.textContent = t.raw;
      var desc = document.createElement('span');
      desc.textContent = t.desc;
      box.appendChild(code);
      box.appendChild(desc);
      explainEl.appendChild(box);
    });

    return parsed;
  }

  function renderPreview(text, matches) {
    if (!text) {
      previewEl.innerHTML = '<p class="empty">Nothing to match against yet — paste some test text on the right.</p>';
      return;
    }
    if (!matches.length) {
      previewEl.innerHTML = '<p class="empty">No matches. Try a different pattern, or switch the global flag on to look for more.</p>';
      return;
    }

    var html = '';
    var pos = 0;
    var shown = matches.slice(0, MAX_RENDER);

    shown.forEach(function (m, i) {
      if (m.index > pos) html += escHtml(text.slice(pos, m.index));
      html += '<mark class="hit">' + escHtml(m.text) + '<span class="tag">' + (i + 1) + '</span></mark>';
      pos = Math.max(pos, m.end);
    });

    html += escHtml(text.slice(pos));
    previewEl.innerHTML = html;
  }

  function renderTable(matches) {
    rowsEl.innerHTML = '';
    var shown = matches.slice(0, MAX_RENDER);

    if (!shown.length) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'muted';
      td.textContent = 'No matches to list.';
      tr.appendChild(td);
      rowsEl.appendChild(tr);
      return;
    }

    shown.forEach(function (m, i) {
      var tr = document.createElement('tr');

      var tdNum = document.createElement('td');
      tdNum.className = 'num';
      tdNum.textContent = String(i + 1);

      var tdHit = document.createElement('td');
      tdHit.className = 'hit';
      tdHit.textContent = m.text === '' ? '(empty match)' : m.text;
      tdHit.title = m.text;

      var tdGroups = document.createElement('td');
      tdGroups.className = 'grp';
      var groupText = m.groups.map(function (g, gi) {
        return (gi + 1) + ': ' + (g === null ? 'no match' : '"' + g + '"');
      }).join('  ');
      tdGroups.textContent = groupText || '—';
      tdGroups.title = groupText;

      var tdNamed = document.createElement('td');
      tdNamed.className = 'named';
      var namedText = Object.keys(m.named).map(function (k) {
        return k + ': ' + (m.named[k] === null ? 'no match' : '"' + m.named[k] + '"');
      }).join('  ');
      tdNamed.textContent = namedText || '—';
      tdNamed.title = namedText;

      tr.appendChild(tdNum);
      tr.appendChild(tdHit);
      tr.appendChild(tdGroups);
      tr.appendChild(tdNamed);
      rowsEl.appendChild(tr);
    });
  }

  function update() {
    var pattern = patternInput.value;
    var text = textInput.value;
    var flags = state.flags;

    patternLenEl.textContent = pattern.length + (pattern.length === 1 ? ' char' : ' chars');
    sFlags.textContent = flags || '—';

    var parsed = renderExplain(pattern);
    sGroups.textContent = String(parsed.groups);

    var result = runMatches(pattern, flags, text);

    if (result.error) {
      errorEl.hidden = false;
      errorEl.textContent = friendlyError(result.error);
      previewEl.innerHTML = '<p class="empty">The pattern did not compile, so nothing was matched.</p>';
      rowsEl.innerHTML = '';
      matchCountEl.textContent = '0 matches';
      matchCountEl.className = 'badge bad';
      matchNoteEl.textContent = '';
      sMatches.textContent = '0';
      sTime.textContent = '0';
      setStatus('Fix the pattern and the matches come back.', 'warn');
      save();
      return;
    }

    errorEl.hidden = true;
    renderPreview(text, result.matches);
    renderTable(result.matches);

    var total = result.matches.length;
    var shown = Math.min(total, MAX_RENDER);
    matchCountEl.textContent = total + (total === 1 ? ' match' : ' matches');
    matchCountEl.className = 'badge' + (total ? ' ok' : '');

    var notes = [];
    if (total > shown) notes.push('showing the first ' + shown + ' of ' + total);
    if (flags.indexOf('g') === -1 && total === 1) notes.push('the global flag is off, so only the first match is found');
    if (!flags) notes.push('no flags are on');
    matchNoteEl.textContent = notes.join(' · ');

    sMatches.textContent = String(total);
    sTime.textContent = result.ms.toFixed(2);

    if (!pattern) {
      setStatus('Paste a pattern to begin.', '');
    } else if (!total) {
      setStatus('The pattern compiled cleanly but found nothing in that text.', 'warn');
    } else {
      setStatus(total + (total === 1 ? ' match' : ' matches') + ' in ' + result.ms.toFixed(2) + ' ms.', 'ok');
    }

    save();
  }

  /* ------------------------------------------------------------------ *
   * Actions
   * ------------------------------------------------------------------ */

  function toggleFlag(key) {
    if (state.flags.indexOf(key) !== -1) {
      state.flags = state.flags.replace(key, '');
    } else {
      state.flags += key;
    }
    renderFlags();
    update();
  }

  function applyPreset(id) {
    var p = null;
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) p = PRESETS[i];
    if (!p) return;

    state.preset = id;
    state.flags = p.flags;
    patternInput.value = p.pattern;
    textInput.value = p.text;
    presetNameEl.textContent = p.label;
    renderFlags();
    renderPresets();
    update();
    setStatus(p.note, 'ok');
  }

  function applySample() {
    state.preset = '';
    state.flags = SAMPLE.flags;
    patternInput.value = SAMPLE.pattern;
    textInput.value = SAMPLE.text;
    presetNameEl.textContent = 'sample';
    renderFlags();
    renderPresets();
    update();
    setStatus('Sample loaded — named groups user, host and tld.', 'ok');
  }

  function resetAll() {
    state.preset = '';
    state.flags = 'g';
    patternInput.value = '';
    textInput.value = '';
    presetNameEl.textContent = 'no preset';
    renderFlags();
    renderPresets();
    update();
    try { window.localStorage.removeItem(LS_KEY); } catch (err) { /* ignore */ }
    setStatus('Cleared. Paste a pattern or pick a recipe.', '');
  }

  function copyText(text, what) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        setStatus('Copied the ' + what + ' to the clipboard.', 'ok');
      }, function () {
        setStatus('The browser blocked the clipboard — select the text and copy it by hand.', 'warn');
      });
      return;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    setStatus(ok ? 'Copied the ' + what + ' to the clipboard.' : 'The browser blocked the clipboard.', ok ? 'ok' : 'warn');
  }

  /* ------------------------------------------------------------------ *
   * Persistence
   * ------------------------------------------------------------------ */

  function save() {
    store(LS_KEY, {
      pattern: patternInput.value,
      flags: state.flags,
      preset: state.preset
    });
  }

  function load() {
    var saved = store(LS_KEY);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.pattern === 'string') patternInput.value = saved.pattern;
    if (typeof saved.flags === 'string') state.flags = saved.flags;
    if (typeof saved.preset === 'string') state.preset = saved.preset;
    if (state.preset) {
      for (var i = 0; i < PRESETS.length; i++) {
        if (PRESETS[i].id === state.preset) {
          presetNameEl.textContent = PRESETS[i].label;
          break;
        }
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  var debounce = null;
  function scheduleUpdate() {
    if (debounce) window.clearTimeout(debounce);
    debounce = window.setTimeout(update, 120);
  }

  patternInput.addEventListener('input', scheduleUpdate);
  textInput.addEventListener('input', scheduleUpdate);

  el('btn-sample').addEventListener('click', applySample);
  el('btn-copy-pattern').addEventListener('click', function () { copyText(patternInput.value, 'pattern'); });
  el('btn-copy-text').addEventListener('click', function () { copyText(textInput.value, 'test text'); });
  el('btn-reset').addEventListener('click', resetAll);

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  load();
  renderFlags();
  renderPresets();
  update();

  /* hook so automated checks can drive the page */
  window.regexlab = {
    set: function (pattern, flags, text) {
      patternInput.value = String(pattern || '');
      if (typeof flags === 'string') state.flags = flags;
      textInput.value = String(text || '');
      renderFlags();
      update();
    },
    applyPreset: applyPreset,
    applySample: applySample,
    reset: resetAll,
    presets: function () { return PRESETS.map(function (p) { return p.id; }); },
    tokens: function () { return tokenize(patternInput.value).tokens; },
    state: function () {
      var result = runMatches(patternInput.value, state.flags, textInput.value);
      return {
        pattern: patternInput.value,
        flags: state.flags,
        preset: state.preset,
        matches: result.matches.length,
        error: result.error ? friendlyError(result.error) : null,
        ms: result.ms,
        groups: tokenize(patternInput.value).groups,
        rendered: Math.min(result.matches.length, MAX_RENDER)
      };
    },
    matchText: function (i) {
      var result = runMatches(patternInput.value, state.flags, textInput.value);
      return result.matches[i] ? result.matches[i].text : null;
    }
  };
})();
