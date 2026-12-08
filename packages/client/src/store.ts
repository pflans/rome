import { useSyncExternalStore } from 'react'
import { applyCommand, deserialize, type Command, type CommandResult, type GameState } from 'sim'

export interface GameStore {
  getState(): GameState
  dispatch(cmd: Command): CommandResult
  replace(state: GameState): void
  /** Replaces the game with a saved one; on error the current game is untouched. */
  loadFromText(text: string): { ok: boolean; error?: string }
  subscribe(fn: () => void): () => void
}

export function createStore(initial: GameState): GameStore {
  let state = initial
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(fn => fn())
  const replace = (next: GameState) => {
    state = next
    notify()
  }
  return {
    getState: () => state,
    dispatch(cmd) {
      const result = applyCommand(state, cmd)
      if (result.ok) {
        state = result.state
        notify()
      }
      return result
    },
    replace,
    loadFromText(text) {
      const result = deserialize(text)
      if (!result.ok) return { ok: false, error: result.error }
      replace(result.state)
      return { ok: true }
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

export function useGameState(store: GameStore): GameState {
  return useSyncExternalStore(store.subscribe, store.getState)
}
