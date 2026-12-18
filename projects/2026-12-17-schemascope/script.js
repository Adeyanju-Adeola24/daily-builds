/* =====================================================================
   schemascope — see the shape of a database, and what is wrong with it.

   The DDL is parsed in this tab. Nothing is uploaded, nothing is fetched,
   and the schema is never written to localStorage.
   ===================================================================== */
(function () {
  'use strict';

  var SAMPLES = window.SCHEMA_SAMPLES || {};

  var BOX_W = 280;
  var HEADER_H = 30;
  var ROW_H = 18;
  var MAX_ROWS = 9;
  var GAP_X = 130;
  var GAP_Y = 34;

  var SEVERITY_RANK = { error: 0, warning: 1, info: 2 };

  var state = {
    tables: [],
    views: [],
    findings: [],
    score: null,
    grade: '',
    selected: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    boxes: [],
    edges: [],
    layoutKey: '',
    panning: false,
    parsed: { tables: [], views: [], byName: {} }
  };

  /* ---------------- elements ---------------- */

  function el(id) { return document.getElementById(id); }

  var els = {
    ddl: el('ddl'),
    status: el('parseStatus'),
    lineCount: el('lineCount'),
    dropNote: el('dropNote'),
    editorWrap: el('editorWrap'),
    fileInput: el('fileInput'),
    canvas: el('diagram'),
    canvasWrap: el('canvasWrap'),
    canvasHint: el('canvasHint'),
    zoomLabel: el('zoomLabel'),
    tableList: el('tableList'),
    scoreNum: el('scoreNum'),
    scoreText: el('scoreText'),
    counts: el('counts'),
    fixList: el('fixList'),
    findings: el('findings'),
    detail: el('detail')
  };

  var ctx = els.canvas.getContext('2d');

  /* ---------------- small helpers ---------------- */

  function clamp(v, low, high) { return v < low ? low : v > high ? high : v; }

  function isWord(token, word) {
    return !!token && token.type === 'word' && token.value.toUpperCase() === word;
  }

  function tokenText(token) {
    if (token.type === 'string') return "'" + token.value + "'";
    if (token.type === 'number') return token.value;
    return token.value;
  }

  function say(message, kind) {
    els.status.textContent = message || '';
    els.status.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* =====================================================================
     1. Lexer
     ===================================================================== */

  function stripComments(text) {
    var out = '';
    var i = 0;
    var n = text.length;
    while (i < n) {
      var ch = text[i];
      if (ch === '-' && text[i + 1] === '-') {
        while (i < n && text[i] !== '\n') { out += ' '; i += 1; }
        continue;
      }
      if (ch === '/' && text[i + 1] === '*') {
        out += '  ';
        i += 2;
        while (i < n && !(text[i] === '*' && text[i + 1] === '/')) {
          out += text[i] === '\n' ? '\n' : ' ';
          i += 1;
        }
        out += '  ';
        i += 2;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        var quote = ch;
        var j = i + 1;
        out += quote;
        i += 1;
        while (j < n) {
          if (text[j] === quote) {
            if (quote === "'" && text[j + 1] === "'") { out += "''"; i = j + 2; j += 2; continue; }
            out += quote;
            i = j + 1;
            j += 1;
            break;
          }
          out += text[j];
          i = j + 1;
          j += 1;
        }
        continue;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  function tokenize(text) {
    var tokens = [];
    var i = 0;
    var n = text.length;
    while (i < n) {
      var ch = text[i];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i += 1; continue; }
      if (ch === "'") {
        var j = i + 1;
        var value = '';
        while (j < n) {
          if (text[j] === "'") {
            if (text[j + 1] === "'") { value += "'"; j += 2; continue; }
            j += 1;
            break;
          }
          value += text[j];
          j += 1;
        }
        tokens.push({ type: 'string', value: value, start: i });
        i = j;
        continue;
      }
      if (ch === '"' || ch === '`' || ch === '[') {
        var close = ch === '[' ? ']' : ch;
        var k = i + 1;
        var name = '';
        while (k < n) {
          if (text[k] === close) {
            if (close === ']' && text[k + 1] === ']') { name += ']'; k += 2; continue; }
            k += 1;
            break;
          }
          name += text[k];
          k += 1;
        }
        tokens.push({ type: 'ident', value: name, quoted: true, start: i });
        i = k;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        var m = i;
        while (m < n && /[0-9]/.test(text[m])) m += 1;
        if (text[m] === '.' && /[0-9]/.test(text[m + 1] || '')) {
          m += 1;
          while (m < n && /[0-9]/.test(text[m])) m += 1;
        }
        tokens.push({ type: 'number', value: text.slice(i, m), start: i });
        i = m;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        var w = i;
        while (w < n && /[A-Za-z0-9_$]/.test(text[w])) w += 1;
        tokens.push({ type: 'word', value: text.slice(i, w), start: i });
        i = w;
        continue;
      }
      tokens.push({ type: 'punct', value: ch, start: i });
      i += 1;
    }
    return tokens;
  }

  function lineOf(text, offset) {
    var line = 1;
    for (var i = 0; i < offset && i < text.length; i += 1) {
      if (text[i] === '\n') line += 1;
    }
    return line;
  }

  /* =====================================================================
     2. Parser
     ===================================================================== */

  var CONSTRAINT_WORDS = [
    'NOT', 'NULL', 'DEFAULT', 'PRIMARY', 'UNIQUE', 'REFERENCES', 'CHECK',
    'GENERATED', 'AUTO_INCREMENT', 'AUTOINCREMENT', 'IDENTITY', 'COLLATE',
    'COMMENT', 'CONSTRAINT', 'AS', 'STORED', 'VIRTUAL'
  ];

  var CONSTRAINT_SET = {};
  CONSTRAINT_WORDS.forEach(function (word) { CONSTRAINT_SET[word] = true; });

  function isConstraintWord(token) {
    return !!token && token.type === 'word' && CONSTRAINT_SET[token.value.toUpperCase()] === true;
  }

  function readIdentifier(tokens, index) {
    var token = tokens[index];
    if (!token || (token.type !== 'word' && token.type !== 'ident')) return null;
    return { name: token.value, next: index + 1 };
  }

  function readQualifiedName(tokens, index) {
    var first = readIdentifier(tokens, index);
    if (!first) return null;
    var name = first.name;
    var next = first.next;
    while (tokens[next] && tokens[next].type === 'punct' && tokens[next].value === '.') {
      var second = readIdentifier(tokens, next + 1);
      if (!second) break;
      name = second.name;
      next = second.next;
    }
    return { name: name, next: next };
  }

  function readParen(tokens, index) {
    if (!tokens[index] || tokens[index].value !== '(') return { text: '', next: index };
    var depth = 0;
    var text = '';
    var j = index;
    while (j < tokens.length) {
      var token = tokens[j];
      if (token.type === 'punct' && token.value === '(') { depth += 1; if (depth > 1) text += '('; }
      else if (token.type === 'punct' && token.value === ')') {
        depth -= 1;
        if (depth === 0) { j += 1; break; }
        text += ')';
      } else text += tokenText(token);
      j += 1;
    }
    return { text: text.trim(), next: j };
  }

  function readColumnList(tokens, index) {
    if (!tokens[index] || tokens[index].value !== '(') return { columns: [], next: index };
    var depth = 0;
    var columns = [];
    var current = [];
    var j = index;
    while (j < tokens.length) {
      var token = tokens[j];
      if (token.type === 'punct' && token.value === '(') { depth += 1; if (depth > 1) current.push(tokenText(token)); }
      else if (token.type === 'punct' && token.value === ')') {
        depth -= 1;
        if (depth === 0) {
          if (current.length) columns.push(current.join(' ').trim());
          j += 1;
          break;
        }
        current.push(tokenText(token));
      } else if (token.type === 'punct' && token.value === ',' && depth === 1) {
        if (current.length) columns.push(current.join(' ').trim());
        current = [];
      } else current.push(tokenText(token));
      j += 1;
    }
    return { columns: columns, next: j };
  }

  function readExpression(tokens, index) {
    var parts = [];
    var depth = 0;
    var j = index;
    while (j < tokens.length) {
      var token = tokens[j];
      if (token.type === 'punct' && token.value === '(') depth += 1;
      if (token.type === 'punct' && token.value === ')') depth -= 1;
      if (depth === 0 && j > index && isConstraintWord(token)) break;
      parts.push(tokenText(token));
      j += 1;
    }
    return { text: parts.join(' ').trim(), next: j };
  }

  function readReferences(tokens, index) {
    var name = readQualifiedName(tokens, index);
    if (!name) return { ref: null, next: index };
    var next = name.next;
    var columns = [];
    if (tokens[next] && tokens[next].type === 'punct' && tokens[next].value === '(') {
      var list = readColumnList(tokens, next);
      columns = list.columns;
      next = list.next;
    }
    return {
      ref: { table: name.name, columns: columns },
      next: next
    };
  }

  function splitTopLevel(tokens, separator) {
    var groups = [];
    var current = [];
    var depth = 0;
    for (var i = 0; i < tokens.length; i += 1) {
      var token = tokens[i];
      if (token.type === 'punct' && token.value === '(') depth += 1;
      if (token.type === 'punct' && token.value === ')') depth -= 1;
      if (depth === 0 && token.type === 'punct' && token.value === separator) {
        groups.push(current);
        current = [];
        continue;
      }
      current.push(token);
    }
    if (current.length) groups.push(current);
    return groups;
  }

  function parseColumn(tokens) {
    var column = {
      name: tokens[0].value,
      type: '',
      nullable: true,
      primary: false,
      unique: false,
      hasDefault: false,
      default: null,
      references: null,
      check: null,
      generated: false,
      autoIncrement: false,
      identity: false
    };
    var i = 1;
    var typeParts = [];
    while (i < tokens.length) {
      var token = tokens[i];
      if (token.type === 'punct' && token.value === '(' && typeParts.length) {
        var paren = readParen(tokens, i);
        typeParts[typeParts.length - 1] += '(' + paren.text + ')';
        i = paren.next;
        continue;
      }
      if (isConstraintWord(token)) break;
      typeParts.push(tokenText(token));
      i += 1;
    }
    column.type = typeParts.join(' ').trim();

    while (i < tokens.length) {
      var word = tokens[i].value.toUpperCase();
      if (word === 'CONSTRAINT') { i += 2; continue; }
      if (word === 'NOT') {
        i += 1;
        if (tokens[i] && tokens[i].value.toUpperCase() === 'NULL') { column.nullable = false; i += 1; }
        continue;
      }
      if (word === 'NULL') { column.nullable = true; i += 1; continue; }
      if (word === 'PRIMARY') {
        i += 1;
        if (tokens[i] && tokens[i].value.toUpperCase() === 'KEY') i += 1;
        column.primary = true;
        column.nullable = false;
        continue;
      }
      if (word === 'UNIQUE') { column.unique = true; i += 1; continue; }
      if (word === 'DEFAULT') {
        i += 1;
        var expr = readExpression(tokens, i);
        column.hasDefault = true;
        column.default = expr.text;
        i = expr.next;
        continue;
      }
      if (word === 'REFERENCES') {
        i += 1;
        var refs = readReferences(tokens, i);
        column.references = refs.ref;
        i = refs.next;
        continue;
      }
      if (word === 'CHECK') {
        i += 1;
        var check = readParen(tokens, i);
        column.check = check.text;
        i = check.next;
        continue;
      }
      if (word === 'GENERATED') { column.generated = true; i += 1; continue; }
      if (word === 'AUTO_INCREMENT' || word === 'AUTOINCREMENT') { column.autoIncrement = true; i += 1; continue; }
      if (word === 'IDENTITY') { column.identity = true; i += 1; continue; }
      if (word === 'COLLATE' || word === 'COMMENT') { i += 2; continue; }
      i += 1;
    }
    return column;
  }

  function parseTableConstraint(tokens) {
    var i = 0;
    if (isWord(tokens[0], 'CONSTRAINT')) i = 2;
    var kind = tokens[i] ? tokens[i].value.toUpperCase() : '';
    if (kind === 'PRIMARY') {
      var primary = readColumnList(tokens, i + 2);
      return { kind: 'primary', columns: primary.columns, next: primary.next };
    }
    if (kind === 'UNIQUE') {
      var unique = readColumnList(tokens, i + 1);
      return { kind: 'unique', columns: unique.columns, next: unique.next };
    }
    if (kind === 'FOREIGN') {
      var cols = readColumnList(tokens, i + 2);
      var refStart = cols.next;
      if (isWord(tokens[refStart], 'REFERENCES')) refStart += 1;
      var refs = readReferences(tokens, refStart);
      return { kind: 'foreign', columns: cols.columns, ref: refs.ref, next: refs.next };
    }
    if (kind === 'CHECK') {
      var check = readParen(tokens, i + 1);
      return { kind: 'check', text: check.text, next: check.next };
    }
    return null;
  }

  function makeTable(name) {
    return {
      name: name,
      columns: [],
      primaryKey: [],
      uniques: [],
      foreignKeys: [],
      checks: [],
      indexes: [],
      fromAsSelect: false
    };
  }

  function applyTableConstraint(table, constraint) {
    if (!constraint) return;
    if (constraint.kind === 'primary') {
      table.primaryKey = table.primaryKey.concat(constraint.columns);
      constraint.columns.forEach(function (name) {
        var column = findColumn(table, name);
        if (column) { column.primary = true; column.nullable = false; }
      });
      return;
    }
    if (constraint.kind === 'unique') {
      table.uniques.push(constraint.columns);
      if (constraint.columns.length === 1) {
        var column = findColumn(table, constraint.columns[0]);
        if (column) column.unique = true;
      }
      return;
    }
    if (constraint.kind === 'foreign') {
      table.foreignKeys.push({
        columns: constraint.columns,
        refTable: constraint.ref ? constraint.ref.table : null,
        refColumns: constraint.ref ? constraint.ref.columns : []
      });
      return;
    }
    if (constraint.kind === 'check') {
      table.checks.push(constraint.text);
    }
  }

  function findColumn(table, name) {
    var lower = String(name).toLowerCase();
    for (var i = 0; i < table.columns.length; i += 1) {
      if (table.columns[i].name.toLowerCase() === lower) return table.columns[i];
    }
    return null;
  }

  /* the primary key, whether it was written on the column or as a table
     constraint */
  function primaryKeyOf(table) {
    var keys = [];
    table.columns.forEach(function (column) {
      if (column.primary && keys.indexOf(column.name) === -1) keys.push(column.name);
    });
    table.primaryKey.forEach(function (name) {
      if (keys.indexOf(name) === -1) keys.push(name);
    });
    return keys;
  }

  function parseCreateTable(tokens, out, source) {
    var i = 1;
    while (i < tokens.length && tokens[i].type === 'word' &&
           ['TEMP', 'TEMPORARY', 'UNLOGGED', 'GLOBAL', 'LOCAL'].indexOf(tokens[i].value.toUpperCase()) !== -1) {
      i += 1;
    }
    if (!isWord(tokens[i], 'TABLE')) return;
    i += 1;
    if (isWord(tokens[i], 'IF') && isWord(tokens[i + 1], 'NOT') && isWord(tokens[i + 2], 'EXISTS')) i += 3;
    var name = readQualifiedName(tokens, i);
    if (!name) return;
    i = name.next;

    var table = makeTable(name.name);
    var exists = out.byName[table.name.toLowerCase()];
    if (exists) table = exists;

    if (tokens[i] && tokens[i].type === 'punct' && tokens[i].value === '(') {
      var depth = 0;
      var close = -1;
      for (var j = i; j < tokens.length; j += 1) {
        if (tokens[j].type === 'punct' && tokens[j].value === '(') depth += 1;
        if (tokens[j].type === 'punct' && tokens[j].value === ')') {
          depth -= 1;
          if (depth === 0) { close = j; break; }
        }
      }
      if (close === -1) {
        var err = new Error('the CREATE TABLE for "' + table.name + '" is missing its closing bracket');
        err.fatal = true;
        err.line = lineOf(source, tokens[i].start);
        throw err;
      }
      var body = tokens.slice(i + 1, close);
      splitTopLevel(body, ',').forEach(function (group) {
        if (!group.length) return;
        var head = group[0].value.toUpperCase();
        if (['CONSTRAINT', 'PRIMARY', 'UNIQUE', 'FOREIGN', 'CHECK', 'KEY', 'INDEX'].indexOf(head) !== -1) {
          applyTableConstraint(table, parseTableConstraint(group));
          return;
        }
        var column = parseColumn(group);
        table.columns.push(column);
        if (column.references) {
          table.foreignKeys.push({
            columns: [column.name],
            refTable: column.references.table,
            refColumns: column.references.columns
          });
        }
      });
      i = close + 1;
    }

    if (isWord(tokens[i], 'AS')) table.fromAsSelect = true;

    if (!out.byName[table.name.toLowerCase()]) {
      out.byName[table.name.toLowerCase()] = table;
      out.tables.push(table);
    }
  }

  function parseCreateIndex(tokens, out) {
    var i = 1;
    var unique = false;
    if (isWord(tokens[i], 'UNIQUE')) { unique = true; i += 1; }
    if (!isWord(tokens[i], 'INDEX')) return;
    i += 1;
    if (isWord(tokens[i], 'IF') && isWord(tokens[i + 1], 'NOT') && isWord(tokens[i + 2], 'EXISTS')) i += 3;
    if (tokens[i] && (tokens[i].type === 'word' || tokens[i].type === 'ident')) i += 1;
    if (!isWord(tokens[i], 'ON')) return;
    i += 1;
    var tableName = readQualifiedName(tokens, i);
    if (!tableName) return;
    i = tableName.next;
    if (isWord(tokens[i], 'USING')) i += 2;
    var list = readColumnList(tokens, i);
    var table = out.byName[tableName.name.toLowerCase()];
    if (table) {
      table.indexes.push({ name: table.name + '_idx_' + table.indexes.length, columns: list.columns, unique: unique });
    }
  }

  function parseAlterTable(tokens, out, source) {
    var i = 1;
    if (isWord(tokens[i], 'TABLE')) i += 1;
    if (isWord(tokens[i], 'IF') && isWord(tokens[i + 1], 'EXISTS')) i += 2;
    var name = readQualifiedName(tokens, i);
    if (!name) return;
    var table = out.byName[name.name.toLowerCase()];
    i = name.next;

    while (i < tokens.length) {
      if (!isWord(tokens[i], 'ADD')) break;
      i += 1;
      if (isWord(tokens[i], 'CONSTRAINT')) i += 2;
      if (!table) break;
      var kind = tokens[i] ? tokens[i].value.toUpperCase() : '';
      if (kind === 'PRIMARY' || kind === 'UNIQUE' || kind === 'FOREIGN' || kind === 'CHECK') {
        applyTableConstraint(table, parseTableConstraint(tokens.slice(i)));
        break;
      }
      if (kind === 'COLUMN') {
        i += 1;
        var group = [];
        var depth = 0;
        while (i < tokens.length) {
          var token = tokens[i];
          if (token.type === 'punct' && token.value === '(') depth += 1;
          if (token.type === 'punct' && token.value === ')') depth -= 1;
          if (depth === 0 && token.type === 'punct' && token.value === ',') break;
          group.push(token);
          i += 1;
        }
        var column = parseColumn(group);
        table.columns.push(column);
        if (column.references) {
          table.foreignKeys.push({
            columns: [column.name],
            refTable: column.references.table,
            refColumns: column.references.columns
          });
        }
      } else break;
      if (tokens[i] && tokens[i].type === 'punct' && tokens[i].value === ',') i += 1;
      else break;
    }
  }

  function parseDdl(text) {
    var clean = stripComments(text);
    var tokens = tokenize(clean);
    var out = { tables: [], views: [], byName: {} };
    var i = 0;
    while (i < tokens.length) {
      var start = i;
      while (i < tokens.length && !(tokens[i].type === 'punct' && tokens[i].value === ';')) i += 1;
      var statement = tokens.slice(start, i);
      i += 1;
      if (!statement.length) continue;

      if (isWord(statement[0], 'CREATE')) {
        var head = statement[1] ? statement[1].value.toUpperCase() : '';
        if (head === 'TABLE') parseCreateTable(statement, out, clean);
        else if (head === 'INDEX' || (head === 'UNIQUE' && isWord(statement[2], 'INDEX'))) parseCreateIndex(statement, out);
        else if (head === 'VIEW' || head === 'MATERIALIZED' || (head === 'OR' && isWord(statement[2], 'VIEW'))) {
          var vi = head === 'OR' ? 3 : (head === 'MATERIALIZED' ? 2 : 1);
          if (isWord(statement[vi], 'VIEW')) vi += 1;
          if (isWord(statement[vi], 'IF')) vi += 3;
          var viewName = readQualifiedName(statement, vi);
          if (viewName) out.views.push({ name: viewName.name });
        }
        continue;
      }
      if (isWord(statement[0], 'ALTER')) {
        parseAlterTable(statement, out, clean);
        continue;
      }
    }
    return out;
  }

  /* =====================================================================
     3. Checks
     ===================================================================== */

  var ENGINE_TYPES = [
    { pattern: /\bJSONB\b/i, engine: 'PostgreSQL' },
    { pattern: /\bSERIAL\b/i, engine: 'PostgreSQL' },
    { pattern: /\bBYTEA\b/i, engine: 'PostgreSQL' },
    { pattern: /\bENUM\s*\(/i, engine: 'MySQL or PostgreSQL' },
    { pattern: /\bDATETIME2\b/i, engine: 'SQL Server' },
    { pattern: /\bTINYINT\s*\(\s*1\s*\)/i, engine: 'MySQL' },
    { pattern: /\bLONGTEXT\b|\bMEDIUMTEXT\b|\bTINYTEXT\b/i, engine: 'MySQL' },
    { pattern: /\bUNSIGNED\b/i, engine: 'MySQL' },
    { pattern: /\bAUTOINCREMENT\b/i, engine: 'SQLite' }
  ];

  function styleOf(table) {
    var camel = 0;
    var snake = 0;
    table.columns.forEach(function (column) {
      if (/[A-Z]/.test(column.name) && column.name.indexOf('_') === -1) camel += 1;
      else if (column.name.indexOf('_') !== -1) snake += 1;
    });
    if (camel > snake) return 'camelCase';
    if (snake > camel) return 'snake_case';
    return 'neutral';
  }

  function isUnbounded(type) {
    var value = String(type || '').trim().toUpperCase();
    if (value === 'TEXT' || value === 'CLOB' || value === 'JSON' || value === 'JSONB') return true;
    if (/^VARCHAR$/.test(value)) return true;
    if (/^VARCHAR\s*\(\s*\d+\s*\)$/.test(value)) return false;
    if (/^CHAR/.test(value) && value.indexOf('(') === -1) return false;
    return false;
  }

  function hasLength(type) {
    return /\(\s*\d+\s*(,\s*\d+\s*)?\)/.test(String(type || ''));
  }

  function runChecks(parsed) {
    var findings = [];
    var tables = parsed.tables;
    var byName = parsed.byName;

    function add(severity, table, column, message, fix) {
      findings.push({ severity: severity, table: table, column: column, message: message, fix: fix });
    }

    tables.forEach(function (table) {
      if (table.fromAsSelect) return;

      /* 1 — no primary key */
      if (!primaryKeyOf(table).length) {
        add('error', table.name, null,
          'Table "' + table.name + '" has no primary key.',
          'Add a PRIMARY KEY (id) and make sure the key is never reused.');
      }

      /* 9 — duplicate column names */
      var seen = {};
      table.columns.forEach(function (column) {
        var key = column.name.toLowerCase();
        if (seen[key]) {
          add('error', table.name, column.name,
            'Column "' + column.name + '" is defined twice in "' + table.name + '".',
            'Remove the duplicate definition — the second one is silently ignored by most engines.');
        }
        seen[key] = true;
      });

      /* 4 — nullable UNIQUE */
      table.uniques.forEach(function (group) {
        var nullable = group.some(function (name) {
          var column = findColumn(table, name);
          return column && column.nullable;
        });
        if (nullable) {
          add('warning', table.name, group.join(', '),
            'A UNIQUE constraint in "' + table.name + '" covers a nullable column, so it still accepts two NULLs.',
            'Make the column NOT NULL, or use a partial index (WHERE col IS NOT NULL).');
        }
      });
      table.columns.forEach(function (column) {
        if (column.unique && column.nullable && !table.uniques.some(function (group) {
          return group.length === 1 && group[0].toLowerCase() === column.name.toLowerCase();
        })) {
          add('warning', table.name, column.name,
            'Column "' + column.name + '" is UNIQUE and nullable, so two NULLs are still allowed.',
            'Make it NOT NULL, or use a partial index (WHERE col IS NOT NULL).');
        }
      });

      /* 5 — money in a float */
      table.columns.forEach(function (column) {
        if (/\b(FLOAT|DOUBLE PRECISION|REAL)\b/i.test(column.type)) {
          add('warning', table.name, column.name,
            'Column "' + column.name + '" stores values in ' + column.type + ', which cannot represent money exactly.',
            'Store integer minor units (amount_cents) or DECIMAL(12,2).');
        }
      });

      /* 8 — engine specific types */
      table.columns.forEach(function (column) {
        if (column.autoIncrement) {
          add('info', table.name, column.name,
            'AUTO_INCREMENT is MySQL syntax.',
            'Use INTEGER GENERATED ALWAYS AS IDENTITY for a portable primary key.');
        }
        ENGINE_TYPES.forEach(function (entry) {
          if (entry.pattern.test(column.type)) {
            add('info', table.name, column.name,
              'Type ' + column.type + ' is ' + entry.engine + ' specific.',
              'It will not run unchanged on another engine — check your migration path.');
          }
        });
      });

      /* 7 — timestamps */
      var hasCreated = table.columns.some(function (c) { return /^created_?at$/i.test(c.name); });
      var hasUpdated = table.columns.some(function (c) { return /^updated_?at$/i.test(c.name); });
      if (!hasCreated) {
        add('info', table.name, null,
          'Table "' + table.name + '" has no created_at column.',
          'Record when a row was written — you cannot audit or replay without it.');
      }
      if (!hasUpdated) {
        add('info', table.name, null,
          'Table "' + table.name + '" has no updated_at column.',
          'Record when a row last changed, or you cannot tell stale rows from fresh ones.');
      }

      /* 10 — wide table */
      if (table.columns.length > 30) {
        add('info', table.name, null,
          'Table "' + table.name + '" has ' + table.columns.length + ' columns.',
          'Wide tables are hard to change — split rarely used columns into their own table.');
      }

      /* 12 — no secondary index (a UNIQUE constraint creates one too) */
      var uniqueGroups = {};
      table.uniques.forEach(function (group) {
        if (group.length === 1) uniqueGroups[group[0].toLowerCase()] = true;
      });
      var columnUniques = table.columns.filter(function (column) {
        return column.unique && !uniqueGroups[column.name.toLowerCase()];
      }).length;
      var secondaryIndexes = table.indexes.length + table.uniques.length + columnUniques;
      if (!secondaryIndexes && table.columns.length >= 6) {
        add('info', table.name, null,
          'Table "' + table.name + '" has ' + table.columns.length + ' columns and no index other than its primary key.',
          'Every lookup on this table is a full scan — add indexes for the columns you filter by.');
      }

      /* 2, 3, 11 — foreign keys */
      table.foreignKeys.forEach(function (fk) {
        var parent = byName[String(fk.refTable || '').toLowerCase()];
        if (!parent) {
          add('error', table.name, fk.columns.join(', '),
            'Foreign key points at table "' + fk.refTable + '", which is not in this schema.',
            'Point it at a table that exists, or add the missing table.');
          return;
        }
        if (parent.fromAsSelect) {
          add('warning', table.name, fk.columns.join(', '),
            'Foreign key points at "' + parent.name + '", which has no columns of its own.',
            'Reference a real table with a primary key.');
          return;
        }
        var indexed = table.indexes.some(function (index) {
          return index.columns.length && index.columns[0].toLowerCase() === String(fk.columns[0]).toLowerCase();
        });
        var coveredByPk = table.primaryKey.some(function (name) {
          return name.toLowerCase() === String(fk.columns[0]).toLowerCase();
        });
        if (!indexed && !coveredByPk) {
          add('warning', table.name, fk.columns.join(', '),
            'Foreign key column "' + fk.columns.join(', ') + '" has no index.',
            'Add CREATE INDEX on it — otherwise joins and cascading deletes scan the whole table.');
        }
        fk.columns.forEach(function (name) {
          var column = findColumn(table, name);
          if (column && isUnbounded(column.type)) {
            add('error', table.name, name,
              'Column "' + name + '" is ' + column.type + ' and is used as a foreign key.',
              'Give it a fixed length (VARCHAR(64)) — an unbounded text key cannot be indexed reliably.');
          }
        });
      });
    });

    /* 6 — naming style */
    var camelTables = [];
    var snakeTables = [];
    tables.forEach(function (table) {
      if (table.fromAsSelect) return;
      var style = styleOf(table);
      if (style === 'camelCase') camelTables.push(table.name);
      if (style === 'snake_case') snakeTables.push(table.name);
    });
    if (camelTables.length && snakeTables.length) {
      add('info', null, null,
        'Column naming is mixed: camelCase in ' + camelTables.join(', ') + ' and snake_case in ' + snakeTables.join(', ') + '.',
        'Pick one convention and use it everywhere — mixed naming doubles the query surface.');
    }

    findings.sort(function (a, b) {
      var rank = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      if (rank !== 0) return rank;
      var left = (a.table || '') + (a.column || '');
      var right = (b.table || '') + (b.column || '');
      return left.localeCompare(right);
    });
    return findings;
  }

  function scoreFor(findings) {
    var errors = 0;
    var warnings = 0;
    var infos = 0;
    findings.forEach(function (finding) {
      if (finding.severity === 'error') errors += 1;
      else if (finding.severity === 'warning') warnings += 1;
      else infos += 1;
    });
    var score = Math.max(0, 100 - errors * 10 - warnings * 4 - infos);
    var grade = 'F';
    if (score >= 90) grade = 'A';
    else if (score >= 80) grade = 'B';
    else if (score >= 70) grade = 'C';
    else if (score >= 60) grade = 'D';
    return { score: score, grade: grade, errors: errors, warnings: warnings, infos: infos };
  }

  /* =====================================================================
     4. Layout
     ===================================================================== */

  function parentsOf(table, byName) {
    var parents = [];
    table.foreignKeys.forEach(function (fk) {
      var parent = byName[String(fk.refTable || '').toLowerCase()];
      if (parent && parent !== table && parents.indexOf(parent.name) === -1) parents.push(parent.name);
    });
    return parents;
  }

  function computeLevels(parsed) {
    var levels = {};
    var memo = {};
    function levelOf(name, stack) {
      if (Object.prototype.hasOwnProperty.call(memo, name)) return memo[name];
      if (stack[name]) return 0;
      stack[name] = true;
      var table = parsed.byName[name.toLowerCase()];
      var best = 0;
      if (table) {
        parentsOf(table, parsed.byName).forEach(function (parent) {
          best = Math.max(best, 1 + levelOf(parent, stack));
        });
      }
      delete stack[name];
      memo[name] = best;
      return best;
    }
    parsed.tables.forEach(function (table) {
      levels[table.name] = levelOf(table.name, {});
    });
    return levels;
  }

  function buildLayout(parsed) {
    var levels = computeLevels(parsed);
    var groups = {};
    var maxLevel = 0;
    parsed.tables.forEach(function (table) {
      var level = levels[table.name] || 0;
      if (!groups[level]) groups[level] = [];
      groups[level].push(table);
      if (level > maxLevel) maxLevel = level;
    });

    var boxes = [];
    var columnHeights = {};
    var levelKeys = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; });
    levelKeys.forEach(function (level) {
      var y = 0;
      groups[level].forEach(function (table) {
        var shown = Math.min(table.columns.length, MAX_ROWS);
        var height = HEADER_H + shown * ROW_H + (table.columns.length > MAX_ROWS ? ROW_H : 0) + 10;
        var box = {
          name: table.name,
          table: table,
          x: level * (BOX_W + GAP_X),
          y: y,
          w: BOX_W,
          h: height,
          rows: table.columns.slice(0, MAX_ROWS),
          more: table.columns.length > MAX_ROWS ? table.columns.length - MAX_ROWS : 0
        };
        boxes.push(box);
        y += height + GAP_Y;
      });
      columnHeights[level] = Math.max(0, y - GAP_Y);
    });

    var tallest = 0;
    levelKeys.forEach(function (level) {
      if (columnHeights[level] > tallest) tallest = columnHeights[level];
    });
    levelKeys.forEach(function (level) {
      var offset = (tallest - columnHeights[level]) / 2;
      boxes.forEach(function (box) {
        if (levels[box.name] === level) box.y += offset;
      });
    });

    var edges = [];
    parsed.tables.forEach(function (table) {
      table.foreignKeys.forEach(function (fk) {
        var parent = parsed.byName[String(fk.refTable || '').toLowerCase()];
        if (!parent) return;
        var childBox = null;
        var parentBox = null;
        boxes.forEach(function (box) {
          if (box.name === table.name) childBox = box;
          if (box.name === parent.name) parentBox = box;
        });
        if (!childBox || !parentBox) return;

        var refColumns = fk.refColumns && fk.refColumns.length ? fk.refColumns : primaryKeyOf(parent);
        /* the relationship is 1:1 when the referencing columns are UNIQUE —
           then each parent row can be pointed at by only one child row */
        var childUnique = false;
        if (fk.columns.length === 1) {
          var fkColumn = findColumn(table, fk.columns[0]);
          childUnique = !!(fkColumn && fkColumn.unique);
        }
        table.uniques.forEach(function (group) {
          if (group.length !== fk.columns.length) return;
          var same = group.every(function (name, index) {
            return String(name).toLowerCase() === String(fk.columns[index]).toLowerCase();
          });
          if (same) childUnique = true;
        });
        var unique = childUnique;
        edges.push({
          child: table.name,
          parent: parent.name,
          columns: fk.columns,
          label: unique ? '1:1' : '1:N',
          unique: unique
        });
      });
    });

    return { boxes: boxes, edges: edges };
  }

  /* =====================================================================
     5. Drawing
     ===================================================================== */

  function relatedTables() {
    var set = {};
    if (!state.selected) return set;
    set[state.selected] = true;
    state.edges.forEach(function (edge) {
      if (edge.child === state.selected) set[edge.parent] = true;
      if (edge.parent === state.selected) set[edge.child] = true;
    });
    return set;
  }

  function rowY(box, columnName) {
    for (var i = 0; i < box.rows.length; i += 1) {
      if (box.rows[i].name.toLowerCase() === String(columnName).toLowerCase()) {
        return box.y + HEADER_H + i * ROW_H + ROW_H / 2 + 4;
      }
    }
    return box.y + box.h / 2;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawScene(context, view) {
    var zoom = view.zoom || 1;
    var dpr = view.dpr || 1;
    context.save();
    context.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * view.panX, dpr * view.panY);
    context.textBaseline = 'alphabetic';

    var related = relatedTables();
    var hasSelection = !!state.selected;

    /* edges */
    state.edges.forEach(function (edge) {
      var childBox = null;
      var parentBox = null;
      state.boxes.forEach(function (box) {
        if (box.name === edge.child) childBox = box;
        if (box.name === edge.parent) parentBox = box;
      });
      if (!childBox || !parentBox) return;
      var x1 = childBox.x + childBox.w;
      var y1 = rowY(childBox, edge.columns[0]);
      var x2 = parentBox.x;
      var y2 = parentBox.y + parentBox.h / 2;
      var highlighted = hasSelection && (edge.child === state.selected || edge.parent === state.selected);
      context.globalAlpha = hasSelection && !highlighted ? 0.18 : 1;
      context.strokeStyle = highlighted ? '#ff5c35' : 'rgba(255,255,255,.26)';
      context.lineWidth = highlighted ? 2 : 1.2;
      context.beginPath();
      context.moveTo(x1, y1);
      var bend = Math.max(40, Math.abs(x2 - x1) * 0.45);
      context.bezierCurveTo(x1 + bend, y1, x2 - bend, y2, x2, y2);
      context.stroke();

      /* arrow head */
      context.fillStyle = highlighted ? '#ff5c35' : 'rgba(255,255,255,.4)';
      context.beginPath();
      context.moveTo(x2, y2);
      context.lineTo(x2 - 7, y2 - 4);
      context.lineTo(x2 - 7, y2 + 4);
      context.closePath();
      context.fill();

      /* label */
      var midX = (x1 + x2) / 2;
      var midY = (y1 + y2) / 2 - 6;
      context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      var label = edge.label;
      var width = context.measureText(label).width + 10;
      context.fillStyle = 'rgba(8,9,11,.85)';
      roundRect(context, midX - width / 2, midY - 9, width, 15, 5);
      context.fill();
      context.fillStyle = highlighted ? '#ffb59f' : 'rgba(255,255,255,.6)';
      context.textAlign = 'center';
      context.fillText(label, midX, midY + 2);
      context.textAlign = 'left';
    });

    /* boxes */
    state.boxes.forEach(function (box) {
      var selected = box.name === state.selected;
      var dim = hasSelection && !related[box.name];
      context.globalAlpha = dim ? 0.28 : 1;

      context.fillStyle = '#141821';
      roundRect(context, box.x, box.y, box.w, box.h, 10);
      context.fill();

      context.fillStyle = selected ? 'rgba(255,92,53,.20)' : 'rgba(255,255,255,.05)';
      roundRect(context, box.x, box.y, box.w, HEADER_H + 6, 10);
      context.fill();
      context.fillStyle = selected ? 'rgba(255,92,53,.20)' : 'rgba(255,255,255,.05)';
      context.fillRect(box.x, box.y + HEADER_H - 6, box.w, 6);

      context.strokeStyle = selected ? '#ff5c35' : 'rgba(255,255,255,.14)';
      context.lineWidth = selected ? 2 : 1;
      roundRect(context, box.x, box.y, box.w, box.h, 10);
      context.stroke();

      context.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      context.fillStyle = '#f2f5fa';
      context.fillText(box.name, box.x + 11, box.y + 20);

      var table = box.table;
      box.rows.forEach(function (column, index) {
        var y = box.y + HEADER_H + index * ROW_H + 14;
        var isFk = table.foreignKeys.some(function (fk) {
          return fk.columns.some(function (name) { return name.toLowerCase() === column.name.toLowerCase(); });
        });
        context.font = '11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        context.fillStyle = column.primary ? '#ffe0a3' : '#c8d0dc';
        context.fillText(column.name, box.x + 11, y);
        var markerX = box.x + 11 + context.measureText(column.name).width + 6;
        if (column.primary) {
          context.fillStyle = 'rgba(255,200,87,.18)';
          roundRect(context, markerX, y - 10, 20, 13, 4);
          context.fill();
          context.fillStyle = '#ffe0a3';
          context.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
          context.fillText('PK', markerX + 3, y - 1);
          markerX += 26;
        }
        if (isFk) {
          context.fillStyle = 'rgba(90,169,255,.18)';
          roundRect(context, markerX, y - 10, 18, 13, 4);
          context.fill();
          context.fillStyle = '#b9d8ff';
          context.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
          context.fillText('FK', markerX + 3, y - 1);
        }
        context.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        context.fillStyle = '#78828f';
        context.textAlign = 'right';
        var typeText = column.type.length > 16 ? column.type.slice(0, 15) + '...' : column.type;
        context.fillText(typeText, box.x + box.w - 11, y);
        context.textAlign = 'left';
      });

      if (box.more) {
        var moreY = box.y + HEADER_H + box.rows.length * ROW_H + 13;
        context.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        context.fillStyle = '#78828f';
        context.fillText('+ ' + box.more + ' more', box.x + 11, moreY);
      }
    });

    context.globalAlpha = 1;
    context.restore();
  }

  function render() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.max(1, els.canvas.clientWidth);
    var height = Math.max(1, els.canvas.clientHeight);
    if (els.canvas.width !== Math.round(width * dpr) || els.canvas.height !== Math.round(height * dpr)) {
      els.canvas.width = Math.round(width * dpr);
      els.canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
    if (!state.boxes.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#6f7a8c';
      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No tables yet — paste a schema or load a sample.', width / 2, height / 2);
      ctx.textAlign = 'left';
      return;
    }
    drawScene(ctx, { zoom: state.zoom, panX: state.panX, panY: state.panY, dpr: dpr });
  }

  function contentBounds() {
    if (!state.boxes.length) return { x: 0, y: 0, w: 1, h: 1 };
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    state.boxes.forEach(function (box) {
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    });
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function fitToScreen() {
    if (!state.boxes.length) { render(); return; }
    var bounds = contentBounds();
    var width = els.canvas.clientWidth;
    var height = els.canvas.clientHeight;
    var zoom = clamp(Math.min((width - 40) / bounds.w, (height - 40) / bounds.h), 0.25, 1.4);
    state.zoom = zoom;
    state.panX = (width - bounds.w * zoom) / 2 - bounds.x * zoom;
    state.panY = (height - bounds.h * zoom) / 2 - bounds.y * zoom;
    updateZoomLabel();
    render();
  }

  function updateZoomLabel() {
    els.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
  }

  function zoomBy(factor, anchorX, anchorY) {
    if (!state.boxes.length) return;
    var next = clamp(state.zoom * factor, 0.15, 4);
    if (Math.abs(next - state.zoom) < 0.0001) return;
    var width = els.canvas.clientWidth;
    var height = els.canvas.clientHeight;
    var ax = anchorX === undefined ? width / 2 : anchorX;
    var ay = anchorY === undefined ? height / 2 : anchorY;
    var worldX = (ax - state.panX) / state.zoom;
    var worldY = (ay - state.panY) / state.zoom;
    state.zoom = next;
    state.panX = ax - worldX * next;
    state.panY = ay - worldY * next;
    updateZoomLabel();
    render();
  }

  /* =====================================================================
     6. Panels
     ===================================================================== */

  function renderTableList(parsed) {
    els.tableList.textContent = '';
    parsed.tables.forEach(function (table) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'trow';
      button.dataset.name = table.name;
      button.setAttribute('aria-pressed', state.selected === table.name ? 'true' : 'false');

      var name = document.createElement('span');
      name.className = 'tname';
      name.textContent = table.name;

      var meta = document.createElement('span');
      meta.className = 'tmeta';
      meta.textContent = table.columns.length + ' cols';

      var count = state.findings.filter(function (finding) {
        return finding.table === table.name;
      }).length;
      var badge = document.createElement('span');
      badge.className = 'tbadge' + (count ? (hasError(table.name) ? ' bad' : ' warn') : '');
      badge.textContent = String(count);

      button.appendChild(name);
      button.appendChild(meta);
      button.appendChild(badge);
      button.addEventListener('click', function () { selectTable(table.name); });
      els.tableList.appendChild(button);
    });

    parsed.views.forEach(function (view) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'trow view';
      button.disabled = true;
      var name = document.createElement('span');
      name.className = 'tname';
      name.textContent = view.name;
      var meta = document.createElement('span');
      meta.className = 'tmeta';
      meta.textContent = 'view';
      button.appendChild(name);
      button.appendChild(meta);
      els.tableList.appendChild(button);
    });
  }

  function hasError(tableName) {
    return state.findings.some(function (finding) {
      return finding.table === tableName && finding.severity === 'error';
    });
  }

  function renderScore() {
    var totals = scoreFor(state.findings);
    els.scoreNum.textContent = state.tables.length ? String(totals.score) : '—';
    els.scoreNum.className = 'scorenum mono' + (!state.tables.length ? '' :
      totals.errors ? ' bad' : totals.warnings ? ' warn' : totals.info ? ' info' : '');
    if (!state.tables.length) {
      els.scoreText.textContent = 'Load a schema to score it.';
    } else {
      els.scoreText.textContent = 'out of 100 — grade ' + totals.grade + ' for ' +
        state.tables.length + ' table' + (state.tables.length === 1 ? '' : 's') +
        (state.views.length ? ' and ' + state.views.length + ' view' + (state.views.length === 1 ? '' : 's') : '') + '.';
    }

    els.counts.textContent = '';
    [
      { label: 'errors', value: totals.errors, className: 'bad' },
      { label: 'warnings', value: totals.warnings, className: 'warn' },
      { label: 'info', value: totals.infos, className: 'info' }
    ].forEach(function (item) {
      var li = document.createElement('li');
      li.className = item.className;
      li.textContent = item.value + ' ' + item.label;
      els.counts.appendChild(li);
    });

    els.fixList.textContent = '';
    var first = state.findings.slice(0, 3);
    if (!first.length) {
      var empty = document.createElement('li');
      empty.className = 'empty-note';
      empty.textContent = state.tables.length ? 'Nothing to fix — this schema is clean.' : 'No findings yet.';
      els.fixList.appendChild(empty);
    } else {
      first.forEach(function (finding) {
        var li = document.createElement('li');
        var sev = document.createElement('span');
        sev.className = 'sev ' + finding.severity;
        sev.textContent = finding.severity;
        li.appendChild(sev);
        var text = document.createElement('span');
        text.textContent = finding.message;
        li.appendChild(text);
        els.fixList.appendChild(li);
      });
    }

    els.findings.textContent = '';
    if (!state.findings.length) {
      var note = document.createElement('li');
      note.className = 'empty-note';
      note.textContent = state.tables.length ? 'No findings. Every check passed.' : 'Paste a schema to see the findings.';
      els.findings.appendChild(note);
      return;
    }
    state.findings.forEach(function (finding) {
      var li = document.createElement('li');
      li.className = 'finding ' + finding.severity;

      var head = document.createElement('div');
      head.className = 'head';
      var sev = document.createElement('span');
      sev.className = 'sev ' + finding.severity;
      sev.textContent = finding.severity;
      head.appendChild(sev);
      if (finding.table) {
        var where = document.createElement('span');
        where.className = 'where';
        where.textContent = finding.table + (finding.column ? ' · ' + finding.column : '');
        head.appendChild(where);
      }
      li.appendChild(head);

      var message = document.createElement('p');
      message.textContent = finding.message;
      li.appendChild(message);

      var fix = document.createElement('p');
      fix.className = 'fix';
      fix.textContent = 'Fix: ' + finding.fix;
      li.appendChild(fix);

      if (finding.table) {
        li.addEventListener('click', function () { selectTable(finding.table, false); });
        li.style.cursor = 'pointer';
      }
      els.findings.appendChild(li);
    });
  }

  function renderDetail(parsed) {
    els.detail.textContent = '';
    if (!state.selected) {
      var note = document.createElement('p');
      note.className = 'muted';
      note.textContent = 'Click a table in the diagram or in the list.';
      els.detail.appendChild(note);
      return;
    }
    var table = parsed.byName[String(state.selected).toLowerCase()];
    if (!table) return;

    var heading = document.createElement('h4');
    heading.textContent = table.name;
    els.detail.appendChild(heading);

    var meta = document.createElement('p');
    meta.className = 'meta';
    var keys = primaryKeyOf(table);
    meta.textContent = table.columns.length + ' columns · ' +
      (keys.length ? 'PK ' + keys.join(', ') : 'no primary key') + ' · ' +
      table.indexes.length + ' index' + (table.indexes.length === 1 ? '' : 'es');
    els.detail.appendChild(meta);

    var columnSection = document.createElement('div');
    columnSection.className = 'section';
    columnSection.textContent = 'Columns';
    els.detail.appendChild(columnSection);

    var list = document.createElement('ul');
    table.columns.forEach(function (column) {
      var li = document.createElement('li');
      var name = document.createElement('span');
      name.className = 'cname';
      name.textContent = column.name;
      var type = document.createElement('span');
      type.className = 'ctype';
      type.textContent = column.type || '—';
      li.appendChild(name);
      li.appendChild(type);
      if (column.primary) {
        var pk = document.createElement('span');
        pk.className = 'flag pk';
        pk.textContent = 'PK';
        li.appendChild(pk);
      }
      if (column.references) {
        var fk = document.createElement('span');
        fk.className = 'flag fk';
        fk.textContent = 'FK';
        li.appendChild(fk);
      }
      if (column.nullable && !column.primary) {
        var nullable = document.createElement('span');
        nullable.className = 'flag';
        nullable.textContent = 'null';
        li.appendChild(nullable);
      }
      list.appendChild(li);
    });
    els.detail.appendChild(list);

    if (table.foreignKeys.length) {
      var refSection = document.createElement('div');
      refSection.className = 'section';
      refSection.textContent = 'References';
      els.detail.appendChild(refSection);
      var refList = document.createElement('ul');
      table.foreignKeys.forEach(function (fk) {
        var li = document.createElement('li');
        var name = document.createElement('span');
        name.className = 'cname';
        name.textContent = fk.columns.join(', ') + ' → ' + fk.refTable;
        li.appendChild(name);
        var type = document.createElement('span');
        type.className = 'ctype';
        type.textContent = (fk.refColumns && fk.refColumns.length ? fk.refColumns.join(', ') : 'primary key');
        li.appendChild(type);
        refList.appendChild(li);
      });
      els.detail.appendChild(refList);
    }

    if (table.indexes.length) {
      var indexSection = document.createElement('div');
      indexSection.className = 'section';
      indexSection.textContent = 'Indexes';
      els.detail.appendChild(indexSection);
      var indexList = document.createElement('ul');
      table.indexes.forEach(function (index) {
        var li = document.createElement('li');
        var name = document.createElement('span');
        name.className = 'cname';
        name.textContent = index.columns.join(', ');
        li.appendChild(name);
        var type = document.createElement('span');
        type.className = 'ctype';
        type.textContent = index.unique ? 'unique' : 'index';
        li.appendChild(type);
        indexList.appendChild(li);
      });
      els.detail.appendChild(indexList);
    }
  }

  function selectTable(name, toggle) {
    if (toggle === false) state.selected = name;
    else state.selected = state.selected === name ? null : name;
    var buttons = els.tableList.querySelectorAll('.trow');
    Array.prototype.forEach.call(buttons, function (button) {
      if (!button.dataset.name) return;
      button.setAttribute('aria-pressed', state.selected === button.dataset.name ? 'true' : 'false');
    });
    render();
    renderDetail(state.parsed);
  }

  /* =====================================================================
     7. Reports and exports
     ===================================================================== */

  function reportMarkdown() {
    var totals = scoreFor(state.findings);
    var lines = [];
    lines.push('# Schema review');
    lines.push('');
    lines.push('**Score:** ' + totals.score + '/100 (grade ' + totals.grade + ')');
    lines.push('');
    lines.push('- Tables: ' + state.tables.length);
    if (state.views.length) lines.push('- Views: ' + state.views.length);
    lines.push('- Errors: ' + totals.errors + ' · Warnings: ' + totals.warnings + ' · Info: ' + totals.infos);
    lines.push('');
    if (!state.findings.length) {
      lines.push('No findings. Every check passed.');
      return lines.join('\n');
    }
    lines.push('## Fix these first');
    lines.push('');
    state.findings.slice(0, 3).forEach(function (finding, index) {
      lines.push((index + 1) + '. **' + finding.severity.toUpperCase() + '** — ' + finding.message + ' ' + finding.fix);
    });
    lines.push('');
    lines.push('## Every finding');
    lines.push('');
    ['error', 'warning', 'info'].forEach(function (severity) {
      var group = state.findings.filter(function (finding) { return finding.severity === severity; });
      if (!group.length) return;
      lines.push('### ' + severity.charAt(0).toUpperCase() + severity.slice(1) + ' (' + group.length + ')');
      lines.push('');
      group.forEach(function (finding) {
        var where = finding.table ? '`' + finding.table + (finding.column ? ' · ' + finding.column : '') + '`' : 'schema';
        lines.push('- ' + where + ' — ' + finding.message + ' ' + finding.fix);
      });
      lines.push('');
    });
    lines.push('## Tables');
    lines.push('');
    state.tables.forEach(function (table) {
      var keys = primaryKeyOf(table);
      lines.push('- `' + table.name + '` — ' + table.columns.length + ' columns' +
        (keys.length ? ', PK ' + keys.join(', ') : ', no primary key'));
    });
    lines.push('');
    lines.push('_Generated by SchemaScope on ' + new Date().toISOString().slice(0, 10) + '._');
    return lines.join('\n');
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function exportDiagram() {
    if (!state.boxes.length) {
      say('There is no diagram to export yet.', 'bad');
      return;
    }
    var bounds = contentBounds();
    var scale = 2;
    var width = Math.ceil(bounds.w * scale) + 40;
    var height = Math.ceil(bounds.h * scale) + 40;
    var canvas = document.createElement('canvas');
    canvas.width = Math.min(4000, width);
    canvas.height = Math.min(4000, height);
    var context = canvas.getContext('2d');
    context.fillStyle = '#08090b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawScene(context, {
      zoom: scale,
      panX: 20 - bounds.x * scale,
      panY: 20 - bounds.y * scale,
      dpr: 1
    });
    canvas.toBlob(function (blob) {
      if (!blob) {
        say('The diagram could not be encoded as a PNG.', 'bad');
        return;
      }
      downloadBlob(blob, 'schemascope-diagram.png');
      say('Diagram saved as schemascope-diagram.png (' + Math.round(blob.size / 1024) + ' KB).', 'ok');
    }, 'image/png');
  }

  function copyReport() {
    if (!state.tables.length) {
      say('Load a schema first — there is no report to copy.', 'bad');
      return;
    }
    var text = reportMarkdown();
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      say('This browser will not copy text to the clipboard. Use Download report instead.', 'bad');
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      say('The review report is on your clipboard.', 'ok');
    }).catch(function () {
      say('Your browser blocked the clipboard. Use Download report instead.', 'bad');
    });
  }

  function downloadReport() {
    if (!state.tables.length) {
      say('Load a schema first — there is no report to download.', 'bad');
      return;
    }
    downloadBlob(new Blob([reportMarkdown()], { type: 'text/markdown' }), 'schemascope-report.md');
    say('Report saved as schemascope-report.md.', 'ok');
  }

  /* =====================================================================
     8. Wiring
     ===================================================================== */

  function analyse() {
    var text = els.ddl.value;
    els.lineCount.textContent = text ? text.split('\n').length + ' lines' : '0 lines';

    if (!text.trim()) {
      state.tables = [];
      state.views = [];
      state.findings = [];
      state.boxes = [];
      state.edges = [];
      state.selected = null;
      state.parsed = { tables: [], views: [], byName: {} };
      renderTableList(state.parsed);
      renderScore();
      renderDetail(state.parsed);
      render();
      els.canvasHint.hidden = true;
      say('Nothing loaded yet.');
      return;
    }

    var parsed;
    try {
      parsed = parseDdl(text);
    } catch (err) {
      say('Could not read the schema: ' + err.message + (err.line ? ' (line ' + err.line + ')' : ''), 'bad');
      state.tables = [];
      state.views = [];
      state.findings = [];
      state.boxes = [];
      state.edges = [];
      state.selected = null;
      state.parsed = { tables: [], views: [], byName: {} };
      renderTableList(state.parsed);
      renderScore();
      renderDetail(state.parsed);
      render();
      return;
    }

    state.parsed = parsed;
    state.tables = parsed.tables;
    state.views = parsed.views;
    state.findings = runChecks(parsed);
    if (state.selected && !parsed.byName[String(state.selected).toLowerCase()]) state.selected = null;

    var layout = buildLayout(parsed);
    state.boxes = layout.boxes;
    state.edges = layout.edges;

    renderTableList(parsed);
    renderScore();
    renderDetail(parsed);
    fitToScreen();
    els.canvasHint.hidden = !state.boxes.length;

    var totals = scoreFor(state.findings);
    if (!state.tables.length) {
      say('No CREATE TABLE found in that text.', 'bad');
    } else {
      say('Read ' + state.tables.length + ' table' + (state.tables.length === 1 ? '' : 's') +
        (state.views.length ? ' and ' + state.views.length + ' view' + (state.views.length === 1 ? '' : 's') : '') +
        ' — ' + totals.errors + ' errors, ' + totals.warnings + ' warnings, ' + totals.infos + ' notes. Score ' +
        totals.score + '/100.', totals.errors ? 'bad' : totals.warnings ? '' : 'ok');
    }
    saveSettings();
  }

  var analyseTimer = null;
  function scheduleAnalyse() {
    if (analyseTimer) window.clearTimeout(analyseTimer);
    analyseTimer = window.setTimeout(analyse, 300);
  }

  els.ddl.addEventListener('input', scheduleAnalyse);

  function loadSample(id) {
    var sample = SAMPLES[id];
    if (!sample) return;
    els.ddl.value = sample.sql;
    state.selected = null;
    analyse();
    say(sample.label + ' schema loaded.', 'ok');
  }

  el('sampleCommerce').addEventListener('click', function () { loadSample('commerce'); });
  el('samplePos').addEventListener('click', function () { loadSample('pos'); });
  el('sampleLegacy').addEventListener('click', function () { loadSample('legacy'); });

  el('clearBtn').addEventListener('click', function () {
    els.ddl.value = '';
    state.selected = null;
    analyse();
  });

  els.fileInput.addEventListener('change', function () {
    var file = els.fileInput.files && els.fileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      els.ddl.value = String(reader.result || '');
      state.selected = null;
      analyse();
      say('Loaded ' + file.name + '.', 'ok');
    };
    reader.onerror = function () {
      say('That file could not be read.', 'bad');
    };
    reader.readAsText(file);
  });

  ['dragenter', 'dragover'].forEach(function (name) {
    els.editorWrap.addEventListener(name, function (event) {
      event.preventDefault();
      els.dropNote.hidden = false;
    });
  });
  ['dragleave', 'dragend'].forEach(function (name) {
    els.editorWrap.addEventListener(name, function () { els.dropNote.hidden = true; });
  });
  els.editorWrap.addEventListener('drop', function (event) {
    event.preventDefault();
    els.dropNote.hidden = true;
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      els.ddl.value = String(reader.result || '');
      state.selected = null;
      analyse();
      say('Loaded ' + file.name + '.', 'ok');
    };
    reader.onerror = function () { say('That file could not be read.', 'bad'); };
    reader.readAsText(file);
  });

  /* canvas interaction */
  function canvasPoint(event) {
    var rect = els.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function worldPoint(point) {
    return { x: (point.x - state.panX) / state.zoom, y: (point.y - state.panY) / state.zoom };
  }

  function hitTable(world) {
    var found = null;
    state.boxes.forEach(function (box) {
      if (world.x >= box.x && world.x <= box.x + box.w && world.y >= box.y && world.y <= box.y + box.h) {
        found = box.name;
      }
    });
    return found;
  }

  els.canvas.addEventListener('pointerdown', function (event) {
    var point = canvasPoint(event);
    var world = worldPoint(point);
    var name = hitTable(world);
    if (name) {
      selectTable(name);
      return;
    }
    state.panning = true;
    els.canvas.classList.add('dragging');
    els.canvas.setPointerCapture(event.pointerId);
    state.panStart = { x: point.x, y: point.y, panX: state.panX, panY: state.panY };
  });

  els.canvas.addEventListener('pointermove', function (event) {
    if (!state.panning) return;
    var point = canvasPoint(event);
    state.panX = state.panStart.panX + (point.x - state.panStart.x);
    state.panY = state.panStart.panY + (point.y - state.panStart.y);
    render();
  });

  function endPan(event) {
    if (!state.panning) return;
    state.panning = false;
    els.canvas.classList.remove('dragging');
    if (event && event.pointerId !== undefined && els.canvas.hasPointerCapture(event.pointerId)) {
      els.canvas.releasePointerCapture(event.pointerId);
    }
  }

  els.canvas.addEventListener('pointerup', endPan);
  els.canvas.addEventListener('pointercancel', endPan);

  els.canvas.addEventListener('wheel', function (event) {
    if (!state.boxes.length) return;
    event.preventDefault();
    var point = canvasPoint(event);
    var factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomBy(factor, point.x, point.y);
  }, { passive: false });

  els.canvas.addEventListener('keydown', function (event) {
    var step = 40;
    if (event.key === 'ArrowLeft') { state.panX += step; }
    else if (event.key === 'ArrowRight') { state.panX -= step; }
    else if (event.key === 'ArrowUp') { state.panY += step; }
    else if (event.key === 'ArrowDown') { state.panY -= step; }
    else if (event.key === '+' || event.key === '=') { zoomBy(1.2); event.preventDefault(); return; }
    else if (event.key === '-') { zoomBy(1 / 1.2); event.preventDefault(); return; }
    else if (event.key === '0') { fitToScreen(); event.preventDefault(); return; }
    else if (event.key === 'Escape') { state.selected = null; render(); renderDetail(state.parsed); renderTableList(state.parsed); event.preventDefault(); return; }
    else return;
    event.preventDefault();
    render();
  });

  el('zoomIn').addEventListener('click', function () { zoomBy(1.25); });
  el('zoomOut').addEventListener('click', function () { zoomBy(1 / 1.25); });
  el('fitBtn').addEventListener('click', fitToScreen);
  el('layoutBtn').addEventListener('click', function () {
    if (!state.parsed) return;
    var layout = buildLayout(state.parsed);
    state.boxes = layout.boxes;
    state.edges = layout.edges;
    fitToScreen();
  });
  el('pngBtn').addEventListener('click', exportDiagram);
  el('copyReport').addEventListener('click', copyReport);
  el('mdBtn').addEventListener('click', downloadReport);

  if (window.ResizeObserver) {
    var observer = new ResizeObserver(function () {
      render();
    });
    observer.observe(els.canvasWrap);
  } else {
    window.addEventListener('resize', render);
  }

  /* settings are kept — the schema never is */
  var SETTINGS_KEY = 'schemascope.settings';

  function saveSettings() {
    var sampleId = null;
    Object.keys(SAMPLES).forEach(function (id) {
      if (SAMPLES[id].sql === els.ddl.value) sampleId = id;
    });
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sample: sampleId }));
    } catch (err) { /* private mode */ }
  }

  try {
    var saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}');
    if (saved.sample && SAMPLES[saved.sample]) {
      els.ddl.value = SAMPLES[saved.sample].sql;
    }
  } catch (err) { /* private mode */ }

  analyse();

  /* a small read-only hook so the diagram can be inspected by a test
     runner without scraping the canvas */
  window.__scope = {
    boxes: function () {
      return state.boxes.map(function (box) {
        return { name: box.name, x: box.x, y: box.y, w: box.w, h: box.h, rows: box.rows.length };
      });
    },
    edges: function () {
      return state.edges.map(function (edge) {
        return { child: edge.child, parent: edge.parent, label: edge.label };
      });
    },
    findings: function () {
      return state.findings.map(function (finding) {
        return { severity: finding.severity, table: finding.table, column: finding.column };
      });
    },
    score: function () { return scoreFor(state.findings); }
  };
})();
