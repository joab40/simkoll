// Keep the game's saved avatar IDs. A comparison always has one of the
// two visual references on the left and a different swimmer on the right.
export const references = [4, 1] // David, Leo
export const lineupOrder = [4, 0, 3, 2, 1]

export function matchReference(reference, selected) {
  return reference === selected ? references.find(id => id !== selected) : reference
}
