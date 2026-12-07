/* Prompt Lab — daily build 2026-12-07, Adeyanju Adeola.
   Everything runs offline in the browser. No network calls, no API keys. */

(function () {
  'use strict';

  var STORE_KEY = 'promptlab.v1';
  var MAX_DIFF_WORDS = 1200;

  /* ───────────── models ───────────── */
  var MODELS = [
    { id: 'gpt-4o-mini', name: 'GPT-4o mini', in: 0.15, out: 0.6, ctx: 128000 },
    { id: 'gpt-4o', name: 'GPT-4o', in: 2.5, out: 10, ctx: 128000 },
    { id: 'gpt-4.1', name: 'GPT-4.1', in: 2, out: 8, ctx: 1047576 },
    { id: 'claude-sonnet', name: 'Claude Sonnet', in: 3, out: 15, ctx: 200000 },
    { id: 'claude-haiku', name: 'Claude Haiku', in: 0.8, out: 4, ctx: 200000 },
    { id: 'gemini-flash', name: 'Gemini Flash', in: 0.075, out: 0.3, ctx: 1048576 },
    { id: 'llama-local', name: 'Llama 3 (self-hosted)', in: 0, out: 0, ctx: 8192 }
  ];

  /* ───────────── built-in templates ───────────── */
  var TEMPLATES = [
    {
      name: 'Product listing',
      desc: 'Turn a product and its features into a clear online listing.',
      body: 'You are an e-commerce copywriter for small businesses in Nigeria.\n\nWrite a product listing for: {{product}}\n\nKey features:\n- {{features}}\n\nAudience: buyers shopping on a phone.\nReturn:\n- A title of at most 70 characters\n- Two short paragraphs, plain language\n- Five bullet points starting with a capital letter\n- A price line in naira\n\nDo not use hype words. Do not invent specifications.'
    },
    {
      name: 'Support reply',
      desc: 'A calm, helpful reply to a customer message.',
      body: 'You are a customer support agent for an online shop.\n\nCustomer message:\n{{message}}\n\nWrite a reply that:\n- Acknowledges the problem in one sentence\n- Gives the next step in plain language\n- States what you need from them, if anything\n- Keeps a friendly, professional tone\n- Stays under 120 words\n\nDo not promise anything the order data does not support.'
    },
    {
      name: 'Summarise',
      desc: 'Condense a long text into the points that matter.',
      body: 'You are an editor who keeps the important parts and drops the rest.\n\nSummarise the text below.\n\nText:\n{{text}}\n\nReturn:\n- A one-sentence summary\n- Up to five bullet points of the key facts\n- Anything the reader must not miss, in bold\n\nKeep every number and name exactly as written. Do not add facts that are not in the text.'
    },
    {
      name: 'Extract to JSON',
      desc: 'Pull specific fields out of messy text.',
      body: 'You extract structured data from text.\n\nText:\n{{text}}\n\nExtract:\n- name\n- price\n- quantity\n- category\n\nReturn only valid JSON matching this shape:\n{"name": "", "price": 0, "quantity": 0, "category": ""}\n\nUse null for anything that is not in the text. Output nothing except the JSON.'
    },
    {
      name: 'Code review',
      desc: 'Review a snippet and explain the problems.',
      body: 'You are a senior engineer reviewing a pull request.\n\nCode:\n{{code}}\n\nReview it for:\n- Correctness bugs\n- Security problems\n- Performance issues\n- Missing error handling\n\nFor each finding give the line, the problem in one sentence, and the fix as a code snippet.\nOrder findings by severity. If there are no problems, say so plainly.'
    },
    {
      name: 'Study cards',
      desc: 'Turn notes into question and answer pairs.',
      body: 'You are a tutor preparing revision cards.\n\nNotes:\n{{notes}}\n\nWrite 8 flashcards.\nEach flashcard has:\n- A question that tests understanding, not recall of wording\n- A short answer of at most 30 words\n\nCover every idea in the notes. Use the same vocabulary as the notes.'
    }
  ];

  /* ───────────── structure checks ───────────── */
  var CHECKS = [
    {
      id: 'role',
      name: 'Role or persona',
      why: 'Tell the model who it is: "You are a ..." removes a lot of guessing.',
      test: function (t) { return /\byou(?:'re| are)\b|\bact as\b|\bas an? [a-z]/i.test(t); }
    },
    {
      id: 'task',
      name: 'A clear task verb',
      why: 'Say what to do: write, summarise, classify, list, extract, compare.',
      test: function (t) { return /\b(write|summari[sz]e|classify|list|extract|compare|explain|generate|translate|rewrite|plan|review|analy[sz]e|build|create|sort|rank|find|answer|turn)\b/i.test(t); }
    },
    {
      id: 'context',
      name: 'Context or input',
      why: 'Give the material to work on and say what it is.',
      test: function (t) { return /\b(context|background|following|input|notes?|text|article|document|customer|user|source|material)\b/i.test(t); }
    },
    {
      id: 'format',
      name: 'Output format',
      why: 'Say what shape you want back: a list, a table, JSON, N words.',
      test: function (t) { return /\b(return|respond|format|output|json|bullet|table|list|markdown|paragraph|word[s]?)\b/i.test(t); }
    },
    {
      id: 'constraints',
      name: 'Constraints',
      why: 'Bound the answer: at most 3 items, under 120 words, no jargon.',
      test: function (t) { return /\b(must|do not|don'?t|never|only|at most|at least|no more than|under \d|max|minimum|avoid|without)\b/i.test(t); }
    },
    {
      id: 'examples',
      name: 'An example',
      why: 'One sample of a good answer teaches more than a paragraph of rules.',
      test: function (t) { return /\b(example|e\.g\.|for instance|sample|such as)\b/i.test(t); }
    },
    {
      id: 'delimiters',
      name: 'Delimited input',
      why: 'Mark where the input starts and ends so it is not mixed with instructions.',
      test: function (t) { return /```|"""|<<|<\/?[a-z][a-z0-9_-]*>|\[[^\]]{6,}\]/i.test(t); }
    },
    {
      id: 'criteria',
      name: 'Success criteria or audience',
      why: 'Say who the answer is for and what a good answer looks like.',
      test: function (t) { return /\b(audience|reader|goal|purpose|criteria|success|should|quality|accurate|plain language|beginner)\b/i.test(t); }
    }
  ];

  /* ───────────── state ───────────── */
  var state = {
    prompt: '',
    before: '',
    after: '',
    model: MODELS[0].id,
    prices: {},
    outLen: 500,
    versions: [],
    templates: [],
    draft: ''
  };

  MODELS.forEach(function (m) { state.prices[m.id] = { in: m.in, out: m.out }; });

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      if (typeof saved.prompt === 'string') state.prompt = saved.prompt;
      if (typeof saved.before === 'string') state.before = saved.before;
      if (typeof saved.after === 'string') state.after = saved.after;
      if (typeof saved.draft === 'string') state.draft = saved.draft;
      if (saved.model && MODELS.some(function (m) { return m.id === saved.model; })) state.model = saved.model;
      if (typeof saved.outLen === 'number') state.outLen = saved.outLen;
      if (saved.prices && typeof saved.prices === 'object') {
        Object.keys(saved.prices).forEach(function (id) {
          if (state.prices[id]) {
            state.prices[id].in = Number(saved.prices[id].in) || 0;
            state.prices[id].out = Number(saved.prices[id].out) || 0;
          }
        });
      }
      if (Array.isArray(saved.versions)) state.versions = saved.versions;
      if (Array.isArray(saved.templates)) state.templates = saved.templates;
    } catch (err) {
      /* a corrupt store should never stop the tool working */
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        prompt: state.prompt,
        before: state.before,
        after: state.after,
        draft: state.draft,
        model: state.model,
        outLen: state.outLen,
        prices: state.prices,
        versions: state.versions.slice(0, 50),
        templates: state.templates.slice(0, 50)
      }));
    } catch (err) {
      /* storage full or blocked — the tool still works in memory */
    }
  }

  /* ───────────── helpers ───────────── */
  var $ = function (id) { return document.getElementById(id); };

  /* Escape for safe insertion into HTML. The entity strings are built from
     char codes so no editor or transport can rewrite them on the way in. */
  var AMP = String.fromCharCode(38);
  var LT = String.fromCharCode(60);
  var GT = String.fromCharCode(62);
  var QUOT = String.fromCharCode(34);

  function esc(value) {
    return String(value == null ? '' : value)
      .split(AMP).join(AMP + 'amp;')
      .split(LT).join(AMP + 'lt;')
      .split(GT).join(AMP + 'gt;')
      .split(QUOT).join(AMP + 'quot;');
  }

  function words(text) {
    var trimmed = String(text || '').trim();
    if (!trimmed) return [];
    return trimmed.split(/\s+/);
  }

  function countChars(text) { return String(text || '').length; }
  function countLines(text) {
    var t = String(text || '');
    if (!t) return 0;
    return t.split(/\r\n|\r|\n/).length;
  }

  /* Token estimate: the usual character heuristic, floored by a word estimate.
     Not a billing number — an approximation good enough to plan with. */
  function estimateTokens(text) {
    var t = String(text || '');
    if (!t.trim()) return 0;
    var charEstimate = t.length / 4;
    var wordEstimate = words(t).length * 1.33;
    return Math.max(1, Math.round(Math.max(charEstimate, wordEstimate)));
  }

  function readSeconds(text) {
    var w = words(text).length;
    if (!w) return 0;
    return Math.max(1, Math.round(w / 200 * 60));
  }

  function money(value) {
    var n = Number(value) || 0;
    if (n === 0) return '$0.00';
    if (n < 0.00001) return '$0.00000';
    if (n < 0.01) return '$' + n.toFixed(5);
    if (n < 1) return '$' + n.toFixed(4);
    return '$' + n.toFixed(2);
  }

  function currentModel() {
    var found = MODELS.filter(function (m) { return m.id === state.model; })[0];
    return found || MODELS[0];
  }

  function costFor(text) {
    var prices = state.prices[state.model] || { in: 0, out: 0 };
    var inTokens = estimateTokens(text);
    var outTokens = state.outLen;
    var cost = (inTokens / 1e6) * (Number(prices.in) || 0) + (outTokens / 1e6) * (Number(prices.out) || 0);
    return { inTokens: inTokens, outTokens: outTokens, cost: cost };
  }

  function scorePrompt(text) {
    var passed = [];
    var failed = [];
    CHECKS.forEach(function (check) {
      var ok = false;
      try { ok = !!check.test(text); } catch (err) { ok = false; }
      (ok ? passed : failed).push(check);
    });
    var total = CHECKS.length;
    var score = Math.round((passed.length / total) * 100);
    return { passed: passed, failed: failed, score: score };
  }

  function scoreLabel(score) {
    if (score >= 88) return 'Strong prompt';
    if (score >= 63) return 'Good start';
    if (score >= 38) return 'Half formed';
    if (score > 0) return 'Needs work';
    return 'Start writing';
  }

  function scoreHint(result) {
    if (!result.passed.length && !result.failed.length) return 'The checklist fills in as you type.';
    if (!result.failed.length) return 'Every check passes. Nothing obvious is missing.';
    var next = result.failed[0];
    return 'Next: ' + next.why;
  }

  /* ───────────── word diff (LCS) ───────────── */
  function diffWords(a, b) {
    var A = words(a);
    var B = words(b);

    if (A.length > MAX_DIFF_WORDS || B.length > MAX_DIFF_WORDS) {
      return { tooBig: true, added: B.length, removed: A.length, same: 0, html: '' };
    }

    var n = A.length, m = B.length;
    var dp = [];
    for (var i = 0; i <= n; i++) dp.push(new Array(m + 1).fill(0));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    var out = [];
    var added = 0, removed = 0, same = 0;
    var i2 = 0, j2 = 0;
    while (i2 < n && j2 < m) {
      if (A[i2] === B[j2]) {
        out.push({ type: 'same', text: A[i2] });
        same++;
        i2++; j2++;
      } else if (dp[i2 + 1][j2] >= dp[i2][j2 + 1]) {
        out.push({ type: 'del', text: A[i2] });
        removed++;
        i2++;
      } else {
        out.push({ type: 'add', text: B[j2] });
        added++;
        j2++;
      }
    }
    while (i2 < n) { out.push({ type: 'del', text: A[i2] }); removed++; i2++; }
    while (j2 < m) { out.push({ type: 'add', text: B[j2] }); added++; j2++; }

    return { tooBig: false, added: added, removed: removed, same: same, parts: out };
  }

  function diffHtml(result) {
    if (result.tooBig) {
      return '<span class="same">These prompts are too long for a word-by-word diff (limit ' +
        MAX_DIFF_WORDS + ' words each side). The counts below are still accurate.</span>';
    }
    return result.parts.map(function (part) {
      if (part.type === 'same') return '<span class="same">' + esc(part.text) + '</span>';
      if (part.type === 'add') return '<ins>' + esc(part.text) + '</ins>';
      return '<del>' + esc(part.text) + '</del>';
    }).join(' ');
  }

  /* ───────────── toast ───────────── */
  var toastTimer = null;
  function toast(message) {
    var el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  function copyText(text) {
    if (!text) { toast('Nothing to copy yet.'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Copied to clipboard.');
      }, function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(area);
    toast(ok ? 'Copied to clipboard.' : 'Copy failed — select the text and copy manually.');
  }

  /* ───────────── rendering ───────────── */
  function renderStats() {
    var text = state.prompt;
    var tokens = estimateTokens(text);
    var cost = costFor(text).cost;
    var result = scorePrompt(text);

    $('mChars').textContent = countChars(text).toLocaleString();
    $('mWords').textContent = words(text).length.toLocaleString();
    $('mLines').textContent = countLines(text).toLocaleString();
    $('mTokens').textContent = tokens.toLocaleString();
    $('mRead').textContent = readSeconds(text) + ' sec';

    $('hsTokens').textContent = tokens.toLocaleString();
    $('hsWords').textContent = words(text).length.toLocaleString();
    $('hsChars').textContent = countChars(text).toLocaleString();
    $('hsCost').textContent = money(cost);
    $('hsScore').textContent = result.score;

    $('costLine').textContent = 'Estimated request cost: ' + money(cost) +
      '  (' + costFor(text).inTokens.toLocaleString() + ' in + ' + state.outLen.toLocaleString() + ' out tokens)';
  }

  function renderChecks() {
    var result = scorePrompt(state.prompt);
    var list = $('checks');
    list.innerHTML = '';

    CHECKS.forEach(function (check) {
      var ok = false;
      try { ok = !!check.test(state.prompt); } catch (err) { ok = false; }
      var li = document.createElement('li');
      li.className = ok ? 'ok' : 'no';
      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = ok ? '✓' : '•';
      var body = document.createElement('div');
      var name = document.createElement('div');
      name.className = 'name';
      name.textContent = check.name;
      var why = document.createElement('div');
      why.className = 'why';
      why.textContent = ok ? 'Found in your prompt.' : check.why;
      body.appendChild(name);
      body.appendChild(why);
      li.appendChild(mark);
      li.appendChild(body);
      list.appendChild(li);
    });

    $('ring').style.setProperty('--pct', String(result.score));
    $('scoreNum').textContent = String(result.score);
    $('scoreLabel').textContent = scoreLabel(result.score);
    $('scoreHint').textContent = scoreHint(result);
  }

  function renderVersions() {
    var list = $('versionList');
    list.innerHTML = '';

    if (!state.versions.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.style.listStyle = 'none';
      empty.textContent = 'No versions saved yet. Name a prompt above and save it — versions let you compare two attempts side by side.';
      list.appendChild(empty);
      return;
    }

    state.versions.forEach(function (version, index) {
      var li = document.createElement('li');

      var meta = document.createElement('div');
      meta.className = 'v-meta';
      var name = document.createElement('div');
      name.className = 'v-name';
      name.textContent = version.name || 'Untitled version';
      var sub = document.createElement('div');
      sub.className = 'v-sub';
      sub.textContent = version.words + ' words · ' + version.chars + ' chars · ' + version.when;
      meta.appendChild(name);
      meta.appendChild(sub);

      var actions = document.createElement('div');
      actions.className = 'v-actions';

      var loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'mini';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', function () {
        $('prompt').value = version.text;
        state.prompt = version.text;
        state.draft = version.text;
        renderStats();
        renderChecks();
        save();
        toast('Loaded "' + (version.name || 'Untitled version') + '".');
      });

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'mini';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', function () { copyText(version.text); });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini del';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function () {
        state.versions.splice(index, 1);
        save();
        renderVersions();
        toast('Version deleted.');
      });

      actions.appendChild(loadBtn);
      actions.appendChild(copyBtn);
      actions.appendChild(delBtn);
      li.appendChild(meta);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  function renderTemplates() {
    var wrap = $('templateList');
    wrap.innerHTML = '';

    var all = TEMPLATES.map(function (t) { return { name: t.name, desc: t.desc, body: t.body, own: false }; })
      .concat(state.templates.map(function (t) { return { name: t.name, desc: t.desc || 'Your own template.', body: t.body, own: true }; }));

    all.forEach(function (template, index) {
      var card = document.createElement('div');
      card.className = 'tcard';

      var h = document.createElement('h4');
      h.textContent = template.name;

      var p = document.createElement('p');
      p.textContent = template.desc;

      var actions = document.createElement('div');
      actions.className = 't-actions';

      var useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'mini';
      useBtn.textContent = 'Use template';
      useBtn.addEventListener('click', function () {
        $('prompt').value = template.body;
        state.prompt = template.body;
        state.draft = template.body;
        renderStats();
        renderChecks();
        save();
        toast('Template loaded — replace the {{placeholders}}.');
        $('compose').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'mini';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', function () { copyText(template.body); });

      actions.appendChild(useBtn);
      actions.appendChild(copyBtn);

      if (template.own) {
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mini del';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', function () {
          state.templates.splice(index - TEMPLATES.length, 1);
          save();
          renderTemplates();
          toast('Template deleted.');
        });
        actions.appendChild(delBtn);
      }

      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(actions);
      wrap.appendChild(card);
    });
  }

  function renderModels() {
    var select = $('model');
    select.innerHTML = '';
    MODELS.forEach(function (m) {
      var option = document.createElement('option');
      option.value = m.id;
      option.textContent = m.name + ' · ' + Math.round(m.ctx / 1000) + 'k context';
      select.appendChild(option);
    });
    select.value = state.model;
    syncPriceInputs();
  }

  function syncPriceInputs() {
    var prices = state.prices[state.model] || { in: 0, out: 0 };
    $('inPrice').value = prices.in;
    $('outPrice').value = prices.out;
  }

  /* ───────────── actions ───────────── */
  function onPromptInput() {
    state.prompt = $('prompt').value;
    state.draft = state.prompt;
    renderStats();
    renderChecks();
    save();
    $('draftHint').textContent = 'Draft autosaved.';
  }

  function saveVersion() {
    var text = state.prompt.trim();
    if (!text) { toast('Write a prompt first.'); return; }
    var nameInput = $('versionName');
    var name = nameInput.value.trim();
    if (!name) {
      name = 'Version ' + (state.versions.length + 1);
      nameInput.value = name;
    }
    state.versions.unshift({
      name: name,
      text: text,
      words: words(text).length,
      chars: text.length,
      when: new Date().toLocaleString()
    });
    state.versions = state.versions.slice(0, 50);
    save();
    renderVersions();
    nameInput.value = '';
    toast('Version saved.');
  }

  function saveTemplate() {
    var text = state.prompt.trim();
    if (!text) { toast('Write a prompt first.'); return; }
    var nameInput = $('templateName');
    var name = nameInput.value.trim();
    if (!name) { toast('Give the template a name first.'); return; }
    state.templates.unshift({ name: name, body: text, desc: 'Saved from this browser.' });
    state.templates = state.templates.slice(0, 50);
    save();
    renderTemplates();
    nameInput.value = '';
    toast('Template saved.');
  }

  function runDiff() {
    var before = $('before').value;
    var after = $('after').value;
    state.before = before;
    state.after = after;
    save();

    if (!before.trim() && !after.trim()) {
      $('diffSummary').textContent = 'Nothing compared yet.';
      $('diffOut').innerHTML = '';
      return;
    }

    var result = diffWords(before, after);
    if (result.tooBig) {
      $('diffSummary').innerHTML = '<b>Too long for a word diff.</b> <span class="add">+' + result.added +
        '</span> words on the right, <span class="del">-' + result.removed + '</span> on the left.';
    } else {
      $('diffSummary').innerHTML = '<b>' + result.same + '</b> unchanged · <span class="add">+' + result.added +
        '</span> added · <span class="del">-' + result.removed + '</span> removed';
    }
    $('diffOut').innerHTML = diffHtml(result);
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportAll() {
    var payload = {
      exportedAt: new Date().toISOString(),
      prompt: state.prompt,
      versions: state.versions,
      templates: state.templates,
      prices: state.prices,
      model: state.model,
      outLen: state.outLen
    };
    download('prompt-lab-export.json', JSON.stringify(payload, null, 2), 'application/json');
    toast('Export downloaded.');
  }

  function wipeAll() {
    var ok = window.confirm('Erase every prompt, version and template saved in this browser? This cannot be undone.');
    if (!ok) return;
    state.prompt = '';
    state.before = '';
    state.after = '';
    state.draft = '';
    state.versions = [];
    state.templates = [];
    $('prompt').value = '';
    $('before').value = '';
    $('after').value = '';
    try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ }
    renderStats();
    renderChecks();
    renderVersions();
    renderTemplates();
    $('diffSummary').textContent = 'Nothing compared yet.';
    $('diffOut').innerHTML = '';
    toast('Local data erased.');
  }

  var SAMPLE = 'You are an e-commerce copywriter for small businesses in Nigeria.\n\n' +
    'Write a product listing for: a 20000mAh Oraimo power bank that sells for 27,000 naira.\n\n' +
    'Key features:\n' +
    '- 20000mAh capacity\n' +
    '- Dual USB output with fast charging\n' +
    '- Works with phones, tablets and small laptops\n\n' +
    'Audience: buyers shopping on a phone, comparing three shops at once.\n\n' +
    'Return:\n' +
    '- A title of at most 70 characters\n' +
    '- Two short paragraphs in plain language\n' +
    '- Five bullet points starting with a capital letter\n' +
    '- A price line in naira\n\n' +
    'Do not use hype words. Do not invent specifications.\n\n' +
    'Example title: "Oraimo 20000mAh Power Bank — Fast Charge, 27,000 Naira"';

  /* ───────────── wire up ───────────── */
  function init() {
    load();
    renderModels();
    renderStats();
    renderChecks();
    renderVersions();
    renderTemplates();

    $('prompt').value = state.prompt;
    $('before').value = state.before;
    $('after').value = state.after;
    $('outLen').value = String(state.outLen);
    syncPriceInputs();

    $('prompt').addEventListener('input', onPromptInput);

    $('copyBtn').addEventListener('click', function () { copyText(state.prompt); });

    $('downloadBtn').addEventListener('click', function () {
      if (!state.prompt.trim()) { toast('Write a prompt first.'); return; }
      download('prompt.md', state.prompt, 'text/markdown');
      toast('Markdown downloaded.');
    });

    $('sampleBtn').addEventListener('click', function () {
      $('prompt').value = SAMPLE;
      onPromptInput();
      toast('Example loaded.');
    });

    $('clearBtn').addEventListener('click', function () {
      if (!state.prompt.trim()) { toast('The editor is already empty.'); return; }
      $('prompt').value = '';
      onPromptInput();
      toast('Cleared.');
    });

    $('model').addEventListener('change', function () {
      state.model = $('model').value;
      syncPriceInputs();
      renderStats();
      save();
    });

    $('inPrice').addEventListener('input', function () {
      var prices = state.prices[state.model] || (state.prices[state.model] = { in: 0, out: 0 });
      prices.in = Number($('inPrice').value) || 0;
      renderStats();
      save();
    });

    $('outPrice').addEventListener('input', function () {
      var prices = state.prices[state.model] || (state.prices[state.model] = { in: 0, out: 0 });
      prices.out = Number($('outPrice').value) || 0;
      renderStats();
      save();
    });

    $('outLen').addEventListener('change', function () {
      state.outLen = Number($('outLen').value) || 500;
      renderStats();
      save();
    });

    $('saveVersionBtn').addEventListener('click', saveVersion);
    $('versionName').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveVersion(); }
    });

    $('saveTemplateBtn').addEventListener('click', saveTemplate);
    $('templateName').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveTemplate(); }
    });

    $('diffBtn').addEventListener('click', runDiff);
    $('before').addEventListener('input', function () { state.before = $('before').value; save(); });
    $('after').addEventListener('input', function () { state.after = $('after').value; save(); });

    $('swapBtn').addEventListener('click', function () {
      var before = $('before').value;
      var after = $('after').value;
      $('before').value = after;
      $('after').value = before;
      state.before = after;
      state.after = before;
      save();
      runDiff();
    });

    $('diffFromVersionBtn').addEventListener('click', function () {
      if (!state.versions.length) { toast('Save a version first.'); return; }
      $('before').value = state.versions[state.versions.length - 1].text;
      state.before = $('before').value;
      save();
      toast('Before side set to the earliest saved version.');
    });

    $('exportBtn').addEventListener('click', exportAll);
    $('wipeBtn').addEventListener('click', wipeAll);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
