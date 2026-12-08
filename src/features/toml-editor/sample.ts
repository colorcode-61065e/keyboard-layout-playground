// Built on the guide's split example, this sample also shows [defaults.key] and how to write a key
// wider than 1u. It is kept apart from the guide so either can change without the other.
export const TOML_EDITOR_SAMPLE = `version = 1

[defaults.key]
switch_mount = "mx"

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
keys = ["Alt", { legend = "Space", size = [1.5, 1] }, "Enter"]
`

/**
 * Samples the editor opened with before. A saved draft equal to one of these was never edited, so
 * the editor shows the current sample instead. When changing TOML_EDITOR_SAMPLE, add the old text
 * here, written out in full: the guide's examples may change and must not be imported.
 */
export const PAST_TOML_EDITOR_SAMPLES: readonly string[] = [
  // Until PR #2: the guide's split example as it was at PR #1.
  `version = 1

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
]
