/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: The permanent perks a player can buy in The Repo, named by id. This version holds only the ids and their list; prices and effects come with The Repo.
 * Decision: The ids live in core, apart from the save, so the save can check a stored perk against PERK_IDS without knowing what any perk does.
 */

/** The id of one permanent perk. */
export type PerkId = 'extraRam' | 'warmCache' | 'cleanBuild' | 'linter'

/** Every perk id, in the order The Repo lists them. */
export const PERK_IDS: readonly PerkId[] = Object.freeze(['extraRam', 'warmCache', 'cleanBuild', 'linter'])
