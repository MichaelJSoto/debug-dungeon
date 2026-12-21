/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: For test builds only, reads ?tutorial, ?seed=, ?difficulty=beginner (for a seeded run), ?room=, ?theme=afterHours, ?contrast=high, ?scale= and ?perks= (a comma list of perk ids, for a seeded run) and ?floor=2 or ?floor=3 (a seeded run gone down to that floor) from the address and builds the game state they describe, so browser tests can open any screen of the real game directly.
 * Decision: The function returns nothing unless the build mode is test, and main.tsx only calls it in a test build, so a player's address can never skip ahead or change a run. A room is reached through the real game flow by standing in the room that leads to it, so the screen opens exactly as a player would find it; floor 2 is reached the same way, by standing on the between floors screen and taking the stairs, so it is the floor, HP and heal the run would have. Version 1.3 (stage 5, Task 8): ?floor=3 takes the stairs twice, through the same between floors screen, so floor 3 is the floor, HP and heals the run would have. Version 1.4 (stage 6, Task 1): the seeded run and the first day start with RULES_VERSION, as the title starts them, so a browser check sees the full hint at today's price. Version 1.5 (stage 6, Task 5): ?difficulty=beginner starts the seeded run on Beginner, so a browser check can open a typed round with the senior dev's walkthrough; any other value, or none, keeps Student, as before.
 */
import { cleanPerks } from '../core/perks.ts'
import type { SaveData } from '../core/save.ts'
import { RULES_VERSION } from '../game/actions.ts'
import { gameReducer, initialGame } from '../game/flow.ts'
import type { GameState } from '../game/flow.ts'

/** The text sizes a test may ask for. */
const SCALES = [1, 1.25, 1.5] as const

// Builds the game state the address asks for in a test build, or returns undefined in any other build or with no test parameters.
export function testStart(search: string, mode: string, save: SaveData): GameState | undefined {
  if (mode !== 'test') return undefined
  const params = new URLSearchParams(search)
  if (![...params.keys()].some((key) => ['tutorial', 'seed', 'room', 'theme', 'contrast', 'scale'].includes(key))) return undefined
  const settings = { ...save.settings }
  if (params.get('theme') === 'afterHours') settings.theme = 'afterHours'
  if (params.get('contrast') === 'high') settings.highContrast = true
  const scale = Number(params.get('scale'))
  if (SCALES.includes(scale as (typeof SCALES)[number])) settings.textScale = scale as SaveData['settings']['textScale']
  let state = initialGame({ ...save, settings }, false)
  if (params.has('tutorial')) state = gameReducer(state, { type: 'startTutorial', rules: RULES_VERSION })
  else if (params.has('seed')) {
    const perks = cleanPerks((params.get('perks') ?? '').split(','))
    const difficulty = params.get('difficulty') === 'beginner' ? 'beginner' : 'student'
    state = gameReducer(state, { type: 'startRun', seed: params.get('seed')!, difficulty, perks, rules: RULES_VERSION })
    const floor = params.get('floor') === '3' ? 3 : params.get('floor') === '2' ? 2 : 1
    for (let at = 1; at < floor; at++) state = gameReducer({ ...state, screen: 'betweenFloors' }, { type: 'descend' })
  }
  const roomId = params.get('room')
  if (roomId === null || state.floor === null) return state
  const parent = state.floor.rooms.find((room) => room.next.includes(roomId))
  const standing = parent === undefined ? state : { ...state, roomId: parent.id, visited: [parent.id] }
  return gameReducer(standing, { type: 'enterRoom', roomId })
}
