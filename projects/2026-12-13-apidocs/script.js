/* API Docs — read an OpenAPI 3 or Swagger 2 document and show it as a reference. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Small helpers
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

  const KEY_SPEC = 'apidocs.spec';
  const KEY_METHODS = 'apidocs.methods';
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  const ALL_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

  const SAMPLES = window.APIDOCS_SAMPLES || { openapi3: null, swagger2: null };

  const state = {
    spec: null,
    endpoints: [],
    filtered: [],
    search: '',
    methods: new Set(),
    curls: {}
  };

  /* ------------------------------------------------------------------ *
   * A small YAML subset parser (maps, lists, scalars, block scalars)
   * ------------------------------------------------------------------ */

  function parseYaml(text) {
    const rawLines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const lines = [];

    for (let i = 0; i < rawLines.length; i += 1) {
      const original = rawLines[i];
      const trimmed = original.replace(/\s+$/, '');
      if (!trimmed.trim()) continue;
      if (/^\s*#/.test(trimmed)) continue;
      const indent = trimmed.length - trimmed.replace(/^ +/, '').length;
      lines.push({ indent, text: trimmed.slice(indent), lineNo: i + 1, raw: original });
    }

    if (!lines.length) throw new Error('the file is empty');

    let pos = 0;

    function findColon(line) {
      let quote = null;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (quote) {
          if (ch === '\\') {
            i += 1;
            continue;
          }
          if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          continue;
        }
        if (ch === ':' && (i + 1 === line.length || /\s/.test(line[i + 1]))) return i;
      }
      return -1;
    }

    function unquote(text) {
      if (text.length >= 2) {
        const first = text[0];
        const last = text[text.length - 1];
        if ((first === '"' && last === '"') || (first === "'" && last === "'")) return text.slice(1, -1);
      }
      return text;
    }

    function splitFlow(text) {
      const out = [];
      let depth = 0;
      let quote = null;
      let current = '';
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (quote) {
          current += ch;
          if (ch === '\\' && i + 1 < text.length) {
            current += text[i + 1];
            i += 1;
            continue;
          }
          if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          current += ch;
          continue;
        }
        if (ch === '[' || ch === '{') {
          depth += 1;
          current += ch;
          continue;
        }
        if (ch === ']' || ch === '}') {
          depth -= 1;
          current += ch;
          continue;
        }
        if (ch === ',' && depth === 0) {
          out.push(current.trim());
          current = '';
          continue;
        }
        current += ch;
      }
      if (current.trim()) out.push(current.trim());
      return out;
    }

    function parseScalar(raw) {
      let text = String(raw).trim();
      if (!text) return null;
      if (text.charAt(0) === '"' || text.charAt(0) === "'") {
        const quote = text.charAt(0);
        let out = '';
        for (let i = 1; i < text.length; i += 1) {
          const ch = text[i];
          if (quote === '"' && ch === '\\') {
            const next = text[i + 1];
            const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/' };
            out += map[next] !== undefined ? map[next] : next;
            i += 1;
            continue;
          }
          if (ch === quote) break;
          out += ch;
        }
        return out;
      }
      const hash = text.indexOf(' #');
      if (hash !== -1) text = text.slice(0, hash).trim();
      if (text.charAt(0) === '[' && text.charAt(text.length - 1) === ']') {
        const inner = text.slice(1, -1).trim();
        if (!inner) return [];
        return splitFlow(inner).map(parseScalar);
      }
      if (text.charAt(0) === '{' && text.charAt(text.length - 1) === '}') {
        const inner = text.slice(1, -1).trim();
        const obj = {};
        if (!inner) return obj;
        splitFlow(inner).forEach((piece) => {
          const idx = findColon(piece);
          if (idx === -1) return;
          obj[unquote(piece.slice(0, idx).trim())] = parseScalar(piece.slice(idx + 1));
        });
        return obj;
      }
      if (text === 'true' || text === 'True') return true;
      if (text === 'false' || text === 'False') return false;
      if (text === 'null' || text === 'Null' || text === '~') return null;
      if (/^-?\d+$/.test(text)) return Number(text);
      if (/^-?\d*\.\d+$/.test(text)) return Number(text);
      return text;
    }

    function parseBlockScalar(header, parentIndent) {
      const folded = header.charAt(0) === '>';
      const collected = [];
      let base = null;
      while (pos < lines.length) {
        const line = lines[pos];
        if (line.indent <= parentIndent) break;
        if (base === null) base = line.indent;
        collected.push(line.raw.slice(Math.min(base, line.raw.length - line.indent)));
        pos += 1;
      }
      return folded ? collected.join(' ') : collected.join('\n');
    }

    function parseMap(indent) {
      const obj = {};
      while (pos < lines.length) {
        const line = lines[pos];
        if (line.indent < indent) break;
        if (line.indent > indent) {
          pos += 1;
          continue;
        }
        if (line.text === '-' || line.text.indexOf('- ') === 0) break;
        const idx = findColon(line.text);
        if (idx === -1) {
          pos += 1;
          continue;
        }
        const key = unquote(line.text.slice(0, idx).trim());
        const rest = line.text.slice(idx + 1).trim();
        pos += 1;
        if (rest === '') {
          if (pos < lines.length && lines[pos].indent > indent) obj[key] = parseBlock(lines[pos].indent);
          else obj[key] = null;
        } else if (/^[|>][-+]?\d*$/.test(rest)) {
          obj[key] = parseBlockScalar(rest, indent);
        } else {
          obj[key] = parseScalar(rest);
        }
      }
      return obj;
    }

    function parseSeq(indent) {
      const arr = [];
      while (pos < lines.length) {
        const line = lines[pos];
        if (line.indent !== indent) break;
        if (!(line.text === '-' || line.text.indexOf('- ') === 0)) break;
        const rest = line.text === '-' ? '' : line.text.slice(2).trim();
        pos += 1;
        if (rest === '') {
          if (pos < lines.length && lines[pos].indent > indent) arr.push(parseBlock(lines[pos].indent));
          else arr.push(null);
          continue;
        }
        if (findColon(rest) !== -1 && !(rest.charAt(0) === '"' && rest.charAt(rest.length - 1) === '"')) {
          lines[pos - 1] = { indent: indent + 2, text: rest, lineNo: line.lineNo, raw: line.raw };
          pos -= 1;
          arr.push(parseMap(indent + 2));
          continue;
        }
        arr.push(parseScalar(rest));
      }
      return arr;
    }

    function parseBlock(indent) {
      const line = lines[pos];
      if (!line) return null;
      if (line.text === '-' || line.text.indexOf('- ') === 0) return parseSeq(indent);
      return parseMap(indent);
    }

    const result = parseBlock(lines[0].indent);
    return result;
  }

  /* ------------------------------------------------------------------ *
   * Spec helpers
   * ------------------------------------------------------------------ */

  function parseSpecText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) throw new Error('The file is empty — there is no spec to read.');
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
      try {
        return JSON.parse(trimmed);
      } catch (err) {
        throw new Error('That is not valid JSON: ' + err.message);
      }
    }
    try {
      return parseYaml(trimmed);
    } catch (err) {
      throw new Error('That is not valid YAML: ' + err.message);
    }
  }

  function resolveRef(spec, ref) {
    if (typeof ref !== 'string' || ref.charAt(0) !== '#') return null;
    const parts = ref
      .slice(1)
      .split('/')
      .filter(Boolean)
      .map((part) => decodeURIComponent(part.replace(/~1/g, '/').replace(/~0/g, '~')));
    let current = spec;
    for (const part of parts) {
      if (current === null || current === undefined) return null;
      current = current[part];
    }
    return current === undefined ? null : current;
  }

  function resolveNode(spec, node) {
    if (!node || typeof node !== 'object') return node || null;
    if (node.$ref) {
      const target = resolveRef(spec, node.$ref);
      return target || null;
    }
    return node;
  }

  function refName(schema) {
    if (schema && schema.$ref) return schema.$ref.split('/').pop();
    return null;
  }

  function inferType(spec, schema) {
    if (!schema || typeof schema !== 'object') return 'any';
    if (schema.$ref) {
      const target = resolveRef(spec, schema.$ref);
      if (!target) return 'object';
      const inner = inferType(spec, target);
      return inner === 'object' ? 'object' : inner;
    }
    if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
      return 'one of ' + schema.oneOf.map((s) => refName(s) || inferType(spec, s)).join(' | ');
    }
    if (Array.isArray(schema.anyOf) && schema.anyOf.length) {
      return 'one of ' + schema.anyOf.map((s) => refName(s) || inferType(spec, s)).join(' | ');
    }
    if (Array.isArray(schema.allOf) && schema.allOf.length) {
      return 'all of ' + schema.allOf.map((s) => refName(s) || inferType(spec, s)).join(' | ');
    }
    if (schema.type === 'array') return 'array of ' + inferType(spec, schema.items || {});
    if (schema.type === 'object' || schema.properties) return 'object';
    if (schema.type) return schema.type;
    if (schema.enum) return 'string';
    return 'any';
  }

  function stringExample(name) {
    const n = String(name || '').toLowerCase();
    if (n === 'id') return '1';
    if (n.endsWith('id')) return 'example-id';
    if (n.includes('email')) return 'user@example.com';
    if (n.includes('name')) return 'Ada Lovelace';
    if (n.includes('title')) return 'Example title';
    if (n.includes('url')) return 'https://example.com';
    if (n.includes('phone')) return '+2348000000000';
    if (n.includes('date')) return '2026-01-01';
    if (n.includes('status')) return 'active';
    if (n.includes('currency')) return 'NGN';
    return 'example';
  }

  function exampleFor(spec, schema, name) {
    if (!schema || typeof schema !== 'object') return '';
    if (schema.example !== undefined) return String(schema.example);
    if (Array.isArray(schema.examples) && schema.examples.length) return String(schema.examples[0]);
    if (Array.isArray(schema.enum) && schema.enum.length) return String(schema.enum[0]);
    if (schema.$ref) {
      const target = resolveRef(spec, schema.$ref);
      return target ? exampleFor(spec, target, name) : '';
    }
    const type = schema.type;
    if (type === 'string') {
      const format = String(schema.format || '');
      if (format === 'date-time') return '2026-01-01T00:00:00Z';
      if (format === 'date') return '2026-01-01';
      if (format === 'email') return 'user@example.com';
      if (format === 'uuid') return '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      if (format === 'uri' || format === 'url') return 'https://example.com';
      if (format === 'password') return 'password';
      if (format === 'byte') return 'U3dhZ2dlciByb2Nrcw==';
      return stringExample(name);
    }
    if (type === 'integer') return String(schema.minimum !== undefined ? schema.minimum : 1);
    if (type === 'number') return String(schema.minimum !== undefined ? schema.minimum : 1.5);
    if (type === 'boolean') return 'true';
    if (type === 'array') return '[]';
    if (type === 'object' || schema.properties) return '{…}';
    return '';
  }

  function buildExample(spec, schema, depth) {
    const level = depth || 0;
    if (!schema || typeof schema !== 'object' || level > 4) return null;
    if (schema.$ref) {
      const target = resolveRef(spec, schema.$ref);
      return target ? buildExample(spec, target, level + 1) : null;
    }
    if (schema.example !== undefined) return schema.example;
    if (Array.isArray(schema.examples) && schema.examples.length) return schema.examples[0];
    if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
    if (Array.isArray(schema.oneOf) && schema.oneOf.length) return buildExample(spec, schema.oneOf[0], level + 1);
    if (Array.isArray(schema.anyOf) && schema.anyOf.length) return buildExample(spec, schema.anyOf[0], level + 1);
    if (Array.isArray(schema.allOf) && schema.allOf.length) {
      const merged = {};
      schema.allOf.forEach((part) => {
        const value = buildExample(spec, part, level + 1);
        if (value && typeof value === 'object') Object.assign(merged, value);
      });
      return Object.keys(merged).length ? merged : null;
    }
    const type = schema.type;
    if (type === 'object' || schema.properties) {
      const obj = {};
      const required = Array.isArray(schema.required) ? schema.required : [];
      const props = schema.properties || {};
      const keys = Object.keys(props);
      keys.forEach((key) => {
        if (level < 2 || required.indexOf(key) !== -1) {
          obj[key] = buildExample(spec, props[key], level + 1);
        }
      });
      return obj;
    }
    if (type === 'array') {
      const item = buildExample(spec, schema.items || {}, level + 1);
      return item === null ? [] : [item];
    }
    if (type === 'string') {
      const format = String(schema.format || '');
      if (format === 'date-time') return '2026-01-01T00:00:00Z';
      if (format === 'date') return '2026-01-01';
      if (format === 'email') return 'user@example.com';
      if (format === 'uuid') return '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      if (format === 'uri' || format === 'url') return 'https://example.com';
      return stringExample('');
    }
    if (type === 'integer') return schema.minimum !== undefined ? schema.minimum : 1;
    if (type === 'number') return schema.minimum !== undefined ? schema.minimum : 1.5;
    if (type === 'boolean') return true;
    return null;
  }

  function schemaRows(spec, schema) {
    const rows = [];
    walkSchema(spec, schema, '', 0, rows, []);
    return rows;
  }

  function walkSchema(spec, schema, prefix, depth, rows, chain) {
    if (!schema || typeof schema !== 'object' || depth > 3) return;
    const resolved = resolveNode(spec, schema);
    if (!resolved) return;

    const ref = schema.$ref;
    if (ref) {
      if (chain.indexOf(ref) !== -1) return;
      chain = chain.concat([ref]);
    }

    // An array on its own: show the shape of the items it holds.
    if (resolved.type === 'array' && resolved.items) {
      const items = resolveNode(spec, resolved.items);
      if (items && items.properties) {
        walkSchema(spec, resolved.items, prefix ? prefix + '[]' : '[]', depth, rows, chain);
      }
      return;
    }

    if (!resolved.properties) return;
    const required = Array.isArray(resolved.required) ? resolved.required : [];

    Object.keys(resolved.properties).forEach((name) => {
      const prop = resolved.properties[name];
      const path = prefix ? prefix + '.' + name : name;
      const child = resolveNode(spec, prop);
      rows.push({
        path,
        depth,
        name,
        type: inferType(spec, prop),
        required: required.indexOf(name) !== -1,
        description: (prop && prop.description) || '',
        default: prop && prop.default !== undefined ? prop.default : undefined,
        enum: prop && Array.isArray(prop.enum) ? prop.enum : null,
        example: exampleFor(spec, prop, name),
        ref: refName(prop) || ''
      });

      if (!child) return;
      if (child.properties) {
        walkSchema(spec, prop, path, depth + 1, rows, chain);
      } else if (child.type === 'array' && child.items) {
        const items = resolveNode(spec, child.items);
        if (items && items.properties) {
          walkSchema(spec, child.items, path + '[]', depth + 1, rows, chain);
        }
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Normalising OpenAPI 3 and Swagger 2 into one shape
   * ------------------------------------------------------------------ */

  function pickContentType(content) {
    if (!content) return '';
    const preferred = ['application/json', 'application/problem+json', 'text/plain', 'application/xml'];
    for (const type of preferred) {
      if (content[type]) return type;
    }
    const keys = Object.keys(content);
    return keys.length ? keys[0] : '';
  }

  function describeScheme(name, scheme, scopes) {
    const type = String((scheme && scheme.type) || '').toLowerCase();
    const description = (scheme && scheme.description) || '';
    if (type === 'http') {
      const httpScheme = String((scheme && scheme.scheme) || '').toLowerCase();
      if (httpScheme === 'bearer') {
        return { name, kind: 'HTTP bearer', header: 'Authorization', placeholder: 'Bearer <token>', description, scopes };
      }
      if (httpScheme === 'basic') {
        return { name, kind: 'HTTP basic', header: 'Authorization', placeholder: 'Basic <base64(user:password)>', description, scopes };
      }
      return { name, kind: 'HTTP ' + (httpScheme || 'auth'), header: 'Authorization', placeholder: '<credentials>', description, scopes };
    }
    if (type === 'apikey') {
      const where = String((scheme && scheme.in) || 'header').toLowerCase();
      const headerName = (scheme && scheme.name) || 'X-API-Key';
      if (where === 'header') {
        return { name, kind: 'API key (header)', header: headerName, placeholder: 'your-api-key', description, scopes };
      }
      if (where === 'query') {
        return { name, kind: 'API key (query)', header: null, placeholder: 'your-api-key', description, scopes };
      }
      return { name, kind: 'API key (cookie)', header: null, placeholder: 'your-api-key', description, scopes };
    }
    if (type === 'oauth2' || type === 'openidconnect') {
      return { name, kind: 'OAuth 2.0', header: 'Authorization', placeholder: 'Bearer <access_token>', description, scopes };
    }
    if (type === 'basic') {
      return { name, kind: 'HTTP basic', header: 'Authorization', placeholder: 'Basic <base64(user:password)>', description, scopes };
    }
    return { name, kind: (scheme && scheme.type) || 'Unknown', header: null, placeholder: '', description, scopes };
  }

  function normalizeSecurity(spec, securityArray, schemes) {
    const list = Array.isArray(securityArray) ? securityArray : [];
    const out = [];
    list.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      Object.keys(entry).forEach((name) => {
        const scheme = schemes ? schemes[name] : null;
        const scopes = Array.isArray(entry[name]) ? entry[name] : [];
        if (!scheme) {
          out.push({ name, kind: 'Undeclared scheme', header: null, placeholder: '', description: '', scopes });
          return;
        }
        out.push(describeScheme(name, scheme, scopes));
      });
    });
    return out;
  }

  function normalizeParam(spec, raw, isV3) {
    const p = resolveNode(spec, raw) || {};
    const schema = isV3
      ? p.schema || {}
      : p.type
        ? { type: p.type, format: p.format, enum: p.enum, default: p.default, items: p.items }
        : {};
    const location = p.in || 'query';
    let example;
    if (p.example !== undefined) example = p.example;
    else if (schema.example !== undefined) example = schema.example;
    else if (Array.isArray(schema.enum) && schema.enum.length) example = schema.enum[0];
    else if (schema.type === 'string') example = stringExample(p.name);
    else if (schema.type === 'integer') example = 1;
    else if (schema.type === 'number') example = 1.5;
    else if (schema.type === 'boolean') example = true;

    return {
      name: p.name,
      in: location,
      required: Boolean(p.required),
      description: p.description || '',
      type: inferType(spec, schema),
      format: schema.format || '',
      default: p.default !== undefined ? p.default : schema.default,
      enum: Array.isArray(schema.enum) ? schema.enum : null,
      example: example === undefined ? '' : example
    };
  }

  function buildModel(spec) {
    const isV2 = spec.swagger !== undefined;
    const isV3 = spec.openapi !== undefined;
    if (!isV2 && !isV3) {
      throw new Error('This is not an OpenAPI or Swagger document — it has neither an "openapi" nor a "swagger" key.');
    }
    if (spec.paths && typeof spec.paths !== 'object') {
      throw new Error('The "paths" section is not an object, so the endpoints cannot be read.');
    }

    const info = spec.info || {};
    const schemes = isV3 ? (spec.components && spec.components.securitySchemes) || {} : spec.securityDefinitions || {};

    let baseUrl = '';
    let specLabel = '';
    if (isV3) {
      specLabel = 'OpenAPI ' + String(spec.openapi);
      if (Array.isArray(spec.servers) && spec.servers.length) baseUrl = String(spec.servers[0].url || '');
    } else {
      specLabel = 'Swagger ' + String(spec.swagger);
      const scheme = (Array.isArray(spec.schemes) && spec.schemes[0]) || 'https';
      baseUrl = spec.host ? scheme + '://' + spec.host + (spec.basePath || '') : spec.basePath || '';
    }

    const endpoints = [];
    const paths = spec.paths || {};
    let index = 0;

    Object.keys(paths).forEach((path) => {
      const pathItem = paths[path];
      if (!pathItem || typeof pathItem !== 'object') return;
      const shared = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];

      ALL_METHODS.forEach((method) => {
        const operation = pathItem[method];
        if (!operation || typeof operation !== 'object') return;

        const params = [];
        const allParams = shared.concat(Array.isArray(operation.parameters) ? operation.parameters : []);
        allParams.forEach((rawParam) => {
          const resolved = resolveNode(spec, rawParam);
          if (!resolved || !resolved.name) return;
          if (isV2 && resolved.in === 'body') return;
          if (isV2 && resolved.in === 'formData') return;
          params.push(normalizeParam(spec, rawParam, isV3));
        });

        let requestBody = null;
        if (isV3 && operation.requestBody) {
          const body = resolveNode(spec, operation.requestBody);
          if (body) {
            const content = body.content || {};
            const contentType = pickContentType(content);
            const media = content[contentType] || {};
            let example = media.example;
            if (example === undefined && media.schema) example = buildExample(spec, media.schema, 0);
            requestBody = {
              required: Boolean(body.required),
              description: body.description || '',
              contentType: contentType || 'application/json',
              schema: media.schema || null,
              example
            };
          }
        } else if (isV2) {
          const bodyParam = allParams
            .map((rawParam) => resolveNode(spec, rawParam))
            .find((p) => p && p.in === 'body' && p.schema);
          if (bodyParam) {
            let example = bodyParam.schema.example;
            if (example === undefined) example = buildExample(spec, bodyParam.schema, 0);
            requestBody = {
              required: Boolean(bodyParam.required),
              description: bodyParam.description || '',
              contentType: 'application/json',
              schema: bodyParam.schema,
              example
            };
          }
        }

        const responses = [];
        const responseObject = operation.responses || {};
        Object.keys(responseObject).forEach((code) => {
          const response = resolveNode(spec, responseObject[code]) || {};
          let contentType = '';
          let schema = null;
          if (isV3 && response.content) {
            contentType = pickContentType(response.content);
            schema = (response.content[contentType] || {}).schema || null;
          } else if (response.schema) {
            schema = response.schema;
            contentType = 'application/json';
          }
          responses.push({
            code,
            description: response.description || '',
            contentType,
            schema
          });
        });

        const security = normalizeSecurity(
          spec,
          operation.security !== undefined ? operation.security : spec.security,
          schemes
        );

        index += 1;
        endpoints.push({
          domId: 'ep-' + index,
          method: method.toUpperCase(),
          path,
          tag: (operation.tags && operation.tags[0]) || 'Default',
          summary: operation.summary || '',
          description: operation.description || '',
          operationId: operation.operationId || '',
          deprecated: Boolean(operation.deprecated),
          parameters: params,
          requestBody,
          responses,
          security,
          baseUrl
        });
      });
    });

    const tags = [];
    const seenTags = {};
    endpoints.forEach((endpoint) => {
      if (!seenTags[endpoint.tag]) {
        seenTags[endpoint.tag] = true;
        tags.push(endpoint.tag);
      }
    });

    return {
      title: info.title || 'Untitled API',
      version: info.version || '',
      description: info.description || '',
      specLabel,
      baseUrl,
      endpoints,
      tags
    };
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function methodClass(method) {
    const m = String(method).toLowerCase();
    return ['get', 'post', 'put', 'patch', 'delete'].indexOf(m) !== -1 ? m : 'other';
  }

  function rowHtml(row) {
    const indent = 'indent-' + Math.min(row.depth, 3);
    let description = esc(row.description);
    if (row.default !== undefined) description += '<div class="enum">default: ' + esc(row.default) + '</div>';
    if (row.enum) description += '<div class="enum">' + esc(row.enum.join(' | ')) + '</div>';
    return (
      '<tr>' +
      '<td class="' + indent + '"><code>' + esc(row.path) + '</code></td>' +
      '<td>' + esc(row.type) + (row.ref ? ' <span class="enum">' + esc(row.ref) + '</span>' : '') + '</td>' +
      '<td>' + (row.required ? '<span class="req">required</span>' : '<span class="opt">optional</span>') + '</td>' +
      '<td><code>' + esc(row.example) + '</code></td>' +
      '<td>' + description + '</td>' +
      '</tr>'
    );
  }

  function schemaTable(spec, schema) {
    const rows = schemaRows(spec, schema);
    if (!rows.length) return '';
    let html =
      '<div class="table-wrap"><table><thead><tr>' +
      '<th>Field</th><th>Type</th><th>Required</th><th>Example</th><th>Description</th>' +
      '</tr></thead><tbody>';
    rows.forEach((row) => {
      html += rowHtml(row);
    });
    html += '</tbody></table></div>';
    return html;
  }

  function shellQuote(text) {
    return String(text).split("'").join("'\\''");
  }

  function buildCurl(endpoint) {
    const base = String(endpoint.baseUrl || 'https://api.example.com').replace(/\/+$/, '');
    let url = base + endpoint.path;

    endpoint.parameters
      .filter((p) => p.in === 'path')
      .forEach((p) => {
        url = url.split('{' + p.name + '}').join(encodeURIComponent(String(p.example)));
      });

    const query = endpoint.parameters
      .filter((p) => p.in === 'query' && p.required)
      .map((p) => encodeURIComponent(p.name) + '=' + encodeURIComponent(String(p.example)));
    if (query.length) url += (url.indexOf('?') === -1 ? '?' : '&') + query.join('&');

    const lines = ["curl -X " + endpoint.method + " '" + url + "'"];

    endpoint.parameters
      .filter((p) => p.in === 'header' && p.required)
      .forEach((p) => lines.push("  -H '" + p.name + ': ' + p.example + "'"));

    endpoint.security.forEach((scheme) => {
      if (scheme.header) lines.push("  -H '" + scheme.header + ': ' + scheme.placeholder + "'");
    });

    if (endpoint.requestBody && ['POST', 'PUT', 'PATCH'].indexOf(endpoint.method) !== -1) {
      lines.push("  -H 'Content-Type: " + endpoint.requestBody.contentType + "'");
      const body = endpoint.requestBody.example;
      if (body !== undefined && body !== null) {
        const text = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
        lines.push("  -d '" + shellQuote(text) + "'");
      }
    }

    return lines.join(' \\\n');
  }

  function panelHtml(endpoint) {
    let html = '<article class="panel" id="' + endpoint.domId + '">';

    html +=
      '<div class="p-head">' +
      '<span class="m ' + methodClass(endpoint.method) + '">' + esc(endpoint.method) + '</span>' +
      '<code class="p-path">' + esc(endpoint.path) + '</code>' +
      '<span class="p-tag">' + esc(endpoint.tag) + '</span>' +
      (endpoint.deprecated ? '<span class="p-tag">deprecated</span>' : '') +
      '</div>';

    if (endpoint.summary) html += '<p class="p-summary">' + esc(endpoint.summary) + '</p>';
    if (endpoint.description) html += '<p class="p-desc">' + esc(endpoint.description) + '</p>';

    html += '<section class="blk"><h3>Authentication</h3>';
    if (endpoint.security.length) {
      html += '<div class="auth-list">';
      endpoint.security.forEach((scheme) => {
        html +=
          '<div class="auth"><span class="kind">' + esc(scheme.kind) + '</span>' +
          '<strong>' + esc(scheme.name) + '</strong>' +
          (scheme.description ? '<span class="desc">' + esc(scheme.description) + '</span>' : '') +
          (scheme.scopes && scheme.scopes.length ? '<span class="desc">scopes: ' + esc(scheme.scopes.join(', ')) + '</span>' : '') +
          '</div>';
      });
      html += '</div>';
    } else {
      html += '<p class="mut">No security is declared on this operation — it is open, or it inherits another scheme.</p>';
    }
    html += '</section>';

    if (endpoint.parameters.length) {
      html +=
        '<section class="blk"><h3>Parameters</h3><div class="table-wrap"><table>' +
        '<thead><tr><th>Name</th><th>In</th><th>Type</th><th>Required</th><th>Example</th><th>Description</th></tr></thead><tbody>';
      endpoint.parameters.forEach((p) => {
        let description = esc(p.description);
        if (p.default !== undefined) description += '<div class="enum">default: ' + esc(p.default) + '</div>';
        if (p.enum) description += '<div class="enum">' + esc(p.enum.join(' | ')) + '</div>';
        html +=
          '<tr><td><code>' + esc(p.name) + '</code></td>' +
          '<td>' + esc(p.in) + '</td>' +
          '<td>' + esc(p.type) + (p.format ? ' <span class="enum">' + esc(p.format) + '</span>' : '') + '</td>' +
          '<td>' + (p.required ? '<span class="req">required</span>' : '<span class="opt">optional</span>') + '</td>' +
          '<td><code>' + esc(p.example) + '</code></td>' +
          '<td>' + description + '</td></tr>';
      });
      html += '</tbody></table></div></section>';
    }

    if (endpoint.requestBody) {
      html +=
        '<section class="blk"><h3>Request body — ' + esc(endpoint.requestBody.contentType) +
        (endpoint.requestBody.required ? ' (required)' : ' (optional)') + '</h3>';
      if (endpoint.requestBody.description) html += '<p class="mut">' + esc(endpoint.requestBody.description) + '</p>';
      const bodyTable = schemaTable(state.spec, endpoint.requestBody.schema);
      if (bodyTable) {
        html += bodyTable;
      } else if (endpoint.requestBody.example !== undefined && endpoint.requestBody.example !== null) {
        const text = typeof endpoint.requestBody.example === 'string'
          ? endpoint.requestBody.example
          : JSON.stringify(endpoint.requestBody.example, null, 2);
        html += '<pre class="curl"><code>' + esc(text) + '</code></pre>';
      } else {
        html += '<p class="mut">The body is free-form — the spec does not describe its shape.</p>';
      }
      html += '</section>';
    }

    html += '<section class="blk"><h3>Responses</h3>';
    if (!endpoint.responses.length) {
      html += '<p class="mut">The spec lists no responses for this operation.</p>';
    }
    endpoint.responses.forEach((response) => {
      const code = String(response.code);
      let tone = '';
      if (code.charAt(0) === '2') tone = 'c2';
      else if (code.charAt(0) === '3') tone = 'c3';
      else if (code.charAt(0) === '4') tone = 'c4';
      else if (code.charAt(0) === '5') tone = 'c5';
      html +=
        '<div class="resp"><div class="resp-head">' +
        '<span class="code ' + tone + '">' + esc(code) + '</span>' +
        '<span class="d">' + esc(response.description) + '</span>' +
        '</div>';
      const table = schemaTable(state.spec, response.schema);
      if (table) {
        html += '<div class="resp-body">' + table + '</div>';
      } else if (response.contentType) {
        html += '<div class="resp-body"><p class="mut">Returns ' + esc(response.contentType) + ' with no body schema.</p></div>';
      }
      html += '</div>';
    });
    html += '</section>';

    const curl = buildCurl(endpoint);
    state.curls[endpoint.domId] = curl;
    html +=
      '<div class="curl-wrap"><pre class="curl"><code>' + esc(curl) + '</code></pre>' +
      '<button type="button" class="copy" data-copy="' + endpoint.domId + '">Copy curl</button></div>';

    html += '</article>';
    return html;
  }

  function renderSidebar() {
    const byTag = {};
    const order = [];
    state.filtered.forEach((endpoint) => {
      if (!byTag[endpoint.tag]) {
        byTag[endpoint.tag] = [];
        order.push(endpoint.tag);
      }
      byTag[endpoint.tag].push(endpoint);
    });

    let html = '';
    order.forEach((tag) => {
      html += '<p class="nav-group">' + esc(tag) + '</p>';
      byTag[tag].forEach((endpoint) => {
        const detail = endpoint.summary || endpoint.description || endpoint.operationId || '';
        html +=
          '<button type="button" class="ep" data-target="' + endpoint.domId + '">' +
          '<span class="row"><span class="m ' + methodClass(endpoint.method) + '">' + esc(endpoint.method) + '</span>' +
          '<span class="p">' + esc(endpoint.path) + '</span></span>' +
          '<span class="s">' + esc(detail) + '</span>' +
          '</button>';
      });
    });

    if (!state.filtered.length) {
      html = '<p class="empty">No endpoint matches that search.</p>';
    }

    $('endpoint-list').innerHTML = html;
    $('count').textContent =
      state.filtered.length === state.endpoints.length
        ? state.endpoints.length + ' endpoints'
        : state.filtered.length + ' of ' + state.endpoints.length + ' endpoints';
  }

  function renderFacts(model) {
    const facts = [
      ['Spec', model.specLabel],
      ['Version', model.version || '—'],
      ['Base URL', model.baseUrl || '—'],
      ['Endpoints', String(model.endpoints.length)],
      ['Groups', String(model.tags.length)]
    ];
    let html = '';
    facts.forEach((pair) => {
      html += '<span class="fact">' + esc(pair[0]) + ' <b>' + esc(pair[1]) + '</b></span>';
    });
    $('facts').innerHTML = html;
  }

  function render() {
    renderSidebar();
    let html = '';
    state.filtered.forEach((endpoint) => {
      html += panelHtml(endpoint);
    });
    if (!state.filtered.length) {
      html =
        '<article class="panel"><h2 style="margin:0 0 6px;font-size:18px">Nothing to show</h2>' +
        '<p class="mut">No endpoint matches the current search and method filter. Clear the search box or tap ALL to see every endpoint again.</p></article>';
    }
    $('panels').innerHTML = html;
  }

  function applyFilters() {
    const query = state.search.trim().toLowerCase();
    state.filtered = state.endpoints.filter((endpoint) => {
      if (state.methods.size && !state.methods.has(endpoint.method)) return false;
      if (!query) return true;
      const haystack =
        endpoint.method + ' ' + endpoint.path + ' ' + endpoint.tag + ' ' + endpoint.summary + ' ' + endpoint.description;
      return haystack.toLowerCase().indexOf(query) !== -1;
    });
    render();
  }

  /* ------------------------------------------------------------------ *
   * Loading a spec
   * ------------------------------------------------------------------ */

  function showError(message) {
    const box = $('error');
    box.hidden = false;
    box.innerHTML = '<strong>That spec could not be read</strong>' + esc(message);
  }

  function clearError() {
    const box = $('error');
    box.hidden = true;
    box.innerHTML = '';
  }

  function loadSpecText(text) {
    let parsed;
    try {
      parsed = parseSpecText(text);
    } catch (err) {
      showError(err.message);
      return false;
    }

    let model;
    try {
      model = buildModel(parsed);
    } catch (err) {
      showError(err.message);
      return false;
    }

    clearError();
    state.spec = parsed;
    state.endpoints = model.endpoints;
    state.curls = {};
    state.filtered = [];

    $('api-title').textContent = model.title + (model.version ? ' v' + model.version : '');
    $('api-desc').textContent = model.description;
    $('subtitle').textContent = model.title + ' · ' + model.specLabel + ' · ' + model.endpoints.length + ' endpoints';
    renderFacts(model);
    applyFilters();
    return true;
  }

  function setSpecText(text) {
    $('spec-text').value = text;
    store.set(KEY_SPEC, text);
    return loadSpecText(text);
  }

  function readFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSpecText(String(reader.result || ''));
    };
    reader.onerror = () => {
      showError('The file could not be read from disk.');
    };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  $('search').addEventListener('input', (event) => {
    state.search = event.target.value || '';
    applyFilters();
  });

  $('chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    const method = chip.dataset.method;
    if (method === 'ALL') {
      state.methods.clear();
    } else if (state.methods.has(method)) {
      state.methods.delete(method);
    } else {
      state.methods.add(method);
    }
    Array.prototype.forEach.call($('chips').children, (button) => {
      button.classList.toggle('active', button.dataset.method !== 'ALL' && state.methods.has(button.dataset.method));
    });
    store.set(KEY_METHODS, JSON.stringify(Array.from(state.methods)));
    applyFilters();
  });

  $('endpoint-list').addEventListener('click', (event) => {
    const button = event.target.closest('.ep');
    if (!button) return;
    const target = document.getElementById(button.dataset.target);
    if (!target) return;
    Array.prototype.forEach.call(document.querySelectorAll('.ep'), (other) => {
      other.classList.toggle('active', other === button);
    });
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const text = state.curls[button.dataset.copy] || '';
    if (!text) return;
    const copied = await copyText(text);
    const original = button.textContent;
    button.textContent = copied ? 'Copied' : 'Copy failed';
    button.classList.toggle('done', copied);
    setTimeout(() => {
      button.textContent = original;
      button.classList.remove('done');
    }, 1500);
  });

  $('btn-sample-v3').addEventListener('click', () => {
    if (!SAMPLES.openapi3) return;
    setSpecText(JSON.stringify(SAMPLES.openapi3, null, 2));
  });

  $('btn-sample-v2').addEventListener('click', () => {
    if (!SAMPLES.swagger2) return;
    setSpecText(JSON.stringify(SAMPLES.swagger2, null, 2));
  });

  $('btn-open').addEventListener('click', () => {
    $('file-input').click();
  });

  $('file-input').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    readFile(file);
    event.target.value = '';
  });

  $('btn-paste').addEventListener('click', () => {
    const panel = $('source');
    const opening = panel.hidden;
    panel.hidden = !opening;
    $('btn-paste').setAttribute('aria-expanded', String(opening));
    if (opening) $('spec-text').focus();
  });

  $('btn-render').addEventListener('click', () => {
    setSpecText($('spec-text').value);
  });

  $('btn-clear').addEventListener('click', () => {
    $('spec-text').value = '';
    $('spec-text').focus();
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    $('drop').hidden = false;
  });
  window.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  window.addEventListener('dragleave', (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) $('drop').hidden = true;
  });
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    $('drop').hidden = true;
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) readFile(file);
  });

  /* ------------------------------------------------------------------ *
   * Start
   * ------------------------------------------------------------------ */

  const savedMethods = store.get(KEY_METHODS);
  if (savedMethods) {
    try {
      const parsed = JSON.parse(savedMethods);
      if (Array.isArray(parsed)) {
        parsed.forEach((method) => {
          if (METHODS.indexOf(method) !== -1) state.methods.add(method);
        });
      }
    } catch (err) {
      /* ignore a broken filter */
    }
  }
  Array.prototype.forEach.call($('chips').children, (button) => {
    button.classList.toggle('active', button.dataset.method !== 'ALL' && state.methods.has(button.dataset.method));
  });

  const savedSpec = store.get(KEY_SPEC);
  if (savedSpec && savedSpec.trim()) {
    $('spec-text').value = savedSpec;
    loadSpecText(savedSpec);
  } else if (SAMPLES.openapi3) {
    setSpecText(JSON.stringify(SAMPLES.openapi3, null, 2));
  } else {
    showError('No sample spec is available in this copy of the page.');
  }
})();
