# OpenKrea wording review

29 December 2026 · Source review only

## Coverage

The [local screen guide](local-screen-check.md) lists 38 routes and states. All 76 referenced preview images were present. The review read 105 application source files and collected 300 reference text samples from 50 retained records including the [public inventory](public-screen-inventory.md). Repeated navigation and recordings at different widths can contribute several samples of the same text.

Public references include [the home page](https://www.krea.ai/), [image creation](https://www.krea.ai/image), [video](https://www.krea.ai/video), [training](https://www.krea.ai/train), [Nodes](https://www.krea.ai/nodes) and [Realtime](https://www.krea.ai/realtime). Saved desktop and phone landmark records supplement the public inventory. Many of these records keep only the first 20 characters of visible controls.

This pass read source literals, markup and JSX. It did not operate a browser or extract text from screenshots. The numbers below describe candidate strings in source, including inactive controls and data labels. New text assembled at runtime can be missed.

| Text category | Local strings | Flagged for review |
| --- | ---: | ---: |
| Headings and titles | 91 | 0 |
| Action labels | 503 | 0 |
| Prompts and field hints | 111 | 0 |
| Template and preset names | 26 | 0 |

Counts use distinct normalized strings within each category. The same text can occur in several categories. The comparison ignores case, punctuation and spacing. It flags longer matches, similar sequences of words or characters, and shared openings in truncated samples. Short labels remain in the inventory for manual review. A candidate is a reason to compare the wording in context.

## Review notes

The earlier source pass raised 21 distinct review candidates before manual classification. Rechecking the revised source against 300 public samples raised 0 at the same threshold. Separately, 27 distinct shorter strings matched. These counts span all local strings, including broad literal candidates outside the four categories in the table.

The initial review highlighted discovery controls, gallery search, model labels, training and workflow actions. After the wording changes, the remaining short overlaps include common actions, media categories and a voice name. The fragmentary record limits the comparison of complete prompts and templates.

The saved text omits much of the canvas content, secondary menus, private boards and dynamically loaded example prompts. A matching beginning can point to a longer, different sentence. No conclusion about all prompts, templates or signed-in text follows from a lack of matches.
