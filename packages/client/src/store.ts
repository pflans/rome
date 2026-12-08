import { useSyncExternalStore } from 'react'
import { applyCommand, type Command, type CommandResult, type GameState } from 'sim'

export interface GameStore {
  getState(): GameState
  dispatch(cmd: Command): CommandResult
  replace(state: GameState): void
  subscribe(fn: () => void): () => void
}

export function createStore(initial: GameState): GameStore {
  let state = initial
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(fn => fn())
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
    replace(next) {
      state = next
      notify()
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
