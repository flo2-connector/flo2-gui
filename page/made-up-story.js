/* A story made up for this page, to try whether two rows show how it is told. `events` stand in the order they happened, whoever tells
   them and whenever. A chapter lists the events it tells, in the order it tells them; `mark` says what telling one does for the reveal. */
export const STORY = {
  name: "The Skerry Light",
  about: "Two sisters, a lighthouse, and the night its lamp went dark.",
  events: [
    { id: "promise", name: "The promise", when: "Twenty years before", what: "Ida and Wren, still children, promise each other that the lamp will never go out." },
    { id: "dark", name: "The lamp is put out", when: "Ten years before", what: "Their father puts the lamp out, so that a smuggler's boat can land unseen." },
    { id: "wreck", name: "The wreck", when: "The same night", what: "With no light to steer by, a ferry strikes the rocks." },
    { id: "letter", name: "Ida hides the letter", when: "A week later", what: "Ida finds their father's confession, and hides it." },
    { id: "leaving", name: "Wren leaves", when: "The month after", what: "The village blames Wren for the dark lamp. She leaves the island." },
    { id: "return", name: "Wren comes home", when: "This winter", what: "Wren comes home. Ida keeps their father's room locked." },
    { id: "storm", name: "The storm", when: "Three days later", what: "The power fails, and the lamp with it. A boat is still out." },
    { id: "found", name: "Wren finds the letter", when: "That night", what: "Looking for lamp oil, Wren breaks the lock and finds the letter." },
    { id: "lit", name: "The lamp is lit", when: "Before dawn", what: "The sisters light the lamp by hand, and the boat comes in." },
  ],
  chapters: [
    { id: "c1", name: "A light in winter", tells: [{ event: "return", mark: "planted" }] },
    { id: "c2", name: "What the village says", tells: [{ event: "wreck", mark: "misdirection" }, { event: "leaving" }] },
    { id: "c3", name: "Storm warning", tells: [{ event: "storm" }] },
    { id: "c4", name: "The locked room", tells: [{ event: "found" }, { event: "letter" }] },
    { id: "c5", name: "The dark lamp", tells: [{ event: "dark", mark: "reveal" }, { event: "wreck" }] },
    { id: "c6", name: "Skerry light", tells: [{ event: "lit", mark: "payoff" }] },
  ],
};
