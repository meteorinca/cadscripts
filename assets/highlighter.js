/**
 * FeatureScript Syntax Highlighter & Custom Defaults Patcher
 */

const FS_KEYWORDS = new Set([
  'FeatureScript', 'import', 'export', 'annotation', 'const', 'var', 'function',
  'returns', 'precondition', 'is', 'as', 'if', 'else', 'for', 'in', 'while',
  'return', 'throw', 'true', 'false', 'undefined', 'new', 'try', 'catch'
]);

const FS_TYPES = new Set([
  'Context', 'Id', 'map', 'array', 'string', 'boolean', 'number', 'Query',
  'Vector', 'ValueWithUnits', 'Color', 'LengthBoundSpec', 'IntegerBoundSpec',
  'AngleBoundSpec', 'BoundingType', 'BooleanOperationType', 'EntityType',
  'PropertyType'
]);

const FS_STDLIB = new Set([
  'defineFeature', 'isLength', 'isInteger', 'isAngle', 'regenError',
  'newSketchOnPlane', 'plane', 'vector', 'line', 'color', 'skCircle',
  'skPolyline', 'skArc', 'skLineSegment', 'skBezier', 'skRegularPolygon',
  'skText', 'skSolve', 'opExtrude', 'opRevolve', 'opBoolean', 'opDeleteBodies',
  'fCuboid', 'qSketchRegion', 'qCreatedBy', 'qUnion', 'isQueryEmpty',
  'evBox3d', 'setProperty', 'append', 'size', 'sin', 'cos', 'sqrt', 'floor',
  'ceil', 'norm'
]);

const FS_UNITS = new Set([
  'millimeter', 'meter', 'degree', 'unitless'
]);

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightFeatureScript(code) {
  const tokenRegex = /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  return code
    .split(/\r?\n/)
    .map((line, idx) => {
      let result = '';
      let lastIndex = 0;
      let match;

      tokenRegex.lastIndex = 0;
      while ((match = tokenRegex.exec(line)) !== null) {
        if (match.index > lastIndex) {
          result += escapeHtml(line.slice(lastIndex, match.index));
        }
        const tok = match[0];
        if (tok.startsWith('//')) {
          result += `<span class="tok-comment">${escapeHtml(tok)}</span>`;
        } else if (tok.startsWith('"')) {
          result += `<span class="tok-string">${escapeHtml(tok)}</span>`;
        } else if (/^\d/.test(tok)) {
          result += `<span class="tok-number">${escapeHtml(tok)}</span>`;
        } else if (FS_KEYWORDS.has(tok)) {
          result += `<span class="tok-keyword">${escapeHtml(tok)}</span>`;
        } else if (FS_TYPES.has(tok)) {
          result += `<span class="tok-type">${escapeHtml(tok)}</span>`;
        } else if (FS_STDLIB.has(tok)) {
          result += `<span class="tok-func">${escapeHtml(tok)}</span>`;
        } else if (FS_UNITS.has(tok)) {
          result += `<span class="tok-unit">${escapeHtml(tok)}</span>`;
        } else {
          result += escapeHtml(tok);
        }
        lastIndex = tokenRegex.lastIndex;
      }

      if (lastIndex < line.length) {
        result += escapeHtml(line.slice(lastIndex));
      }

      return `<span class="code-line"><span class="line-num" aria-hidden="true">${idx + 1}</span><span class="line-code">${result || ' '}</span></span>`;
    })
    .join('\n');
}

/**
 * Patches default parameter values inside the FeatureScript precondition block
 * when the user enables "Apply custom defaults" before copying/downloading.
 */
export function patchScriptDefaults(source, scriptMeta, values) {
  let out = source;

  for (const param of scriptMeta.params) {
    const val = values[param.key];
    if (val === undefined || val === param.default) continue;

    if (param.type === 'string') {
      const safeStr = String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      // Match annotation { "Name" : "...", "Default" : "..." } preceding definition.<key>
      const re = new RegExp(
        `(annotation\\s*\\{[^}]*"Default"\\s*:\\s*)"(?:\\\\.|[^"\\\\])*"([^}]*\\}\\s*definition\\.${param.key}\\s+is\\s+string)`,
        'm'
      );
      out = out.replace(re, `$1"${safeStr}"$2`);
    } else if (param.type === 'boolean') {
      const re = new RegExp(
        `(annotation\\s*\\{[^}]*"Default"\\s*:\\s*)(?:true|false)([^}]*\\}\\s*definition\\.${param.key}\\s+is\\s+boolean)`,
        'm'
      );
      out = out.replace(re, `$1${val ? 'true' : 'false'}$2`);
    } else {
      // Length / Integer / Angle BoundSpec: [min, default, max]
      const boundRe = new RegExp(
        `(definition\\.${param.key}\\s*,\\s*\\{\\s*\\([a-z]+\\)\\s*:\\s*\\[\\s*[^,\\]]+,\\s*)([^,\\]]+)(\\s*,\\s*[^\\]]+\\])`,
        'm'
      );
      out = out.replace(boundRe, `$1${val}$3`);

      // Also patch optional "Default" : <num> * millimeter in annotation (used in dino.txt)
      const annotRe = new RegExp(
        `(annotation\\s*\\{[^}]*"Default"\\s*:\\s*)([0-9.]+)(\\s*\\*\\s*[a-z]+[^}]*\\}\\s*is(?:Length|Integer|Angle)\\(definition\\.${param.key})`,
        'm'
      );
      out = out.replace(annotRe, `$1${val}$3`);
    }
  }

  return out;
}
