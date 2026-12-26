> **Development has moved.** [Open the maintained project](https://github.com/duyuuu2159/duyu-offline/tree/main/apps/stackgarden). This repository preserves the original versions and history.

# StackGarden

[简体中文](README.zh-CN.md) · MIT · No runtime dependencies

Compare two sampled CPU profiles or folded stacks without sending them anywhere. See which **call paths** took a larger share of the samples, even if the runs had different sample counts. Open [index.html](index.html) from an extracted checkout, or generate a portable interactive HTML file from the command line.

![The sample comparison, with a warm paint branch and a shrinking decode branch](docs/desktop-en.png)

**Language links.** Open `stackgarden.html?lang=zh-CN` or append `?lang=en` to the editor URL to choose the initial UI language. Without a recognised value the usual default applies. The language switch stays available.

## Try the example

In the synthetic renderer, `blendTile` goes from 640 of 8,000 samples (8%) to 2,760 of 12,000 (23%). Its **+15 percentage point** change leads the Self list. Click `paint` to focus its children; the inclusive share for that branch rose by 19 points. Switch to **Inclusive** to see ancestors, or search for `sample` to compare three different paths ending with the same name.

- Click A or B to paste folded text, load files or reopen a project. Drafts only replace the chart after both sides validate.
- Use `/` to search frame names. To disambiguate repeated names, search a call-path fragment with `path:renderer;paint;raster;composite;blendTile`; it matches anywhere in the full path, case-insensitively. Use `Esc` to clear or go up, and Enter on a focused frame to zoom. Use the list for frames too narrow to draw.
- Click column labels to rank by share, absolute change, gains or losses. Flip the graph or swap runs.
- Export the entire comparison as an SVG, a UTF-8 CSV with a BOM or a reloadable JSON project. Zoom and search do not filter exports. The browser does not autosave.

## CLI · Node.js 20+

No dependency installation is needed. Use a new output path for every command.

```sh
node tools/report.cjs examples/baseline.folded examples/revised.folded -o comparison.html
node tools/report.cjs examples/baseline.folded examples/revised.folded --format json -o pair.json
node tools/report.cjs pair.json --lang zh --format svg -o chart.svg
node tools/report.cjs pair.json --format csv -o paths.csv
node tools/inline.cjs studio.html
```

Omit `-o` to stream a report to stdout. Exit 0 means success; 2 means invalid arguments, input or output. After installing a local npm archive the binary is named `stackgarden`. A portable HTML report includes both editable profiles and the built-in example.

Capture **your own** experiment with the small workload in this repository:

```sh
node --cpu-prof --cpu-prof-name=first.cpuprofile tools/render-demo.cjs
node --cpu-prof --cpu-prof-name=second.cpuprofile tools/render-demo.cjs --extra
node tools/report.cjs first.cpuprofile second.cpuprofile -o actual.html
```

Actual samples vary with CPU, load and runtime. The extra pass is a demonstration, not a benchmark.

## Data contract

- UTF-8 folded text: one root-to-leaf semicolon-separated path followed by whitespace and a positive decimal integer. Blank lines are ignored. Outer spaces on each frame are trimmed. Duplicate paths add counts. Frame names can contain spaces but not semicolons. No header, escaping, weights or comment syntax.
- A sampled CPU profile needs `nodes` forming one tree with positive integer IDs, `callFrame.functionName` and an array of node IDs in `samples`. Each occurrence counts once, irrespective of time deltas. File basenames, 1-based lines and columns are added when available; CPU labels encode % and ; as %25 and %3B. IDs, directory paths from the URL, queries, fragments and timing are not saved. Different source locations can split the same function. Identical normalized labels on the same path can merge.
- Width is the mean of inclusive shares. Child widths partition their parent **except** for that frame's self samples. Colors are based on B minus A in percentage points, with boundaries at 0, ±2, ±5 and ±10. Zoom changes geometry but never the full-run denominators. Blank space below a terminal represents self samples. Below 1.5 pixels, frames are omitted from the diagram, not from counts or CSV.
- A change is not a duration, a latency percentile or a test of statistical significance. Match workloads and sampling methods before interpreting results. Watch for idle and GC activity. This viewer does not provide source maps or time-range filtering.
- Each input: 8 MiB, up to 75,000 nonblank folded rows (at most 75,001 physical lines), 4,096 characters per trimmed line, 320 per frame, 128 frames per path, one billion total folded samples. CPU input: up to 24,000 nodes and 1.5 million samples. Normalized folded output must fit those text limits too. Combined tree: 24,000 nodes excluding the artificial root.
- Project JSON retains the folded data and labels. **These are not anonymous**: inspect before sharing. Text cells resembling spreadsheet formulas receive a leading apostrophe in CSV. JSON is the format for reopening.

## Library

```js
const {compare, rank, pathOf} = require('./src/core.js');
const g = compare({name:'A', text:'app;draw 8\napp 2'}, {name:'B', text:'app;draw 3\napp 7'});
for (const n of rank(g)) console.log(pathOf(n), n.self, n.selfDelta);
```

## Verify and contribute

`npm test` checks the parser, tree invariants, randomized comparisons, exports, CLI and real Node CPU samples. `npm run portable` creates a fresh dist/stackgarden.html. To run the optional browser suite, make `playwright-core` resolvable to Node, set `BROWSER_EXE` to a local Chromium executable and optionally set `STUDIO_PATH` to the portable file. Run `npm run test:browser`, then `python tests/check_outputs.py .qa/browser` (Python 3.10+). Set `QA_OUT` to redirect the test artifacts and use the same directory for Python.

For a new input type, include a minimal synthetic fixture, a malformed case and an assertion about total sample conservation. Please do not commit private traces or generated reports. See [LICENSE](LICENSE).
