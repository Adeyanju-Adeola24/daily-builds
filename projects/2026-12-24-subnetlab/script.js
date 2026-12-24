(function () {
  'use strict';

  var STORAGE_KEY = 'subnetlab:v1';
  var COUNT_VALUES = [2, 4, 8, 16, 32, 64, 128, 256];
  var MAX_ROWS = 256;
  var NUMBER_FORMAT = new Intl.NumberFormat('en-US');

  /* ---------- pure IPv4 maths ---------- */

  function ipToInt(a, b, c, d) {
    return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  }

  function ipToString(n) {
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  }

  function intToBinary(n) {
    return (n >>> 0).toString(2).padStart(32, '0');
  }

  function binaryDotted(n) {
    var bits = intToBinary(n);
    return [bits.slice(0, 8), bits.slice(8, 16), bits.slice(16, 24), bits.slice(24, 32)].join('.');
  }

  function maskFromPrefix(prefix) {
    return prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0;
  }

  function countBits(mask) {
    var count = 0;
    var m = mask >>> 0;
    for (var i = 0; i < 32; i++) {
      if (m & 1) count++;
      m = m >>> 1;
    }
    return count;
  }

  function formatNumber(n) {
    return NUMBER_FORMAT.format(n);
  }

  function parseDotted(text, kind) {
    var parts = String(text).split('.');
    var label = kind === 'mask' ? 'Mask' : 'IPv4 address';
    if (parts.length !== 4) {
      return {
        ok: false,
        error: label + ' needs 4 octets separated by dots — found ' + parts.length + '.'
      };
    }
    var octets = [];
    for (var i = 0; i < 4; i++) {
      var part = parts[i];
      var name = kind === 'mask' ? 'Mask octet ' : 'Octet ';
      if (part === '') {
        return { ok: false, error: name + (i + 1) + ' is empty — each octet must be 0–255.' };
      }
      if (!/^\d{1,3}$/.test(part)) {
        var shown = part.length > 12 ? part.slice(0, 12) + '…' : part;
        return {
          ok: false,
          error: name + (i + 1) + ' ("' + shown + '") is not a number — use 0–255.'
        };
      }
      var value = parseInt(part, 10);
      if (value > 255) {
        return { ok: false, error: name + (i + 1) + ' is ' + value + ' — must be 0–255.' };
      }
      octets.push(value);
    }
    return { ok: true, octets: octets };
  }

  function isContiguousMask(mask) {
    var inv = (~mask) >>> 0;
    return ((inv + 1) & inv) === 0;
  }

  function parseCidr(raw) {
    var input = String(raw == null ? '' : raw).trim();
    if (input === '') {
      return { ok: false, error: 'Enter an IPv4 network in CIDR notation, like 192.168.1.0/24.' };
    }
    if (/\s/.test(input)) {
      return { ok: false, error: 'Remove the spaces — write the address and prefix together, like 192.168.1.0/24.' };
    }

    var slashes = input.split('/');
    if (slashes.length === 1) {
      return { ok: false, error: 'Add a prefix length after a slash, like 192.168.1.0/24.' };
    }
    if (slashes.length > 2) {
      return { ok: false, error: 'Use a single slash — address/prefix, like 192.168.1.0/24.' };
    }

    var addressPart = slashes[0];
    var prefixPart = slashes[1];
    if (addressPart === '') {
      return { ok: false, error: 'IPv4 address is missing before the slash — try 192.168.1.0/24.' };
    }

    var address = parseDotted(addressPart, 'address');
    if (!address.ok) return address;

    if (prefixPart === '') {
      return { ok: false, error: 'Prefix length is missing after the slash — use 0–32.' };
    }

    var prefix;
    var mask;
    if (prefixPart.indexOf('.') !== -1) {
      var maskParsed = parseDotted(prefixPart, 'mask');
      if (!maskParsed.ok) return maskParsed;
      mask = ipToInt(
        maskParsed.octets[0],
        maskParsed.octets[1],
        maskParsed.octets[2],
        maskParsed.octets[3]
      );
      if (!isContiguousMask(mask)) {
        return {
          ok: false,
          error: 'Subnet mask ' + prefixPart + ' is not contiguous — use a mask like 255.255.255.0 or a /prefix.'
        };
      }
      prefix = countBits(mask);
    } else {
      if (!/^-?\d+$/.test(prefixPart)) {
        var pShown = prefixPart.length > 12 ? prefixPart.slice(0, 12) + '…' : prefixPart;
        return { ok: false, error: 'Prefix "/' + pShown + '" is not a number — use 0–32.' };
      }
      prefix = parseInt(prefixPart, 10);
      if (prefix < 0 || prefix > 32) {
        return { ok: false, error: 'Prefix /' + prefix + ' is out of range — use 0–32.' };
      }
      mask = maskFromPrefix(prefix);
    }

    var ipInt = ipToInt(address.octets[0], address.octets[1], address.octets[2], address.octets[3]);
    var wildcard = (~mask) >>> 0;
    var network = (ipInt & mask) >>> 0;
    var broadcast = (network | wildcard) >>> 0;
    var total = Math.pow(2, 32 - prefix);
    var usable;
    var firstHost;
    var lastHost;
    if (prefix === 32) {
      usable = 1;
      firstHost = network;
      lastHost = network;
    } else if (prefix === 31) {
      usable = 2;
      firstHost = network;
      lastHost = broadcast;
    } else {
      usable = total - 2;
      firstHost = (network + 1) >>> 0;
      lastHost = (broadcast - 1) >>> 0;
    }

    return {
      ok: true,
      ipInt: ipInt,
      prefix: prefix,
      mask: mask,
      wildcard: wildcard,
      network: network,
      broadcast: broadcast,
      total: total,
      usable: usable,
      firstHost: firstHost,
      lastHost: lastHost,
      cidr: ipToString(network) + '/' + prefix
    };
  }

  function describeScope(ipInt) {
    var a = (ipInt >>> 24) & 255;
    var b = (ipInt >>> 16) & 255;
    var c = (ipInt >>> 8) & 255;
    var cls = a < 128 ? 'A' : a < 192 ? 'B' : a < 224 ? 'C' : a < 240 ? 'D' : 'E';
    var label = 'Class ' + cls;
    if (a >= 224 && a <= 239) label += ' · Multicast (224.0.0.0/4)';
    else if (a >= 240) label += ' · Reserved (240.0.0.0/4)';
    else if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
      label += ' · Private (RFC 1918)';
    } else if (a === 127) label += ' · Loopback (127.0.0.0/8)';
    else if (a === 169 && b === 254) label += ' · Link-local (169.254.0.0/16)';
    else if (a === 100 && b >= 64 && b <= 127) label += ' · Shared (100.64.0.0/10)';
    else if (a === 0) label += ' · This network (0.0.0.0/8)';
    else if (a === 192 && b === 0 && c === 2) label += ' · Documentation (TEST-NET-1)';
    else if (a === 198 && b === 51 && c === 100) label += ' · Documentation (TEST-NET-2)';
    else if (a === 203 && b === 0 && c === 113) label += ' · Documentation (TEST-NET-3)';
    else if (a === 198 && (b === 18 || b === 19)) label += ' · Benchmarking (198.18.0.0/15)';
    else label += ' · Public';
    return label;
  }

  function hostNote(parsed, inputText) {
    var ipText = ipToString(parsed.ipInt);
    if (parsed.prefix === 32) return 'A /32 is a single host route — one address, no broadcast.';
    if (parsed.prefix === 31) {
      return parsed.ipInt === parsed.network
        ? 'A /31 uses both addresses as hosts (RFC 3021 point-to-point link).'
        : ipText + ' is one of the two usable addresses on this /31 link (RFC 3021).';
    }
    if (parsed.ipInt === parsed.network) return ipText + ' is the network address.';
    if (parsed.ipInt === parsed.broadcast) return ipText + ' is the broadcast address — not usable as a host.';
    return ipText + ' is host ' + formatNumber(parsed.ipInt - parsed.network) +
      ' of ' + formatNumber(parsed.usable) + ' in this network.';
  }

  /* ---------- splitting ---------- */

  function makeSubnet(network, prefix) {
    var mask = maskFromPrefix(prefix);
    var broadcast = (network | ((~mask) >>> 0)) >>> 0;
    var total = Math.pow(2, 32 - prefix);
    var usable;
    var firstHost;
    var lastHost;
    if (prefix === 32) {
      usable = 1;
      firstHost = network;
      lastHost = network;
    } else if (prefix === 31) {
      usable = 2;
      firstHost = network;
      lastHost = broadcast;
    } else {
      usable = total - 2;
      firstHost = (network + 1) >>> 0;
      lastHost = (broadcast - 1) >>> 0;
    }
    return {
      network: network,
      broadcast: broadcast,
      prefix: prefix,
      total: total,
      usable: usable,
      firstHost: firstHost,
      lastHost: lastHost,
      cidr: ipToString(network) + '/' + prefix
    };
  }

  function buildSubnets(parsed, newPrefix) {
    var blockSize = Math.pow(2, 32 - newPrefix);
    var totalSubnets = Math.pow(2, newPrefix - parsed.prefix);
    var count = Math.min(totalSubnets, MAX_ROWS);
    var subnets = [];
    for (var i = 0; i < count; i++) {
      subnets.push(makeSubnet((parsed.network + i * blockSize) >>> 0, newPrefix));
    }
    return { subnets: subnets, totalSubnets: totalSubnets, truncated: totalSubnets > MAX_ROWS };
  }

  function splitByCount(parsed, countValue) {
    var count = Number(countValue);
    if (!Number.isInteger(count) || count < 2 || (count & (count - 1)) !== 0) {
      return { ok: false, error: 'Subnet count must be a power of two, like 2, 4, 8 or 16.' };
    }
    var maxCount = Math.pow(2, 32 - parsed.prefix);
    if (maxCount === 1) {
      return { ok: false, error: 'A /32 is a single address — there is nothing smaller to split it into.' };
    }
    if (count > maxCount) {
      return {
        ok: false,
        error: 'A /' + parsed.prefix + ' can only be split into up to ' + formatNumber(maxCount) +
          ' equal subnets (/32) — choose a smaller count.'
      };
    }
    var newPrefix = parsed.prefix + Math.log2(count);
    var built = buildSubnets(parsed, newPrefix);
    return {
      ok: true,
      newPrefix: newPrefix,
      totalSubnets: built.totalSubnets,
      truncated: built.truncated,
      subnets: built.subnets
    };
  }

  function splitByPrefix(parsed, rawPrefix) {
    if (parsed.prefix === 32) {
      return { ok: false, error: 'A /32 is a single address — there is nothing smaller to split it into.' };
    }
    var low = parsed.prefix + 1;
    var input = String(rawPrefix == null ? '' : rawPrefix).trim();
    if (input === '') {
      return { ok: false, error: 'Enter a new prefix length between /' + low + ' and /32.' };
    }
    if (!/^-?\d+$/.test(input)) {
      var shown = input.length > 12 ? input.slice(0, 12) + '…' : input;
      return { ok: false, error: 'New prefix "/' + shown + '" is not a number — use /' + low + ' to /32.' };
    }
    var newPrefix = parseInt(input, 10);
    if (newPrefix <= parsed.prefix) {
      return {
        ok: false,
        error: 'New prefix /' + newPrefix + ' must be longer than the current /' + parsed.prefix + '.'
      };
    }
    if (newPrefix > 32) {
      return { ok: false, error: 'New prefix /' + newPrefix + ' is out of range — use /' + low + ' to /32.' };
    }
    var built = buildSubnets(parsed, newPrefix);
    return {
      ok: true,
      newPrefix: newPrefix,
      totalSubnets: built.totalSubnets,
      truncated: built.truncated,
      subnets: built.subnets
    };
  }

  /* ---------- DOM ---------- */

  var cidrInput = document.getElementById('cidr-input');
  var errorBox = document.getElementById('error-box');
  var errorText = document.getElementById('cidr-error');
  var networkPanel = document.getElementById('network-panel');
  var binaryPanel = document.getElementById('binary-panel');
  var splitPanel = document.getElementById('split-panel');
  var presetsBox = document.getElementById('presets');

  var netCidr = document.getElementById('net-cidr');
  var netScope = document.getElementById('net-scope');
  var hostNoteEl = document.getElementById('host-note');
  var factNetwork = document.getElementById('fact-network');
  var factBroadcast = document.getElementById('fact-broadcast');
  var factMask = document.getElementById('fact-mask');
  var factWildcard = document.getElementById('fact-wildcard');
  var factRange = document.getElementById('fact-range');
  var factUsable = document.getElementById('fact-usable');
  var factHostsNote = document.getElementById('fact-hosts-note');
  var copyStatus = document.getElementById('copy-status');
  var copyCidrBtn = document.getElementById('copy-cidr');
  var copySummaryBtn = document.getElementById('copy-summary');

  var binIp = document.getElementById('bin-ip');
  var binMask = document.getElementById('bin-mask');
  var binNetwork = document.getElementById('bin-network');
  var binBroadcast = document.getElementById('bin-broadcast');
  var binCounts = document.getElementById('bin-counts');
  var binPrefixLabel = document.getElementById('bin-prefix-label');

  var modeCount = document.getElementById('split-mode-count');
  var modePrefix = document.getElementById('split-mode-prefix');
  var countWrap = document.getElementById('count-wrap');
  var prefixWrap = document.getElementById('prefix-wrap');
  var splitCount = document.getElementById('split-count');
  var newPrefixInput = document.getElementById('new-prefix');
  var splitError = document.getElementById('split-error');
  var splitErrorText = document.getElementById('split-error-text');
  var splitSummary = document.getElementById('split-summary');
  var splitNote = document.getElementById('split-note');
  var splitResults = document.getElementById('split-results');
  var splitTableWrap = document.getElementById('split-table-wrap');
  var splitEmpty = document.getElementById('split-empty');
  var copyAllBtn = document.getElementById('copy-all-subnets');
  var splitCopyStatus = document.getElementById('split-copy-status');

  var state = {
    parsed: null,
    mode: 'count',
    subnets: []
  };

  /* ---------- copy ---------- */

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    var ok = false;
    try {
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function showStatus(el, message, ok) {
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('bad', !ok);
  }

  function flashLabel(button, temp, revertAfter) {
    if (!button) return;
    var original = button.getAttribute('data-label') || button.textContent;
    button.setAttribute('data-label', original);
    button.textContent = temp;
    window.setTimeout(function () {
      button.textContent = original;
    }, revertAfter || 1200);
  }

  function copyWithFeedback(text, button, statusEl, successMessage) {
    return copyText(text).then(function (ok) {
      if (ok) {
        showStatus(statusEl, successMessage, true);
        flashLabel(button, 'Copied');
      } else {
        showStatus(statusEl, "Couldn't copy automatically — select the text and copy it manually.", false);
      }
      return ok;
    });
  }

  /* ---------- rendering ---------- */

  function renderBinaryRow(el, value, prefix, label) {
    el.textContent = '';
    el.setAttribute('aria-label', label + ' in binary: ' + binaryDotted(value));
    var bits = intToBinary(value);
    for (var o = 0; o < 4; o++) {
      var octet = document.createElement('span');
      octet.className = 'bin-octet';
      octet.setAttribute('aria-hidden', 'true');
      for (var b = 0; b < 8; b++) {
        var index = o * 8 + b;
        var bit = document.createElement('span');
        bit.className = 'bit ' + (index < prefix ? 'net' : 'host');
        bit.textContent = bits.charAt(index);
        octet.appendChild(bit);
      }
      el.appendChild(octet);
    }
  }

  function renderNetwork(parsed) {
    netCidr.textContent = parsed.cidr;
    netScope.textContent = describeScope(parsed.ipInt);
    hostNoteEl.textContent = hostNote(parsed, cidrInput.value);
    hostNoteEl.hidden = false;

    factNetwork.textContent = ipToString(parsed.network);
    factBroadcast.textContent = ipToString(parsed.broadcast);
    factMask.textContent = ipToString(parsed.mask);
    factWildcard.textContent = ipToString(parsed.wildcard);
    factRange.textContent = parsed.prefix === 32
      ? ipToString(parsed.firstHost)
      : ipToString(parsed.firstHost) + ' – ' + ipToString(parsed.lastHost);
    factUsable.textContent = formatNumber(parsed.usable);

    if (parsed.prefix === 32) {
      factHostsNote.textContent = 'single host address';
    } else if (parsed.prefix === 31) {
      factHostsNote.textContent = 'of 2 addresses (RFC 3021 link)';
    } else {
      factHostsNote.textContent = 'of ' + formatNumber(parsed.total) + ' addresses';
    }

    renderBinaryRow(binIp, parsed.ipInt, parsed.prefix, 'IP address ' + ipToString(parsed.ipInt));
    renderBinaryRow(binMask, parsed.mask, parsed.prefix, 'Subnet mask ' + ipToString(parsed.mask));
    renderBinaryRow(binNetwork, parsed.network, parsed.prefix, 'Network ' + ipToString(parsed.network));
    renderBinaryRow(binBroadcast, parsed.broadcast, parsed.prefix, 'Broadcast ' + ipToString(parsed.broadcast));
    binCounts.textContent = parsed.prefix + ' network bits · ' + (32 - parsed.prefix) + ' host bits';
    binPrefixLabel.textContent = String(parsed.prefix);
  }

  function buildSummary(parsed) {
    return [
      'subnetlab — ' + parsed.cidr,
      'Input IP: ' + ipToString(parsed.ipInt),
      'Network address: ' + ipToString(parsed.network),
      'Broadcast address: ' + ipToString(parsed.broadcast),
      'Subnet mask: ' + ipToString(parsed.mask) + ' (/' + parsed.prefix + ')',
      'Wildcard mask: ' + ipToString(parsed.wildcard),
      'Usable host range: ' + ipToString(parsed.firstHost) + ' – ' + ipToString(parsed.lastHost),
      'Usable hosts: ' + formatNumber(parsed.usable) + ' of ' + formatNumber(parsed.total) + ' addresses',
      'Scope: ' + describeScope(parsed.ipInt)
    ].join('\n');
  }

  function syncCountOptions(parsed) {
    var options = splitCount.options;
    for (var i = 0; i < options.length; i++) {
      var n = Number(options[i].value);
      var newPrefix = parsed.prefix + Math.log2(n);
      if (newPrefix <= 32) {
        options[i].disabled = false;
        options[i].textContent = n + ' subnets (/' + newPrefix + ')';
      } else {
        options[i].disabled = true;
        options[i].textContent = n + ' subnets — not available';
      }
    }
    if (splitCount.selectedOptions.length && splitCount.selectedOptions[0].disabled) {
      for (var j = COUNT_VALUES.length - 1; j >= 0; j--) {
        if (parsed.prefix + Math.log2(COUNT_VALUES[j]) <= 32) {
          splitCount.value = String(COUNT_VALUES[j]);
          break;
        }
      }
    }
  }

  function ensurePrefixDefault(parsed) {
    var raw = newPrefixInput.value.trim();
    var value = parseInt(raw, 10);
    if (!/^\d+$/.test(raw) || isNaN(value) || value <= parsed.prefix || value > 32) {
      newPrefixInput.value = String(Math.min(32, parsed.prefix + 2));
    }
  }

  function showSplitError(message) {
    splitErrorText.textContent = message;
    splitError.hidden = false;
  }

  function hideSplitError() {
    splitError.hidden = true;
    splitErrorText.textContent = '';
  }

  function clearSplitResults() {
    splitResults.textContent = '';
    splitTableWrap.hidden = true;
    splitEmpty.hidden = true;
    splitNote.textContent = '';
    splitNote.classList.remove('warn');
    copyAllBtn.disabled = true;
    splitSummary.textContent = '';
    state.subnets = [];
  }

  function renderSubnets(parsed, result) {
    var newPrefix = result.newPrefix;
    var subnets = result.subnets;
    var example = subnets[0];
    state.subnets = subnets;

    var text = 'Splits ' + parsed.cidr + ' into ' + formatNumber(result.totalSubnets) +
      (result.totalSubnets === 1 ? ' subnet' : ' subnets') +
      ' of /' + newPrefix + ' — ' + formatNumber(example.total) +
      (example.total === 1 ? ' address' : ' addresses') + ' each';
    if (newPrefix <= 30) {
      text += ', ' + formatNumber(example.usable) + ' usable hosts each';
    } else if (newPrefix === 31) {
      text += ', both addresses usable on each link';
    } else {
      text += ', one host each';
    }
    splitSummary.textContent = text + '.';

    if (result.truncated) {
      splitNote.textContent = 'Showing the first ' + formatNumber(MAX_ROWS) + ' of ' +
        formatNumber(result.totalSubnets) + ' subnets — copying is limited to these.';
      splitNote.classList.add('warn');
    } else {
      splitNote.textContent = formatNumber(result.totalSubnets) +
        (result.totalSubnets === 1 ? ' subnet listed.' : ' subnets listed.');
      splitNote.classList.remove('warn');
    }

    var fragment = document.createDocumentFragment();
    for (var i = 0; i < subnets.length; i++) {
      var subnet = subnets[i];
      var tr = document.createElement('tr');

      var tdIdx = document.createElement('td');
      tdIdx.className = 'idx';
      tdIdx.textContent = String(i + 1);
      tr.appendChild(tdIdx);

      var tdCidr = document.createElement('td');
      tdCidr.className = 'cidr-cell';
      tdCidr.textContent = subnet.cidr;
      tr.appendChild(tdCidr);

      var tdRange = document.createElement('td');
      tdRange.className = 'range-cell';
      tdRange.textContent = subnet.prefix === 32
        ? ipToString(subnet.network)
        : ipToString(subnet.firstHost) + ' – ' + ipToString(subnet.lastHost);
      tr.appendChild(tdRange);

      var tdBroadcast = document.createElement('td');
      tdBroadcast.textContent = subnet.prefix === 32 ? '—' : ipToString(subnet.broadcast);
      tr.appendChild(tdBroadcast);

      var tdUsable = document.createElement('td');
      tdUsable.className = 'usable-cell';
      tdUsable.textContent = formatNumber(subnet.usable);
      tr.appendChild(tdUsable);

      var tdAction = document.createElement('td');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'row-copy';
      button.setAttribute('data-cidr', subnet.cidr);
      button.setAttribute('aria-label', 'Copy ' + subnet.cidr);
      button.textContent = 'Copy';
      tdAction.appendChild(button);
      tr.appendChild(tdAction);

      fragment.appendChild(tr);
    }

    splitResults.textContent = '';
    splitResults.appendChild(fragment);
    splitTableWrap.hidden = false;
    splitEmpty.hidden = true;
    copyAllBtn.disabled = subnets.length === 0;
  }

  function handleSplit(parsed) {
    hideSplitError();
    var blocked = parsed.prefix >= 32;
    splitCount.disabled = blocked;
    newPrefixInput.disabled = blocked;

    if (blocked) {
      clearSplitResults();
      showSplitError('A /32 is a single address — there is nothing smaller to split it into.');
      return;
    }

    if (state.mode === 'count') {
      var result = splitByCount(parsed, splitCount.value);
      if (!result.ok) {
        clearSplitResults();
        showSplitError(result.error);
        return;
      }
      renderSubnets(parsed, result);
    } else {
      var prefixed = splitByPrefix(parsed, newPrefixInput.value);
      if (!prefixed.ok) {
        clearSplitResults();
        showSplitError(prefixed.error);
        return;
      }
      renderSubnets(parsed, prefixed);
    }
  }

  function markPreset(parsed) {
    var chips = presetsBox.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var chip = chips[i];
      var active = false;
      if (parsed) {
        var chipParsed = parseCidr(chip.getAttribute('data-cidr'));
        active = chipParsed.ok && chipParsed.ipInt === parsed.ipInt && chipParsed.prefix === parsed.prefix;
      }
      chip.classList.toggle('on', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function render() {
    var parsed = parseCidr(cidrInput.value);
    if (!parsed.ok) {
      state.parsed = null;
      errorText.textContent = parsed.error;
      errorBox.hidden = false;
      cidrInput.setAttribute('aria-invalid', 'true');
      networkPanel.hidden = true;
      binaryPanel.hidden = true;
      splitPanel.hidden = true;
      markPreset(null);
      return;
    }

    state.parsed = parsed;
    errorBox.hidden = true;
    errorText.textContent = '';
    cidrInput.removeAttribute('aria-invalid');
    networkPanel.hidden = false;
    binaryPanel.hidden = false;
    splitPanel.hidden = false;

    renderNetwork(parsed);
    syncCountOptions(parsed);
    ensurePrefixDefault(parsed);
    handleSplit(parsed);
    markPreset(parsed);
    showStatus(copyStatus, '', true);
    showStatus(splitCopyStatus, '', true);
  }

  /* ---------- persistence ---------- */

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cidr: cidrInput.value,
        mode: state.mode,
        count: splitCount.value,
        newPrefix: newPrefixInput.value
      }));
    } catch (err) { /* storage unavailable — the tool still works */ }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var stored = JSON.parse(raw);
      return stored && typeof stored === 'object' ? stored : null;
    } catch (err) {
      return null;
    }
  }

  function applyMode(mode) {
    state.mode = mode === 'prefix' ? 'prefix' : 'count';
    modeCount.checked = state.mode === 'count';
    modePrefix.checked = state.mode === 'prefix';
    countWrap.hidden = state.mode !== 'count';
    prefixWrap.hidden = state.mode !== 'prefix';
  }

  /* ---------- events ---------- */

  cidrInput.addEventListener('input', function () {
    render();
    saveState();
  });

  presetsBox.addEventListener('click', function (event) {
    var chip = event.target.closest ? event.target.closest('.chip') : null;
    if (!chip) return;
    cidrInput.value = chip.getAttribute('data-cidr');
    render();
    saveState();
  });

  modeCount.addEventListener('change', function () {
    if (!modeCount.checked) return;
    applyMode('count');
    if (state.parsed) handleSplit(state.parsed);
    saveState();
  });

  modePrefix.addEventListener('change', function () {
    if (!modePrefix.checked) return;
    applyMode('prefix');
    if (state.parsed) handleSplit(state.parsed);
    saveState();
  });

  splitCount.addEventListener('change', function () {
    if (state.parsed) handleSplit(state.parsed);
    saveState();
  });

  newPrefixInput.addEventListener('input', function () {
    if (state.parsed) handleSplit(state.parsed);
    saveState();
  });

  copyCidrBtn.addEventListener('click', function () {
    if (!state.parsed) return;
    copyWithFeedback(state.parsed.cidr, copyCidrBtn, copyStatus, 'Copied ' + state.parsed.cidr);
  });

  copySummaryBtn.addEventListener('click', function () {
    if (!state.parsed) return;
    copyWithFeedback(buildSummary(state.parsed), copySummaryBtn, copyStatus, 'Copied the network summary');
  });

  document.getElementById('facts').addEventListener('click', function (event) {
    var button = event.target.closest ? event.target.closest('.copy-mini') : null;
    if (!button) return;
    var target = document.getElementById(button.getAttribute('data-copy'));
    if (!target) return;
    var label = target.parentNode.querySelector('dt');
    copyWithFeedback(
      target.textContent,
      button,
      copyStatus,
      'Copied ' + (label ? label.textContent.toLowerCase() : 'value') + ': ' + target.textContent
    );
  });

  splitResults.addEventListener('click', function (event) {
    var button = event.target.closest ? event.target.closest('.row-copy') : null;
    if (!button) return;
    var cidr = button.getAttribute('data-cidr');
    copyWithFeedback(cidr, button, splitCopyStatus, 'Copied ' + cidr);
  });

  copyAllBtn.addEventListener('click', function () {
    if (!state.subnets.length) return;
    var lines = state.subnets.map(function (subnet) { return subnet.cidr; }).join('\n');
    copyWithFeedback(
      lines,
      copyAllBtn,
      splitCopyStatus,
      'Copied ' + formatNumber(state.subnets.length) + ' subnet CIDRs to the clipboard'
    );
  });

  /* ---------- init ---------- */

  var stored = loadState();
  if (stored) {
    if (typeof stored.cidr === 'string') cidrInput.value = stored.cidr;
    applyMode(stored.mode === 'prefix' ? 'prefix' : 'count');
    if (typeof stored.count === 'string' && COUNT_VALUES.indexOf(Number(stored.count)) !== -1) {
      splitCount.value = stored.count;
    }
    if (typeof stored.newPrefix === 'string' && stored.newPrefix.length <= 4) {
      newPrefixInput.value = stored.newPrefix;
    }
  } else {
    applyMode('count');
  }
  render();

  window.__subnetlab = {
    parseCidr: parseCidr,
    parseDotted: parseDotted,
    ipToInt: ipToInt,
    ipToString: ipToString,
    maskFromPrefix: maskFromPrefix,
    intToBinary: intToBinary,
    binaryDotted: binaryDotted,
    describeScope: describeScope,
    splitByCount: splitByCount,
    splitByPrefix: splitByPrefix,
    buildSummary: buildSummary
  };
})();
