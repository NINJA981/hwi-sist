/** Kinds of certificate: what's saved, its name, and an example of the line under it. */
export const CERT_KINDS: [string, string, string][] = [['participant', 'Participant', ''], ['winner', 'Winner', 'first place'], ['crew', 'Crew', 'front desk'], ['guest', 'Guest', 'a speaker']]
export const kindName = (k: string) => CERT_KINDS.find(x => x[0] == k)?.[1] ?? k
