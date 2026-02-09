It's the **control logic** for your "deep dive one concept at a time" mode—so the UX feels like building a story deliberately (Gene A → add Gene B → compare/relate), instead of a free-form chat.

Think of it as a **finite set of states + transitions** that decide:

* what the user can do next,
* what context you retrieve from the paper(s),
* what prompt template runs,
* what structured output you store as an artifact,
* and how you keep a persistent "story so far".

## What it looks like in your app

### User-facing flow

1. User selects **Concept A** (e.g., "CRLF1").
2. App generates a **Concept Card** grounded in the paper.
3. User clicks **Add Concept B** (e.g., "STAT4").
4. App generates a **Relationship Card**: "How A and B relate *in this paper* (or not)."
5. User repeats, building a small graph/story, and can export it into notes or a report.

That flow is the "state machine".

---

## Core states (practical MVP)

### 1) `IDLE`

Nothing selected yet.

* **UI:** search box / entity picker ("gene / protein / method / phenotype…")
* **Next:** user chooses concept → `CONCEPT_SELECTED`

### 2) `CONCEPT_SELECTED`

You have a selected entity, but no card yet.

* **Action:** retrieve top evidence spans for Concept A (chunks/captions/sections)
* **Next:** generate card → `CONCEPT_CARD_GENERATING`

### 3) `CONCEPT_CARD_GENERATING`

LLM call in-flight (streaming).

* **Outputs:** a structured Concept Card + citations
* **Next:** success → `CONCEPT_CARD_READY`, failure → `ERROR`

### 4) `CONCEPT_CARD_READY`

Concept A card is on screen; story has 1 node.

* **User actions:**

  * "Add another concept"
  * "Ask a focused question about A"
  * "Pin to notes"
* **Next:** add concept → `SECOND_CONCEPT_SELECTED` (or `CONCEPT_SELECTED` with a `storyState` already present)

### 5) `SECOND_CONCEPT_SELECTED`

Concept B selected while A exists in story state.

* **Action:** retrieve evidence for B plus co-mention spans (A+B proximity)
* **Next:** relationship analysis → `RELATIONSHIP_GENERATING`

### 6) `RELATIONSHIP_GENERATING`

LLM call in-flight to produce a Relationship Card.

* **Outputs:** structured relation type + explanation + evidence + "not related" option
* **Next:** `RELATIONSHIP_READY` or `ERROR`

### 7) `RELATIONSHIP_READY`

Now you've got A, B, and an edge (or explicit "no edge in this paper").

* **User actions:**

  * add C
  * refine relation (e.g., "focus only on Results")
  * request "supporting paragraphs"
  * save to notes
* **Next:** select more → back to `SECOND_CONCEPT_SELECTED` but now story has multiple nodes

### 8) `ERROR`

Retry, change retrieval scope, or fall back to keyword evidence.

---

## The "story state" (what persists across turns)

Store this on the server in `AssistantSession.storyState` (or as a dedicated `ConceptStory` artifact):

```ts
type StoryState = {
  projectId: string;
  paperIds: string[];           // often 1, sometimes multiple within a project
  focus: {
    sections?: Array<"ABSTRACT"|"RESULTS"|"DISCUSSION"|"METHODS">;
    includeSupplementals?: boolean;
  };
  nodes: Array<{
    id: string;                 // entity id (internal) or canonical name
    type: "GENE"|"PROTEIN"|"METHOD"|"DISEASE"|"COMPOUND"|"OTHER";
    label: string;              // display name
    conceptCardArtifactId?: string;
  }>;
  edges: Array<{
    a: string;
    b: string;
    relationType: "REGULATES"|"INTERACTS_WITH"|"ASSOCIATED_WITH"|"NOT_RELATED"|"UNKNOWN";
    relationshipArtifactId?: string;
  }>;
};
```

This is what makes the experience feel like "building up the story as they want" instead of losing context.

---

## Why a state machine helps (UX + reliability)

Without it, "concept mode" becomes just chat, and you'll see:

* inconsistent outputs ("sometimes it summarizes, sometimes it speculates")
* no guarantee of grounding
* no clear path to add B, C, etc.
* hard-to-reuse results for notes/report generation

With a state machine:

* every step has a **purpose-built prompt**
* retrieval is **predictable** (evidence first, then generation)
* outputs are **structured** (cards/edges) and easy to save/edit
* you can **prevent hallucination** by requiring citations before moving forward

---

## What each state triggers on the backend

A typical transition runs:

1. **Retrieve evidence** from your `chunks` table (semantic + keyword hybrid)
2. **Build a prompt** using a strict schema
3. **LLM generates** a structured response
4. **Store artifact** (Concept Card / Relationship Card)
5. **Emit streaming events** to UI
6. **Update storyState**

---

## Example: Concept Card schema (stored artifact)

Minimum fields that make the card reusable:

* **Definition in this paper**
* **Role in paper's narrative**
* **Key claims involving entity**
* **Evidence list with citations** (section + quote spans)
* **Open questions / limitations**

Relationship Card is similar but focuses on:

* relationType (or NOT_RELATED)
* where/if co-mentioned
* evidence
* alternative interpretations

---

If you want, I can sketch the exact **TypeScript reducer** for the frontend state machine (Zustand reducer style) and the matching **server "mode registry"** that maps each state transition to a retrieval + prompt + artifact pipeline.
