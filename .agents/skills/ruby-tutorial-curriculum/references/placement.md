# Chapter placement and learning sequence

Discover the current chapter catalog, lesson associations and actual ordering resolver in the implementation. Inspect rendered navigation as well as source order: they need not be identical. Do not duplicate the current table of contents here.

Keep four independent axes clear: learning classification groups outcomes; learning order follows prerequisites; official references substantiate claims; version/runtime availability determines where a lesson works. One manual chapter may support several lessons, and one lesson may cite several manual categories. A reference move does not require a curriculum move.

## Organize by purpose before choosing chapters

For a course redesign, first map the existing and proposed lessons as **learner problem → reason to solve it → observable outcome → supporting features**. For a routine addition, do this for the affected chapter and its neighbors rather than redesigning the course. Inspect an existing purpose/boundary document if present; it records decisions, while the current catalog and resolver still own membership and navigation.

Partition that map into chapters. For each proposed chapter, record:

- The concrete task or difficulty the learner wants to address, and why a language feature helps compared with the approach they already know.
- The behavior they will be able to implement or predict afterward.
- Included scope and explicit exclusions: what explanation this chapter owns and what it merely uses from a prerequisite or links to elsewhere.
- Required prior outcomes and the later practice this enables.

Choose titles that communicate the purpose. A feature name can be part of a useful title, but do not let a syntax inventory dictate the grouping. Methods, classes and modules can all support reuse at different units; decide whether that shared purpose needs several stages rather than either forcing them together or separating them only by keyword. A block's captured locals are used while passing behavior, but the general rules of name visibility can belong to a different purpose. Likewise, sharing braces does not place BEGIN/END with ordinary block invocation: place startup/exit hooks by their execution-lifecycle use and the environment in which that use can be demonstrated.

Give each lesson one primary chapter according to its actual goal, Example and Experiments. Reference another chapter for secondary uses instead of teaching the same concept twice. Distinguish local name visibility, ownership of object state, method lookup and execution timing even when one example touches several of them. Shorthand belongs with the task it simplifies; do not create a shorthand or advanced-features chapter solely because its entries look unusual or short. For learners from other languages, show a concrete alternative and the practical reason to choose it; novelty alone is not an outcome, and a static/class-method analogy must not erase Ruby receiver/state semantics.

Only after the boundaries are coherent, order chapters and lessons by prerequisites. Inspect Examples and every Experiment, including incidental APIs and syntax: either introduce each prerequisite before use, explain the small local requirement explicitly, or move/simplify the exercise. Source-array order alone does not establish that the learner can reach a prerequisite before a chapter-sorted lesson.

For a redesign, keep a compact prerequisite ledger for new or moved lessons that covers the Example and every Experiment; record the first use that determines each placement, not just the topic named in the goal. Check its edges against each version's resolved navigation. If only an advanced Experiment needs a later concept, split or relocate that experiment rather than postponing the basic outcome with it.

Before implementing a redesign, present the purpose map, boundaries and consequential moves. If those decisions are already approved in the conversation, use them without another approval loop. Keep the full evolving chapter list in project data/documentation, not in this reusable skill.

| Decision                   | Evidence required                                                                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extend an existing chapter | Its learning goal, prerequisite stage and surrounding progression fit the new outcome. Similar names alone are insufficient.                                                             |
| Add a chapter              | Existing placement would obscure a chapter's purpose or require a prerequisite leap. State the new goal, included/excluded scope, required prior lessons and relation to the next stage. |
| Split or merge             | Goals or prerequisite levels are mixed, purposes overlap, or explanations repeat. Judge cohesion rather than a target chapter/lesson count.                                              |
| Defer                      | A meaningful goal, prerequisite material, runnable environment or verification method is missing. Report the missing condition; do not hide the topic in a catch-all chapter.            |

Optional material still needs a specific purpose and boundary. Do not create “Other” or “Supplementary” chapters merely as containers for unclassified topics. Adding a runtime alone is not grounds for a new chapter: first consider whether the same learning outcome can use a version-specific explanation or example.

Use one learning order and stable lesson identities across versions. Adapt content and availability where necessary. For a move, split or merge, check prerequisite reachability, actual navigation order, version availability and existing URL/successor behavior. A skill-maintenance request does not itself authorize reorganizing published lessons.

For source use and independent examples, follow [the shared source standards](../../ruby-tutorial-authoring/references/sources.md).
