// Runs one CP-SAT solve (Google OR-Tools compiled to WebAssembly) and reports every improving rota as it is found.
import create from "./cpsat/cpsat.mjs";

const varint = n => { const o = []; let b = BigInt(n); do { let x = Number(b & 127n); b >>= 7n; if (b) x |= 128; o.push(x); } while (b); return o; };
const f64 = v => [...new Uint8Array(new Float64Array([v]).buffer)];
// SatParameters: num_workers=206, max_time_in_seconds=36, random_seed=31, interleave_search=136, use_lns_only=101
const parameters = (seconds, seed, improve) => new Uint8Array([
  ...varint(206 << 3), 1, ...varint(36 << 3 | 1), ...f64(seconds), ...varint(31 << 3), ...varint(seed), ...varint(136 << 3), 1, ...varint(101 << 3), improve ? 1 : 0]);

/** CpSolverResponse: status=1, solution=2 (packed), objective_value=3, best_objective_bound=4 */
export function decode(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = { status: 0, objective: 0, bound: 0, solution: null };
  let i = 0;
  const num = () => { let lo = 0, m = 1, c; do { c = b[i++]; lo += (c & 127) * m; m *= 128; } while (c & 128); return lo; };
  while (i < b.length) {
    const tag = num(), field = Math.floor(tag / 8), type = tag % 8;
    if (type === 0) { const x = num(); if (field === 1) out.status = x; }
    else if (type === 1) { const x = v.getFloat64(i, true); i += 8; if (field === 3) out.objective = x; else if (field === 4) out.bound = x; }
    else if (type === 5) i += 4;
    else { const n = num(), end = i + n; if (field === 2) { const s = []; while (i < end) s.push(num()); out.solution = Int32Array.from(s); } i = end; }
  }
  return out;
}

onmessage = async ({ data: { model, seconds, seed, improve } }) => {
  try {
    const m = await create();
    const put = bytes => { const p = m._malloc(bytes.length); m.HEAPU8.set(bytes, p); return p; };
    const post = (type, bytes) => { const r = decode(bytes); postMessage({ type, ...r }, r.solution ? [r.solution.buffer] : []); };
    m.__cpsatOnSolution = bytes => post("solution", bytes.slice());
    postMessage({ type: "started" });
    const p = parameters(seconds, seed, improve), n = m._solve(put(model), model.length, put(p), p.length, 1), at = m._get_result_ptr();
    post("done", m.HEAPU8.slice(at, at + n));
  } catch (e) { postMessage({ type: "error", message: String(e?.message || e) }); }
};
