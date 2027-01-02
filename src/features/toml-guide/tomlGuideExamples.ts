/**
 * Snippets shown on the KLP TOML guide. They are user-facing Format data, not translations,
 * so both locales show the same text.
 *
 * - `toml` must import without Errors. Examples leave out `switch_mount` unless it is the topic,
 *   so their only Warning is the single "switch_mount unspecified" one; the guide says so.
 * - `kle` is the same layout written the way people usually write KLE by hand (row by row),
 *   not the Playground's own KLE export. It is standard JSON so the Playground KLE import accepts it,
 *   and tests check that it places every key exactly where the TOML does.
 * - `pivots` are world points the preview marks, such as run rotation origins.
 * - `unrotated` are the outlines [x, y, width, height] of the turned keys before rotation, drawn
 *   dashed under the preview; tests check them against the TOML with every rotation set to 0.
 */
export interface TomlGuideExample {
  readonly toml: string
  readonly kle: string
  readonly pivots?: readonly (readonly [x: number, y: number])[]
  readonly unrotated?: readonly (readonly [x: number, y: number, width: number, height: number])[]
}

/**
 * Short pieces of TOML that show one rule each. The page leaves out the `version = 1` line once for
 * all of them, and tests import each piece with it: `error` is the Error code the piece must give;
 * otherwise it must import with nothing but the omitted switch_mount Warning (none when the piece
 * sets switch_mount).
 * - `preview` draws the piece beside it, for pieces whose point is where the keys end up. Pieces
 *   that only show syntax, and Errors, have none. `pivots` and `unrotated` work as on examples.
 */
export interface TomlGuideFragment {
  readonly toml: string
  readonly error?: string
  readonly preview?: boolean
  readonly pivots?: readonly (readonly [x: number, y: number])[]
  readonly unrotated?: readonly (readonly [x: number, y: number, width: number, height: number])[]
}

// In page order, section by section.
export const TOML_GUIDE_FRAGMENTS = {
  minimalRun: {
    toml: `[[run]]
start = [0, 0]
keys = ["Q", "W", "E"]
`,
    preview: true,
  },
  minimalSwitchMount: {
    toml: `[[run]]
start = [0, 0]
switch_mount = "mx"
keys = ["Q", "W", "E"]
`,
  },
  runWithoutStart: {
    toml: `[[run]]
keys = ["Q", "W", "E"]
`,
    error: 'toml.required',
  },
  unitsPitch: {
    toml: `[[run]]
start = [0, 0]
size = [0.9, 0.9]
pitch = "18mm"
switch_mount = "choc-v1"
keys = ["Q", "W", "E"]
`,
    preview: true,
  },
  unitsSizeInMillimetres: {
    toml: `[[run]]
start = [0, 0]
size = ["18mm", "18mm"]
keys = ["Q"]
`,
    error: 'toml.type',
  },
  rowsTwoRuns: {
    toml: `[[run]]
start = [0, 0]
keys = ["Esc", "1", "2"]

[[run]]
start = [0, 1]
keys = ["Tab", "Q", "W"]
`,
    preview: true,
  },
  rowsWideKey: {
    toml: `[[run]]
start = [0, 0]
keys = [{ legend = "Tab", size = [1.5, 1] }, "Q", "W"]
`,
    preview: true,
  },
  columnDirection: {
    toml: `[[run]]
start = [0, 0]
direction = "column"
keys = ["Q", "A", "Z"]
`,
    preview: true,
  },
  columnStagger: {
    toml: `[[run]]
start = [0, 0.5]
direction = "column"
keys = ["Q", "A", "Z"]

[[run]]
start = [1, 0]
direction = "column"
keys = ["W", "S", "X"]
`,
    preview: true,
  },
  columnUpwards: {
    toml: `[[run]]
start = [0, 2]
direction = "-column"
keys = ["Z", "A", "Q"]
`,
    preview: true,
  },
  columnUnknownDirection: {
    toml: `[[run]]
start = [0, 0]
direction = "down"
keys = ["Q", "A", "Z"]
`,
    error: 'toml.enum',
  },
  offsetOneKey: {
    toml: `[[run]]
start = [0, 0]
keys = ["A", { legend = "S", offset = [0, -0.25] }, "D"]
`,
    preview: true,
  },
  rotationRun: {
    toml: `[[run]]
start = [0, 0]
rotation = 15
keys = ["Space", "Enter"]
`,
    preview: true,
    pivots: [[0, 0]],
    unrotated: [[0, 0, 1, 1], [1, 0, 1, 1]],
  },
  rotationKey: {
    toml: `[[key]]
position = [0, 0]
rotation = 30
legend = "Fn"
`,
    preview: true,
    pivots: [[0, 0]],
    unrotated: [[0, 0, 1, 1]],
  },
  keyWithoutPosition: {
    toml: `[[key]]
rotation = 30
legend = "Fn"
`,
    error: 'toml.required',
  },
  legendPositions: {
    toml: `[[run]]
start = [0, 0]
keys = ["A", { legend = { top_left = "!", center = "1" } }]
`,
    preview: true,
  },
  legendStyle: {
    toml: `[[run]]
start = [0, 0]
keys = [{ legend = "Esc", legend_color = "#C0392B", legend_size = 4 }]
`,
    preview: true,
  },
  legendUnknownPosition: {
    toml: `[[run]]
start = [0, 0]
keys = [{ legend = { top = "!" } }]
`,
    error: 'toml.unknown_field',
  },
  defaultsOverride: {
    toml: `[defaults.key]
color = "#F5F3ED"

[[run]]
start = [0, 0]
color = "#D8E6F3"
keys = ["A", { legend = "S", color = "#F2C94C" }]
`,
    preview: true,
  },
  defaultsReplace: {
    toml: `[[run]]
start = [0, 0]
legend = { top_left = "Fn", center = "1" }
keys = [{}, { legend = { center = "2" } }]
`,
    preview: true,
  },
  groupsAndTags: {
    toml: `[[group]]
id = "left"
name = "Left hand"
color = "#C9B5DD"

[[tag]]
id = "home-row"
name = "Home row"

[[run]]
start = [0, 0]
group = "left"
tags = ["home-row"]
keys = ["A", "S", "D"]
`,
  },
  encoderOne: {
    toml: `[[encoder]]
position = [0, 0]
diameter = "19mm"
push = true
color = "#3A3A3C"
`,
    preview: true,
  },
  encoderLegend: {
    toml: `[[encoder]]
position = [0, 0]
legend = "Vol"
`,
    error: 'toml.unknown_field',
  },
  trackballCentred: {
    toml: `[[trackball]]
position = [0, 0]
size = [1.75, 1.75]
diameter = "19mm"
`,
    preview: true,
  },
  trackballOffset: {
    toml: `[[trackball]]
position = [0, 0]
size = [2, 1.25]
diameter = "19mm"
ball_offset = ["0mm", "3mm"]
`,
    preview: true,
  },
  trackballPush: {
    toml: `[[trackball]]
position = [0, 0]
push = true
`,
    error: 'toml.unknown_field',
  },
  boardOne: {
    toml: `[[board]]
position = [0, 0]
size = ["18mm", "33mm"]
label = "Pro Micro"
`,
    preview: true,
  },
  boardColor: {
    toml: `[[board]]
position = [0, 0]
color = "#3A3A3C"
`,
    error: 'toml.unknown_field',
  },
} as const satisfies Record<string, TomlGuideFragment>

export type TomlGuideFragmentId = keyof typeof TOML_GUIDE_FRAGMENTS

export const TOML_GUIDE_EXAMPLES = {
  // Opens the guide: one hand of a column-staggered split keyboard. KLE JSON needs a row per height.
  split: {
    toml: `version = 1

[[run]]
start = [0, 0.75]
direction = "column"
keys = ["Q", "A", "Z"]

[[run]]
start = [1, 0.25]
direction = "column"
keys = ["W", "S", "X"]

[[run]]
start = [2, 0]
direction = "column"
keys = ["E", "D", "C"]

[[run]]
start = [3, 0.25]
direction = "column"
keys = ["R", "F", "V"]

[[run]]
start = [4, 0.375]
direction = "column"
keys = ["T", "G", "B"]

# Thumb keys
[[run]]
start = [2.75, 3.625]
rotation = 15
keys = ["Alt", "Space", "Enter"]
`,
    kle: `[
  [{"a": 7, "x": 2}, "E"],
  [{"y": -0.75, "x": 1}, "W", {"x": 1}, "R"],
  [{"y": -0.875, "x": 4}, "T"],
  [{"y": -0.625}, "Q"],
  [{"y": -0.75, "x": 2}, "D"],
  [{"y": -0.75, "x": 1}, "S", {"x": 1}, "F"],
  [{"y": -0.875, "x": 4}, "G"],
  [{"y": -0.625}, "A"],
  [{"y": -0.75, "x": 2}, "C"],
  [{"y": -0.75, "x": 1}, "X", {"x": 1}, "V"],
  [{"y": -0.875, "x": 4}, "B"],
  [{"y": -0.625}, "Z"],
  [{"r": 15, "rx": 2.75, "ry": 3.625}, "Alt", "Space", "Enter"]
]
`,
  },
  minimal: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = ["Q", "W", "E", "R", "T"]
`,
    kle: `[
  [{"a": 7}, "Q", "W", "E", "R", "T"]
]
`,
  },
  units: {
    toml: `version = 1

[defaults.key]
size = [0.9, 0.9]
switch_mount = "choc-v1"

[[run]]
start = [0, 0]
pitch = "18mm"
keys = ["Q", "W", "E", "R"]
`,
    kle: `[
  [
    {"a": 7, "w": 0.9, "h": 0.9}, "Q",
    {"x": 0.044882, "w": 0.9, "h": 0.9}, "W",
    {"x": 0.044882, "w": 0.9, "h": 0.9}, "E",
    {"x": 0.044882, "w": 0.9, "h": 0.9}, "R"
  ]
]
`,
  },
  rows: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = ["Esc", "1", "2", "3", "4"]

[[run]]
start = [0, 1]
keys = [
  { legend = "Tab", size = [1.5, 1] },
  "Q", "W", "E"
]
`,
    kle: `[
  [{"a": 7}, "Esc", "1", "2", "3", "4"],
  [{"w": 1.5}, "Tab", "Q", "W", "E"]
]
`,
  },
  columns: {
    toml: `version = 1

[[run]]
start = [0, 0.5]
direction = "column"
keys = ["Q", "A", "Z"]

[[run]]
start = [1, 0.25]
direction = "column"
keys = ["W", "S", "X"]

[[run]]
start = [2, 0]
direction = "column"
keys = ["E", "D", "C"]
`,
    kle: `[
  [{"a": 7, "x": 2}, "E"],
  [{"y": -0.75, "x": 1}, "W"],
  [{"y": -0.75}, "Q"],
  [{"y": -0.5, "x": 2}, "D"],
  [{"y": -0.75, "x": 1}, "S"],
  [{"y": -0.75}, "A"],
  [{"y": -0.5, "x": 2}, "C"],
  [{"y": -0.75, "x": 1}, "X"],
  [{"y": -0.75}, "Z"]
]
`,
  },
  offset: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = [
  "A",
  { legend = "S", offset = [0, -0.25] },
  { legend = "D", offset = [0, -0.375] },
  { legend = "F", offset = [0, -0.25] },
  "G"
]
`,
    kle: `[
  [{"a": 7, "y": -0.375, "x": 2}, "D"],
  [{"y": -0.875, "x": 1}, "S", {"x": 1}, "F"],
  [{"y": -0.75}, "A", {"x": 3}, "G"]
]
`,
  },
  rotationOffset: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = [
  "Z", "X",
  { legend = "C", rotation_offset = 15 }
]
`,
    kle: `[
  [{"a": 7}, "Z", "X"],
  [{"r": 15, "rx": 2, "ry": 0}, "C"]
]
`,
    pivots: [[2, 0]],
    unrotated: [[2, 0, 1, 1]],
  },
  rotation: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = ["Z", "X", "C"]

[[run]]
start = [3.25, 0.5]
rotation = 15
keys = [{ legend = "Space", size = [1.5, 1] }, "Enter"]

[[key]]
position = [6.5, 1.75]
rotation = 30
legend = "Fn"
`,
    kle: `[
  [{"a": 7}, "Z", "X", "C"],
  [{"r": 15, "rx": 3.25, "ry": 0.5, "w": 1.5}, "Space", "Enter"],
  [{"r": 30, "rx": 6.5, "ry": 1.75}, "Fn"]
]
`,
  },
  rotationOrigin: {
    toml: `version = 1

[[run]]
start = [0, 0]
rotation = 20
keys = ["1", "2", "3"]

[[run]]
start = [0, 2.5]
rotation = 20
rotation_origin = "start-right"
keys = ["4", "5", "6"]
`,
    kle: `[
  [{"a": 7, "r": 20, "rx": 0, "ry": 0}, "1", "2", "3"],
  [{"r": 20, "rx": 1, "ry": 2.5, "x": -1}, "4", "5", "6"]
]
`,
    pivots: [[0, 0], [1, 2.5]],
    unrotated: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [0, 2.5, 1, 1], [1, 2.5, 1, 1], [2, 2.5, 1, 1]],
  },
  legend: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = [
  "A",
  { legend = { top_left = "!", center = "1" } },
  { legend = { top_left = "Esc", bottom_right = "Fn" }, legend_color = "#C0392B" }
]
`,
    kle: `[
  [
    {"a": 7}, "A",
    {"a": 4}, "!\\n\\n\\n\\n\\n\\n\\n\\n\\n1",
    {"t": "#C0392B"}, "Esc\\n\\n\\nFn"
  ]
]
`,
  },
  defaults: {
    toml: `version = 1

[metadata]
name = "Guide sample"

[defaults.key]
profile = "DSA"
color = "#F5F3ED"
switch_mount = "mx"

[[group]]
id = "left"
name = "Left hand"
color = "#C9B5DD"

[[tag]]
id = "home-row"
name = "Home row"

[[run]]
start = [0, 0]
group = "left"
keys = ["Q", "W", "E"]

[[run]]
start = [0, 1]
group = "left"
tags = ["home-row"]
color = "#D8E6F3"
keys = ["A", "S", { legend = "D", color = "#F2C94C" }]
`,
    kle: `[
  {"name": "Guide sample"},
  [{"a": 7, "p": "DSA", "c": "#F5F3ED"}, "Q", "W", "E"],
  [{"c": "#D8E6F3"}, "A", "S", {"c": "#F2C94C"}, "D"]
]
`,
  },
  encoder: {
    toml: `version = 1

[[run]]
start = [0, 1]
keys = ["7", "8", "9"]

[[run]]
start = [0, 2]
keys = ["4", "5", "6"]

[[encoder]]
position = [2, 0]
diameter = "15mm"
push = true
`,
    kle: `[
  [{"a": 4, "x": 2}, "0,2\\n\\n\\n\\n\\n\\n\\n\\n\\ne0"],
  [{"a": 7}, "7", "8", "9"],
  ["4", "5", "6"]
]
`,
  },
  trackball: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = ["7", "8", "9"]

[[run]]
start = [0, 1]
keys = ["4", "5", "6"]

[[trackball]]
position = [3, 0]
size = [2, 2]
diameter = "25mm"
`,
    kle: `[
  [{"a": 7}, "7", "8", "9"],
  ["4", "5", "6"]
]
`,
  },
  board: {
    toml: `version = 1

[[run]]
start = [0, 0]
keys = ["7", "8", "9"]

[[run]]
start = [0, 1]
keys = ["4", "5", "6"]

[[board]]
position = [3.25, 0]
size = ["18mm", "33mm"]
label = "Pro Micro"
`,
    kle: `[
  [{"a": 7}, "7", "8", "9"],
  ["4", "5", "6"]
]
`,
  },
} as const satisfies Record<string, TomlGuideExample>

export type TomlGuideExampleId = keyof typeof TOML_GUIDE_EXAMPLES
