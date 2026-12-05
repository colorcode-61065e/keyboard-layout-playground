/**
 * Snippets shown on the Sandbox TOML guide. They are user-facing Format data, not translations,
 * so both locales show the same text.
 *
 * - `toml` must import without Errors. Examples leave out `switch_mount` unless it is the topic,
 *   so their only Warnings are the spec's "switch_mount unspecified" ones; the guide says so.
 * - `kle` is the same layout written the way people usually write KLE by hand (row by row),
 *   not the Sandbox's own KLE export. It is standard JSON so the Sandbox KLE import accepts it,
 *   and tests check that it places every key exactly where the TOML does.
 * - `pivots` are world points the preview marks, such as run rotation origins.
 */
export interface TomlGuideExample {
  readonly toml: string
  readonly kle: string
  readonly pivots?: readonly (readonly [x: number, y: number])[]
}

export const TOML_GUIDE_EXAMPLES = {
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
} as const satisfies Record<string, TomlGuideExample>

export type TomlGuideExampleId = keyof typeof TOML_GUIDE_EXAMPLES
