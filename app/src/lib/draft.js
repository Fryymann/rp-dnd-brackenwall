// A note field being edited keeps its text and the session it was loaded from.
// After a save: if the server stored exactly what was sent, the field now belongs to the session
// it was written to. If the server stored less (the old session's words were stripped), the field
// still holds the old words, so it must keep pointing at the old session.
export function afterSave(draft, sent, stored, writable) {
  return sent === stored ? { ...draft, session: writable } : draft;
}
