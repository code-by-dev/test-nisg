function setDeep(obj, path, value) {
  let cur = obj;
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    const isLast = i === path.length - 1;

    if (isLast) {
      cur[key] = value;
      return;
    }

    if (cur[key] == null || typeof cur[key] !== "object") {
      // decide array vs object
      const nextKey = path[i + 1];
      cur[key] = Number.isInteger(nextKey) ? [] : {};
    }
    cur = cur[key];
  }
}

function parseBracketKey(key) {
  // insuranceMembers[0][name] -> ["insuranceMembers", 0, "name"]
  const parts = [];
  const baseMatch = key.match(/^([^\[]+)/);
  if (!baseMatch) return null;
  parts.push(baseMatch[1]);

  const bracketMatches = key.matchAll(/\[([^\]]*)\]/g);
  for (const m of bracketMatches) {
    const raw = m[1];
    if (raw === "") return null; // we don't support [] auto push
    const asNum = Number(raw);
    parts.push(Number.isNaN(asNum) ? raw : asNum);
  }
  return parts;
}

function normalizeMultipartBody(body) {
  const out = {};

  for (const [key, value] of Object.entries(body || {})) {
    const path = parseBracketKey(key);
    if (!path) {
      out[key] = value;
      continue;
    }
    setDeep(out, path, value);
  }

  return out;
}

module.exports = { normalizeMultipartBody };

