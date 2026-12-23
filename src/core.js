/* StackGarden — sample counts only. No dependencies or DOM. */
(function (factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.StackGarden = api;
})(function () {
  'use strict';

  const limits = Object.freeze({
    bytes: 8 * 1024 * 1024, paths: 75000, nodes: 24000, depth: 128,
    frame: 320, samples: 1000000000, line: 4096, cpuSamples: 1500000
  });
  const errors = {
    bytes: ['File too large', '文件太大'], empty: ['No samples', '没有采样'],
    frame: ['Invalid or empty frame', '栈帧无效或为空'], depth: ['Stack too deep', '调用过深'],
    count: ['Expected a positive integer count', '采样数须为正整数'], total: ['Sample limit exceeded', '采样总量超限'],
    size: ['Too many paths or frames', '路径或栈帧太多'], long: ['Line too long', '行过长'],
    value: ['Expected UTF-8 text', '需要 UTF-8 文本'], profile: ['Expected a sampled CPU profile', '需要带采样的 CPU 记录'],
    tree: ['Invalid CPU node tree', 'CPU 节点树无效'], badId: ['Unknown sample node', '找不到采样对应的节点'],
    name: ['Invalid profile label', '记录名称无效'], project: ['Invalid comparison project', '对比工程无效'],
    json: ['Malformed JSON', 'JSON 语法有误'], focus: ['Unknown call path', '找不到调用路径']
  };
  class InputError extends Error {
    constructor(code, line = 0) {
      super(errors[code][0] + (line ? ' (line ' + line + ')' : ''));
      this.name = 'InputError'; this.code = code; this.line = line;
    }
    localized(lang) {
      return lang === 'zh' ? errors[this.code][1] + (this.line ? '（第 ' + this.line + ' 行）' : '') : this.message;
    }
  }
  function ensure(ok, code, line) { if (!ok) throw new InputError(code, line); }
  const bytes = s => new TextEncoder().encode(s).byteLength;
  const plain = s => typeof s === 'string' && !/[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/u.test(s);
  const validId = i => Number.isSafeInteger(i) && i > 0;
  function readJSON(text) {
    try { return JSON.parse(text); } catch { throw new InputError('json'); }
  }
  function string(text, cap = limits.bytes) {
    ensure(typeof text === 'string', 'value');
    ensure(text.length <= cap && bytes(text) <= cap, 'bytes');
    return text.replace(/^\ufeff/, '');
  }
  function asLabel(name) {
    ensure(plain(name) && name.trim() && name.length <= 180, 'name');
    return name.trim();
  }
  // Folded syntax is intentionally strict: semicolons are separators, not escapes.
  function folded(text) {
    const lines = string(text).split(/\r\n?|\n/, limits.paths + 2);
    ensure(lines.length <= limits.paths + 1, 'size');
    const rows = [];
    let total = 0;
    for (let i = 0; i < lines.length; ++i) {
      const line = lines[i].trim();
      if (!line) continue;
      ensure(line.length <= limits.line, 'long', i+1);
      const cut = Math.max(line.lastIndexOf(' '), line.lastIndexOf('\t'));
      const token = line.slice(cut+1);
      ensure(cut>0 && /^[1-9]\d*$/.test(token), 'count', i+1);
      const frames = line.slice(0,cut).split(';').map(s => s.trim());
      ensure(frames.length <= limits.depth, 'depth', i+1);
      ensure(frames.every(s => plain(s) && s && s.length <= limits.frame), 'frame', i+1);
      total += Number(token);
      ensure(total <= limits.samples, 'total', i+1);
      rows.push({frames, count: Number(token)});
    }
    ensure(rows.length <= limits.paths, 'size');
    ensure(total, 'empty');
    return {rows, total};
  }

  // CPU node IDs are local to a single file. Use a stable human-readable path
  // instead and drop the parent directories, URL query and fragment.
  function frameName(call) {
    ensure(call && typeof call.functionName === 'string' &&
      (call.url == null || typeof call.url === 'string'), 'tree');
    const file = (call.url || '').split(/[?#]/, 1)[0].split(/[\\/]/).pop();
    const line = Number.isSafeInteger(call.lineNumber) && call.lineNumber >= 0 ? ':' + (call.lineNumber+1) : '';
    const col = line && Number.isSafeInteger(call.columnNumber) && call.columnNumber >= 0 ? ':' + (call.columnNumber+1) : '';
    const label = (call.functionName.trim() || '(anonymous)') + (file ? ' · ' + file + line + col : '');
    return label.replace(/%/g,'%25').replace(/;/g,'%3B');
  }
  function fromCPU(obj) {
    ensure(obj && Array.isArray(obj.nodes) && obj.nodes.length && Array.isArray(obj.samples), 'profile');
    ensure(obj.nodes.length <= limits.nodes && obj.samples.length <= limits.cpuSamples, 'size');
    const byId = new Map();
    for (const n of obj.nodes) {
      ensure(n && validId(n.id) && !byId.has(n.id) && (n.children === undefined || Array.isArray(n.children)), 'tree');
      const label = frameName(n.callFrame);
      ensure(plain(label) && label.length <= limits.frame, 'frame');
      byId.set(n.id, {label, ids: n.children || [], hits: 0});
    }
    for (const node of byId.values()) for (const id of node.ids) {
      const child = byId.get(id);
      ensure(child && !child.parent, 'tree');
      child.parent = node;
    }
    const queue = Array.from(byId.values()).filter(node => !node.parent);
    ensure(queue.length === 1, 'tree');
    for (const node of queue) {
      node.depth = node.parent ? node.parent.depth+1 : 1;
      ensure(node.depth <= limits.depth, 'depth');
      for (const id of node.ids) queue.push(byId.get(id));
    }
    ensure(queue.length === byId.size, 'tree');
    for (const id of obj.samples) {
      const n = byId.get(id);
      ensure(n, 'badId');
      ++n.hits;
    }
    const output = [];
    let length = 0;
    for (const node of byId.values()) {
      if (!node.hits) continue;
      const path = [];
      for (let cur = node; cur; cur = cur.parent) path.push(cur.label);
      const row = path.reverse().join(';') + ' ' + node.hits + '\n';
      length += row.length;
      ensure(length <= limits.bytes, 'bytes');
      output.push(row);
    }
    ensure(output.length, 'empty');
    return string(output.join(''));
  }
  function prepare(input) {
    ensure(input && typeof input === 'object', 'project');
    const name = asLabel(input.name);
    let text = string(input.text);
    if (/^\s*\{/.test(text)) {
      // A folded first frame can itself start with a brace.
      try { text = fromCPU(readJSON(text)); }
      catch (e) {
        if (e.code !== 'json' || !/[ \t]\d+\s*(?:\r?\n|$)/.test(text)) throw e;
      }
    }
    const {rows, total} = folded(text);
    return {name, text, rows, total};
  }

  const byMass = (a,b) => b.mass - a.mass || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const diff = (b,a) => Math.abs(b-a) < 1e-12 ? 0 : b-a;
  function compare(a,b) {
    const profiles = [prepare(a),prepare(b)];
    const totals = profiles.map(p => p.total);
    const inputs = profiles.map(({name,text}) => ({name,text}));
    const nodes = [];
    function create(name, parent) {
      ensure(nodes.length <= limits.nodes, 'size');
      const n = {id: nodes.length, name, parent, depth: parent ? parent.depth+1 : 0,
        values: [0,0], self: [0,0], branch: new Map()};
      nodes.push(n);
      return n;
    }
    const root = create('', null);
    profiles.forEach(({rows}, side) => {
      for (const {frames,count} of rows) {
        let node = root;
        node.values[side] += count;
        for (const name of frames) {
          if (!node.branch.has(name)) node.branch.set(name, create(name,node));
          node = node.branch.get(name);
          node.values[side] += count;
        }
        node.self[side] += count;
      }
    });
    for (const node of nodes) {
      node.shares = node.values.map((n,i) => n / totals[i] * 100);
      node.own = node.self.map((n,i) => n / totals[i] * 100);
      node.delta = diff(node.shares[1], node.shares[0]);
      node.selfDelta = diff(node.own[1], node.own[0]);
      node.mass = (node.shares[0] + node.shares[1])/2;
    }
    for (const node of nodes) {
      node.children = Array.from(node.branch.values()).sort(byMass);
      delete node.branch;
    }
    return {inputs, totals, nodes, root};
  }
  function ancestors(node) {
    const result = [];
    for (let n = node; n && n.parent; n = n.parent) result.push(n);
    return result.reverse();
  }
  function pathOf(node) { return ancestors(node).map(n => n.name).join(';'); }
  function queryMatcher(query = '') {
    const text = query.trim().toLowerCase();
    if (text.startsWith('path:')) {
      const needle = text.slice(5).trim();
      return node => !!needle && pathOf(node).toLowerCase().includes(needle);
    }
    return node => !text || node.name.toLowerCase().includes(text);
  }
  function inScope(node, focus) {
    while (node && node.depth > focus.depth) node = node.parent;
    return node === focus;
  }
  function rank(graph, {focus = graph.root, query = '', mode = 'self', order = 'change'} = {}) {
    const matchesQuery = queryMatcher(query);
    const own = mode === 'self';
    const key = own ? 'selfDelta' : 'delta', shares = own ? 'own' : 'shares';
    function score(n) {
      if (order === 'gain') return n[key];
      if (order === 'loss') return -n[key];
      if (order === 'a' || order === 'b') return n[shares][Number(order === 'b')];
      return Math.abs(n[key]);
    }
    return graph.nodes.filter(n => n.parent && (!own || n.self[0] || n.self[1]) &&
      matchesQuery(n) && inScope(n, focus))
      .sort((a,b) => score(b)-score(a) || byMass(a,b) || a.id-b.id);
  }
  function layout(graph, focus=graph.root) {
    ensure(graph.nodes[focus.id] === focus, 'focus');
    const rows = [];
    function add(n, left, top) {
      const width = n.mass/focus.mass;
      rows.push({node:n, left, top, width});
      let offset = left;
      for (const child of n.children) {
        add(child,offset,top+1);
        offset += child.mass/focus.mass;
      }
    }
    if (focus === graph.root) {
      let left=0;
      for (const n of focus.children) { add(n,left,0); left += n.mass/focus.mass; }
    } else add(focus,0,0);
    return rows;
  }
  function serialize(graph) {
    return JSON.stringify({format:'stackgarden', version:1, profiles:graph.inputs}, null, 2) + '\n';
  }
  function deserialize(text) {
    const value = readJSON(string(text, limits.bytes*6+1024));
    ensure(value && value.format === 'stackgarden' && value.version === 1 &&
      Array.isArray(value.profiles) && value.profiles.length===2, 'project');
    return compare(...value.profiles);
  }
  return Object.freeze({InputError, limits, folded, fromCPU, prepare, compare, ancestors,
    pathOf, queryMatcher, inScope, rank, layout, serialize, deserialize});
});
