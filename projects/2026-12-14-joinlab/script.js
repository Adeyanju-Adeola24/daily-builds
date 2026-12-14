/* Join Lab — step through a SQL join and watch the result table fill in. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);
  const ESC_SINGLE = '&#' + '39;';

  const esc = (value) =>
    String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&#38;')
      .replace(/</g, '&#60;')
      .replace(/>/g, '&#62;')
      .replace(/"/g, '&#34;')
      .replace(/'/g, ESC_SINGLE);

  const store = {
    get(key) {
      try {
        return window.localStorage.getItem(key);
      } catch (err) {
        return null;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (err) {
        /* private mode — the page still works, it just forgets */
      }
    }
  };

  const KEY_DATASET = 'joinlab.dataset';
  const KEY_TYPE = 'joinlab.joinType';

  /* ------------------------------------------------------------------ *
   * The data
   * ------------------------------------------------------------------ */

  const DATASETS = [
    {
      id: 'customers-orders',
      name: 'Customers × Orders',
      note: 'Five customers, six orders. One customer has three orders, one order belongs to a customer who does not exist.',
      left: {
        table: 'customers',
        alias: 'c',
        columns: ['id', 'name', 'city'],
        rows: [
          { id: '1', name: 'Ada', city: 'Lagos' },
          { id: '2', name: 'Tunde', city: 'Abuja' },
          { id: '3', name: 'Ngozi', city: 'Lagos' },
          { id: '4', name: 'Kemi', city: 'Port Harcourt' },
          { id: '5', name: 'Emeka', city: 'Enugu' }
        ]
      },
      right: {
        table: 'orders',
        alias: 'o',
        columns: ['id', 'customer_id', 'item', 'total'],
        rows: [
          { id: '101', customer_id: '1', item: 'Laptop', total: '250000' },
          { id: '102', customer_id: '1', item: 'Mouse', total: '15000' },
          { id: '103', customer_id: '2', item: 'Keyboard', total: '30000' },
          { id: '104', customer_id: '4', item: 'Monitor', total: '120000' },
          { id: '105', customer_id: '9', item: 'Printer', total: '95000' },
          { id: '106', customer_id: '1', item: 'Webcam', total: '45000' }
        ]
      },
      keys: { left: 'id', right: 'customer_id' }
    },
    {
      id: 'students-courses',
      name: 'Students × Courses',
      note: 'Three students, five course records. One student sits SQL twice — that is where a join multiplies rows.',
      left: {
        table: 'students',
        alias: 's',
        columns: ['id', 'name', 'cohort'],
        rows: [
          { id: '1', name: 'Ada', cohort: '2024' },
          { id: '2', name: 'Tunde', cohort: '2024' },
          { id: '3', name: 'Ngozi', cohort: '2025' }
        ]
      },
      right: {
        table: 'course_records',
        alias: 'cr',
        columns: ['id', 'student_id', 'course', 'grade'],
        rows: [
          { id: '10', student_id: '1', course: 'SQL', grade: 'A' },
          { id: '11', student_id: '1', course: 'Python', grade: 'B' },
          { id: '12', student_id: '2', course: 'SQL', grade: 'C' },
          { id: '13', student_id: '4', course: 'Java', grade: 'B' },
          { id: '14', student_id: '2', course: 'SQL', grade: 'A' }
        ]
      },
      keys: { left: 'id', right: 'student_id' }
    },
    {
      id: 'products-items',
      name: 'Products × Order Items',
      note: 'Three products, four order lines. One line points at a product that was deleted, so it never joins.',
      left: {
        table: 'products',
        alias: 'p',
        columns: ['sku', 'name', 'price'],
        rows: [
          { sku: 'SKU-1', name: 'Keyboard', price: '4500' },
          { sku: 'SKU-2', name: 'Mouse', price: '2500' },
          { sku: 'SKU-3', name: 'Monitor', price: '35000' }
        ]
      },
      right: {
        table: 'order_items',
        alias: 'oi',
        columns: ['id', 'sku', 'order_id', 'qty'],
        rows: [
          { id: '201', sku: 'SKU-1', order_id: '900', qty: '2' },
          { id: '202', sku: 'SKU-2', order_id: '900', qty: '1' },
          { id: '203', sku: 'SKU-2', order_id: '901', qty: '3' },
          { id: '204', sku: 'SKU-9', order_id: '902', qty: '1' }
        ]
      },
      keys: { left: 'sku', right: 'sku' }
    }
  ];

  const JOIN_TYPES = [
    {
      id: 'INNER',
      label: 'INNER',
      sql: 'INNER JOIN',
      explain: 'Keep only the pairs where the two key columns hold the same value. A row with no partner on the other side disappears.',
      watch:
        'An INNER JOIN is the quiet one: it throws away every unmatched row from both sides without a word. Count the "right rows with no match" before you trust an inner join — that is where records go missing.'
    },
    {
      id: 'LEFT',
      label: 'LEFT',
      sql: 'LEFT OUTER JOIN',
      explain: 'Keep every row from the left table. When the right table has no match, the right columns come back empty (NULL).',
      watch:
        'A LEFT JOIN never loses a left row, so the amber NULL rows are the interesting ones: they are customers with no orders, products with no sales. They are often a bug rather than a fact.'
    },
    {
      id: 'RIGHT',
      label: 'RIGHT',
      sql: 'RIGHT OUTER JOIN',
      explain: 'Keep every row from the right table. When the left table has no match, the left columns come back empty (NULL).',
      watch:
        'A RIGHT JOIN is a LEFT JOIN with the tables swapped. Read it as "every order, even the one whose customer was deleted" — which is exactly the question an invoice report needs to answer.'
    },
    {
      id: 'FULL',
      label: 'FULL OUTER',
      sql: 'FULL OUTER JOIN',
      explain: 'Keep every row from both tables. Rows that did not match get NULLs on the other side.',
      watch:
        'FULL OUTER is the diffing join: it shows you what is on the left but not the right, and what is on the right but not the left, in one result. Handy for reconciliation, noisy for day-to-day queries.'
    },
    {
      id: 'CROSS',
      label: 'CROSS',
      sql: 'CROSS JOIN',
      explain: 'No key at all. Every left row is paired with every right row, so the result is every possible combination.',
      watch:
        'A CROSS JOIN is a cartesian product: left rows × right rows. It is only useful when the rows are already one-to-one and small — join two big tables this way and you will melt the database.'
    }
  ];

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */

  const state = {
    datasetId: 'customers-orders',
    joinType: 'INNER',
    keys: { left: '', right: '' },
    data: null,
    step: 0,
    plan: null,
    playing: false,
    timer: null
  };

  function cloneData(dataset) {
    return {
      left: { table: dataset.left.table, alias: dataset.left.alias, columns: dataset.left.columns.slice(), rows: dataset.left.rows.map((row) => Object.assign({}, row)) },
      right: { table: dataset.right.table, alias: dataset.right.alias, columns: dataset.right.columns.slice(), rows: dataset.right.rows.map((row) => Object.assign({}, row)) }
    };
  }

  function dataset() {
    return DATASETS.find((d) => d.id === state.datasetId) || DATASETS[0];
  }

  function joinType() {
    return JOIN_TYPES.find((t) => t.id === state.joinType) || JOIN_TYPES[0];
  }

  /* ------------------------------------------------------------------ *
   * The join itself
   * ------------------------------------------------------------------ */

  function sameValue(a, b) {
    const left = String(a === null || a === undefined ? '' : a).trim();
    const right = String(b === null || b === undefined ? '' : b).trim();
    if (left === '' || right === '') return false;
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (!Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)) return leftNumber === rightNumber;
    return left === right;
  }

  function buildPlan() {
    const leftRows = state.data.left.rows;
    const rightRows = state.data.right.rows;
    const leftKey = state.keys.left;
    const rightKey = state.keys.right;
    const type = state.joinType;
    const steps = [];
    const matchedRight = new Set();
    let pairs = 0;

    leftRows.forEach((leftRow, leftIndex) => {
      const comparisons = rightRows.map((rightRow, rightIndex) => {
        const matched = type === 'CROSS' ? true : sameValue(leftRow[leftKey], rightRow[rightKey]);
        if (matched) {
          matchedRight.add(rightIndex);
          pairs += 1;
        }
        return { rightIndex, matched, leftValue: leftRow[leftKey], rightValue: rightRow[rightKey] };
      });

      const matches = comparisons.filter((comparison) => comparison.matched);
      const emitted = [];

      matches.forEach((comparison) => {
        emitted.push({ left: leftRow, right: rightRows[comparison.rightIndex], padded: false });
      });

      if ((type === 'LEFT' || type === 'FULL') && matches.length === 0) {
        emitted.push({ left: leftRow, right: null, padded: true });
      }

      steps.push({ kind: 'left', leftIndex, comparisons, emitted });
    });

    if (type === 'RIGHT' || type === 'FULL') {
      const orphans = [];
      rightRows.forEach((rightRow, rightIndex) => {
        if (!matchedRight.has(rightIndex)) orphans.push({ left: null, right: rightRow, padded: true });
      });
      if (orphans.length) steps.push({ kind: 'tail', comparisons: [], emitted: orphans });
    }

    const totalRows = steps.reduce((sum, step) => sum + step.emitted.length, 0);

    return {
      steps,
      pairs,
      totalRows,
      leftRows: leftRows.length,
      rightRows: rightRows.length,
      orphans: rightRows.length - matchedRight.size
    };
  }

  function rowsSoFar() {
    if (!state.plan) return [];
    const rows = [];
    for (let i = 0; i < state.step && i < state.plan.steps.length; i += 1) {
      state.plan.steps[i].emitted.forEach((row) => rows.push(row));
    }
    return rows;
  }

  /* ------------------------------------------------------------------ *
   * SQL
   * ------------------------------------------------------------------ */

  function pickSelectColumn(columns, key) {
    const other = columns.find((column) => column !== key);
    return other || key;
  }

  function sqlText() {
    const left = state.data.left;
    const right = state.data.right;
    const type = joinType();
    const leftColumn = pickSelectColumn(left.columns, state.keys.left);
    const rightColumn = pickSelectColumn(right.columns, state.keys.right);

    const lines = [
      'SELECT ' + left.alias + '.' + leftColumn + ', ' + right.alias + '.' + rightColumn,
      'FROM ' + left.table + ' AS ' + left.alias
    ];

    if (type.id === 'CROSS') {
      lines.push('CROSS JOIN ' + right.table + ' AS ' + right.alias);
    } else {
      lines.push(type.sql + ' ' + right.table + ' AS ' + right.alias);
      lines.push('  ON ' + left.alias + '.' + state.keys.left + ' = ' + right.alias + '.' + state.keys.right);
    }

    return lines.join('\n');
  }

  function highlightSql(sql) {
    return esc(sql)
      .replace(/\b(SELECT|FROM|AS|INNER JOIN|LEFT OUTER JOIN|RIGHT OUTER JOIN|FULL OUTER JOIN|CROSS JOIN|ON)\b/g, '<span class="kw">$1</span>')
      .replace(/\b([a-z_]+)\.([a-z_]+)\b/g, '<span class="name">$1.$2</span>');
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function renderDatasetButtons() {
    $('datasets').innerHTML = DATASETS.map(
      (item) =>
        '<button type="button" class="dataset' + (item.id === state.datasetId ? ' active' : '') + '" data-dataset="' + item.id + '">' +
        esc(item.name) +
        '</button>'
    ).join('');
  }

  function renderTypeChips() {
    $('types').innerHTML = JOIN_TYPES.map(
      (item) =>
        '<button type="button" class="chip' + (item.id === state.joinType ? ' active' : '') + '" data-type="' + item.id + '">' +
        esc(item.label) +
        '</button>'
    ).join('');
  }

  function renderKeyPickers() {
    const left = $('key-left');
    const right = $('key-right');
    const cross = state.joinType === 'CROSS';

    left.innerHTML = state.data.left.columns.map((column) => '<option value="' + esc(column) + '">' + esc(column) + '</option>').join('');
    right.innerHTML = state.data.right.columns.map((column) => '<option value="' + esc(column) + '">' + esc(column) + '</option>').join('');
    left.value = state.keys.left;
    right.value = state.keys.right;
    left.disabled = cross;
    right.disabled = cross;
  }

  function renderCounts() {
    const plan = state.plan;
    const rows = rowsSoFar().length;
    const counts = [
      { k: 'Left rows', v: plan.leftRows, tone: '' },
      { k: 'Right rows', v: plan.rightRows, tone: '' },
      { k: 'Matched pairs', v: plan.pairs, tone: plan.pairs ? 'ok' : '' },
      { k: 'Result rows', v: rows + ' / ' + plan.totalRows, tone: '' },
      { k: 'Right rows unmatched', v: plan.orphans, tone: plan.orphans ? 'warn' : 'ok' }
    ];

    $('counts').innerHTML = counts
      .map((count) => '<div class="count"><span class="k">' + esc(count.k) + '</span><span class="v ' + count.tone + '">' + esc(count.v) + '</span></div>')
      .join('');
  }

  function cellHtml(value, className) {
    if (value === null || value === undefined || value === '') {
      return '<td class="' + (className ? className + ' ' : '') + 'null">NULL</td>';
    }
    return '<td class="' + (className ? className : '') + '">' + esc(value) + '</td>';
  }

  function renderSourceTable(side) {
    const table = state.data[side];
    const current = currentStep();
    const key = side === 'left' ? state.keys.left : state.keys.right;

    let html = '<thead><tr><th>' + esc(table.columns[0]) + '</th>';
    for (let i = 1; i < table.columns.length; i += 1) html += '<th>' + esc(table.columns[i]) + '</th>';
    if (side === 'right') html += '<th>join</th>';
    html += '</tr></thead><tbody>';

    table.rows.forEach((row, rowIndex) => {
      let rowClass = '';
      if (side === 'left' && current && current.kind === 'left' && current.leftIndex === rowIndex) rowClass = 'current';
      if (side === 'right' && current && current.kind === 'left') {
        const comparison = current.comparisons[rowIndex];
        if (comparison) rowClass = comparison.matched ? 'hit' : 'miss';
      }

      html += '<tr class="' + rowClass + '">';
      table.columns.forEach((column, columnIndex) => {
        const classes = ['edit'];
        if (column === key) classes.push('key');
        const value = row[column];
        const shown = value === null || value === undefined || value === '' ? '<span class="null">NULL</span>' : esc(value);
        html +=
          '<td class="' + classes.join(' ') + '" data-side="' + side + '" data-row="' + rowIndex + '" data-col="' + esc(column) +
          '" contenteditable="true" spellcheck="false">' + shown + '</td>';
      });

      if (side === 'right' && current && current.kind === 'left') {
        const comparison = current.comparisons[rowIndex];
        if (comparison) {
          html +=
            '<td class="' + (comparison.matched ? 'hit' : 'miss') + '"><span class="verdict ' + (comparison.matched ? 'hit' : 'miss') + '">' +
            (comparison.matched ? '✓ matches' : '✗ no match') + '</span></td>';
        }
      }

      html += '</tr>';
    });

    html += '</tbody>';
    $(side + '-table').innerHTML = html;
    $(side + '-name').textContent = table.table;
    $(side + '-meta').textContent =
      table.rows.length + ' rows · ' + table.columns.length + ' columns' + (side === 'left' ? '' : '');
  }

  function currentStep() {
    if (!state.plan) return null;
    if (state.step <= 0 || state.step > state.plan.steps.length) return null;
    return state.plan.steps[state.step - 1];
  }

  function renderStep() {
    const current = currentStep();
    const box = $('step-detail');

    if (!current) {
      box.innerHTML =
        '<p class="note-empty">Nothing tested yet. Press <b>Next match</b> to test the first left row against every right row, or <b>Play</b> to run the whole join.</p>';
      $('stepper').textContent = 'Step 0 of ' + state.plan.steps.length;
      return;
    }

    const left = state.data.left;
    const right = state.data.right;

    if (current.kind === 'tail') {
      const orphans = current.emitted;
      let html = '<div class="step-grid">';
      html +=
        '<div class="step-card"><h3>End of the left table</h3><div class="big">' +
        left.rows.length +
        ' left rows tested</div><p class="note-empty">Now the right rows that never matched anything.</p></div>';
      html +=
        '<div class="step-card"><h3>Right rows with no match</h3><ul class="emit">' +
        orphans
          .map((row) => '<li><span class="tag pad">kept</span>' + esc(row.right[right.columns[0]]) + ' — left columns are NULL</li>')
          .join('') +
        '</ul></div>';
      html +=
        '<div class="step-card"><h3>Added to the result</h3><ul class="emit">' +
        orphans
          .map((row) => '<li><span class="tag add">add</span>left = NULL, right = ' + esc(row.right[right.columns[0]]) + '</li>')
          .join('') +
        '</ul></div>';
      html += '</div>';
      box.innerHTML = html;
      $('stepper').textContent = 'Step ' + state.step + ' of ' + state.plan.steps.length + ' — right rows with no match';
      return;
    }

    const leftRow = left.rows[current.leftIndex];
    const keyLeft = state.keys.left;
    const keyRight = state.keys.right;
    const hits = current.comparisons.filter((comparison) => comparison.matched).length;

    let html = '<div class="step-grid">';

    html +=
      '<div class="step-card"><h3>Left row ' + (current.leftIndex + 1) + ' of ' + left.rows.length + '</h3>' +
      '<div class="big">' + esc(leftRow[left.columns[0]]) + ' · ' + esc(leftRow[left.columns[1]] || '') + '</div>' +
      '<p class="note-empty">' + esc(left.table) + '.' + esc(keyLeft) + ' = <b>' + esc(leftRow[keyLeft]) + '</b></p></div>';

    let comparisons = '<ul class="emit">';
    current.comparisons.forEach((comparison) => {
      const rightRow = right.rows[comparison.rightIndex];
      comparisons +=
        '<li><span class="tag ' + (comparison.matched ? 'add' : 'skip') + '">' + (comparison.matched ? 'match' : 'skip') + '</span>' +
        esc(rightRow[right.columns[0]]) + ' · ' + esc(rightRow[right.columns[1]] || '') +
        ' — ' + esc(right.table) + '.' + esc(keyRight) + ' = ' + esc(comparison.rightValue) + '</li>';
    });
    comparisons += '</ul>';
    html += '<div class="step-card"><h3>Tested against ' + right.rows.length + ' right rows</h3>' + comparisons + '</div>';

    let emitted = '<ul class="emit">';
    if (current.emitted.length) {
      current.emitted.forEach((row) => {
        emitted +=
          '<li><span class="tag ' + (row.padded ? 'pad' : 'add') + '">' + (row.padded ? 'null-padded' : 'add') + '</span>' +
          esc(leftRow[left.columns[0]]) + (row.right ? ' × ' + esc(row.right[right.columns[0]]) : ' × NULL') +
          '</li>';
      });
    } else {
      emitted += '<li><span class="tag skip">nothing</span>this row is dropped by a ' + esc(joinType().label) + ' join</li>';
    }
    emitted += '</ul>';
    html += '<div class="step-card"><h3>Added to the result</h3>' + emitted + '</div>';

    html += '</div>';
    box.innerHTML = html;
    $('stepper').textContent =
      'Step ' + state.step + ' of ' + state.plan.steps.length + ' — ' + hits + ' of ' + current.comparisons.length + ' right rows matched';
  }

  function renderResult() {
    const rows = rowsSoFar();
    const left = state.data.left;
    const right = state.data.right;

    let html = '<thead><tr>';
    left.columns.forEach((column) => {
      html += '<th>' + esc(left.alias) + '.' + esc(column) + '</th>';
    });
    right.columns.forEach((column) => {
      html += '<th>' + esc(right.alias) + '.' + esc(column) + '</th>';
    });
    html += '</tr></thead><tbody>';

    rows.forEach((row) => {
      html += '<tr class="' + (row.padded ? 'padded' : '') + '">';
      left.columns.forEach((column) => {
        html += cellHtml(row.left ? row.left[column] : null);
      });
      right.columns.forEach((column) => {
        html += cellHtml(row.right ? row.right[column] : null);
      });
      html += '</tr>';
    });

    html += '</tbody>';
    $('result-table').innerHTML = html;
    $('result-meta').textContent =
      rows.length + ' row' + (rows.length === 1 ? '' : 's') + ' so far — ' + state.plan.totalRows + ' when the join finishes';
    $('result-note').textContent = resultNote(rows);
  }

  function resultNote(rows) {
    const type = joinType();
    if (state.step === 0) {
      return 'Nothing yet — press Next match to test the first left row.';
    }
    if (state.step < state.plan.steps.length) {
      return 'Still going — ' + (state.plan.steps.length - state.step) + ' step' + (state.plan.steps.length - state.step === 1 ? '' : 's') + ' left.';
    }
    if (state.plan.totalRows === 0) {
      if (type.id === 'CROSS') {
        return 'A CROSS JOIN of ' + state.plan.leftRows + ' and ' + state.plan.rightRows + ' rows cannot be empty — the keys are ignored.';
      }
      return 'No rows matched on these keys, so a ' + type.label + ' join produced nothing at all. Try another key column, or switch to a LEFT JOIN to keep the left rows with NULLs.';
    }
    if (type.id === 'INNER' && state.plan.orphans > 0) {
      return 'Done. The ' + state.plan.orphans + ' right row' + (state.plan.orphans === 1 ? '' : 's') + ' that matched nothing ' + (state.plan.orphans === 1 ? 'was' : 'were') + ' dropped out of the result — that is what an INNER JOIN does.';
    }
    return 'Done — the join finished with ' + state.plan.totalRows + ' row' + (state.plan.totalRows === 1 ? '' : 's') + '.';
  }

  function renderAll() {
    renderDatasetButtons();
    renderTypeChips();
    renderKeyPickers();
    renderCounts();
    renderSourceTable('left');
    renderSourceTable('right');
    renderStep();
    renderResult();
    $('sql').innerHTML = highlightSql(sqlText());
    $('explain').innerHTML = '<b>' + esc(joinType().label) + '</b> — ' + esc(joinType().explain);
    $('watch').innerHTML = '<b>' + esc(joinType().label) + ':</b> ' + esc(joinType().watch);
    $('watch-note').textContent = dataset().note;
    $('subtitle').textContent = state.data.left.table + ' × ' + state.data.right.table + ' — ' + joinType().label + ' join';
  }

  function rebuild(keepStep) {
    state.plan = buildPlan();
    if (!keepStep) state.step = 0;
    if (state.step > state.plan.steps.length) state.step = state.plan.steps.length;
    renderAll();
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  $('datasets').addEventListener('click', (event) => {
    const button = event.target.closest('[data-dataset]');
    if (!button) return;
    const chosen = DATASETS.find((item) => item.id === button.dataset.dataset);
    if (!chosen) return;
    stopPlaying();
    state.datasetId = chosen.id;
    state.data = cloneData(chosen);
    state.keys.left = chosen.keys.left;
    state.keys.right = chosen.keys.right;
    store.set(KEY_DATASET, chosen.id);
    rebuild(false);
  });

  $('types').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-type]');
    if (!chip) return;
    stopPlaying();
    state.joinType = chip.dataset.type;
    store.set(KEY_TYPE, state.joinType);
    rebuild(true);
  });

  $('key-left').addEventListener('change', (event) => {
    state.keys.left = event.target.value;
    rebuild(true);
  });

  $('key-right').addEventListener('change', (event) => {
    state.keys.right = event.target.value;
    rebuild(true);
  });

  $('btn-next').addEventListener('click', () => {
    stopPlaying();
    if (state.step < state.plan.steps.length) state.step += 1;
    renderAll();
  });

  $('btn-restep').addEventListener('click', () => {
    stopPlaying();
    if (state.step > 0) state.step -= 1;
    renderAll();
  });

  $('btn-reset').addEventListener('click', () => {
    stopPlaying();
    state.step = 0;
    renderAll();
  });

  function stopPlaying() {
    state.playing = false;
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    const button = $('btn-play');
    if (button) button.textContent = 'Play';
  }

  $('btn-play').addEventListener('click', () => {
    if (state.playing) {
      stopPlaying();
      return;
    }
    if (state.step >= state.plan.steps.length) state.step = 0;
    state.playing = true;
    $('btn-play').textContent = 'Pause';
    state.timer = setInterval(() => {
      if (state.step >= state.plan.steps.length) {
        stopPlaying();
        return;
      }
      state.step += 1;
      renderAll();
    }, 900);
  });

  document.addEventListener('focusout', (event) => {
    const cell = event.target.closest('td[data-side]');
    if (!cell || !cell.dataset || !cell.dataset.side) return;
    const side = cell.dataset.side;
    const rowIndex = Number(cell.dataset.row);
    const column = cell.dataset.col;
    const table = state.data[side];
    if (!table || !table.rows[rowIndex]) return;
    const value = cell.textContent.trim();
    if (table.rows[rowIndex][column] === value) return;
    table.rows[rowIndex][column] = value;
    rebuild(true);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.closest && event.target.closest('td[data-side]')) {
      event.preventDefault();
      event.target.blur();
    }
  });

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      /* clipboard blocked — use the old way */
    }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(area);
      return copied;
    } catch (err) {
      return false;
    }
  }

  $('btn-copy').addEventListener('click', async () => {
    const button = $('btn-copy');
    const original = button.textContent;
    const copied = await copyText(sqlText());
    button.textContent = copied ? 'Copied' : 'Copy failed';
    setTimeout(() => {
      button.textContent = original;
    }, 1500);
  });

  /* ------------------------------------------------------------------ *
   * Start
   * ------------------------------------------------------------------ */

  const savedDataset = store.get(KEY_DATASET);
  const savedType = store.get(KEY_TYPE);

  const startDataset = DATASETS.find((item) => item.id === savedDataset) || DATASETS[0];
  state.datasetId = startDataset.id;
  state.data = cloneData(startDataset);
  state.keys.left = startDataset.keys.left;
  state.keys.right = startDataset.keys.right;
  if (JOIN_TYPES.some((type) => type.id === savedType)) state.joinType = savedType;

  rebuild(false);
})();
